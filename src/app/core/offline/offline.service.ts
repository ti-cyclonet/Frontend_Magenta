import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, from } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth.service';
import { errorMessage } from '../errors';
import { Team, WorkOrderDetail } from '../models';
import { idbAll, idbDelete, idbGet, idbKeys, idbPut } from './idb';
import { isNetworkError } from './net';

export { isNetworkError } from './net';

/** Cambio hecho en el teléfono que espera para enviarse al backend. */
export interface OutboxItem {
  seq?: number;
  sub: string;
  workOrderId: string;
  kind: 'status' | 'update' | 'complete' | 'signature' | 'evidence' | 'evidence-delete' | 'cost' | 'cost-delete' | 'create';
  /** Qué es, para mostrárselo al técnico ("Foto", "Terminar la orden"...). */
  label: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  url: string;
  body?: unknown;
  /** Multipart: los campos y la clave del archivo guardado en "blobs". */
  form?: { fields: Record<string, string>; blobKey: string; fileName: string };
  /** Foto o costo que crea este cambio (para quitarlo antes de enviarlo). */
  localId?: string;
  createdAt: string;
  /** El backend lo rechazó: queda a la vista para que el técnico decida. */
  error?: string;
}

interface CacheEntry {
  body: unknown;
  at: string;
}


const RETRY_MS = 30_000;
const PREFETCH_EVERY_MS = 10 * 60_000;
const LOCAL = 'local:';

/**
 * Trabajo sin conexión. Las lecturas del API se guardan en el teléfono y se
 * usan cuando no hay señal; los cambios de las órdenes (iniciar, fotos,
 * checklist, costos, firma, terminar) se guardan en orden y se envían solos
 * cuando vuelve la señal. El backend ya acepta reenvíos (ids del teléfono).
 */
@Injectable({ providedIn: 'root' })
export class OfflineService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private base = environment.apiUrl;

  readonly online = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  readonly items = signal<OutboxItem[]>([]);
  readonly syncing = signal(false);
  /** Sube cuando se envían cambios: las pantallas recargan lo del servidor. */
  readonly version = signal(0);
  /** Fotos y firmas que aún están solo en el teléfono (objectURL). */
  private readonly blobUrls = signal<Record<string, string>>({});

  readonly pending = computed(() => this.items().filter((i) => !i.error));
  readonly failed = computed(() => this.items().filter((i) => !!i.error));

  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPrefetch = 0;
  private sub = computed(() => this.auth.payload()?.sub ?? null);

  constructor() {
    if (typeof window !== 'undefined') {
      addEventListener('online', () => this.markOnline());
      addEventListener('offline', () => this.online.set(false));
    }
    // Al cambiar de usuario, su cola.
    effect(() => {
      const sub = this.sub();
      void this.load(sub);
    }, { allowSignalWrites: true });
  }

  private async load(sub: string | null) {
    try {
      const all = sub ? (await idbAll<OutboxItem>('outbox')).filter((i) => i.sub === sub) : [];
      this.items.set(all.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0)));
      const urls: Record<string, string> = {};
      for (const i of all) {
        if (!i.form) continue;
        const blob = await idbGet<Blob>('blobs', i.form.blobKey);
        if (blob) urls[i.form.blobKey] = URL.createObjectURL(blob);
      }
      this.blobUrls.set(urls);
      if (all.length) this.scheduleDrain(0);
    } catch {
      this.items.set([]);
    }
  }

  // ─── Estado de la conexión ────────────────────────────────────────────────

  markOnline() {
    if (!this.online()) this.online.set(true);
    if (this.pending().length) this.scheduleDrain(0);
  }

  markOffline() {
    this.online.set(false);
    this.scheduleDrain(RETRY_MS);
  }

  hasPending(workOrderId: string) {
    return this.items().some((i) => i.workOrderId === workOrderId);
  }

  // ─── Caché de lecturas ────────────────────────────────────────────────────

  private key(url: string) {
    return `${this.sub() ?? '-'}|${url}`;
  }

  async readCache<T>(url: string): Promise<T | undefined> {
    try {
      return (await idbGet<CacheEntry>('cache', this.key(url)))?.body as T | undefined;
    } catch {
      return undefined;
    }
  }

  async writeCache(url: string, body: unknown) {
    if (!this.sub()) return;
    try {
      await idbPut('cache', { body, at: new Date().toISOString() } satisfies CacheEntry, this.key(url));
    } catch {
      /* sin espacio o sin IndexedDB: se sigue en línea */
    }
  }

  async forget(url: string) {
    try {
      await idbDelete('cache', this.key(url));
    } catch {
      /* nada que borrar */
    }
  }

  /** Borra lo guardado de este usuario (al cerrar sesión). La cola se conserva. */
  async clearCache() {
    try {
      const prefix = `${this.sub() ?? '-'}|`;
      for (const k of await idbKeys('cache')) if (String(k).startsWith(prefix)) await idbDelete('cache', k);
    } catch {
      /* nada que borrar */
    }
  }

  /**
   * Aplica un cambio a la orden guardada (su detalle y las listas donde
   * aparece), para que la pantalla lo muestre aunque no se haya enviado.
   */
  async patchWorkOrder(id: string, change: (wo: WorkOrderDetail) => void): Promise<WorkOrderDetail | undefined> {
    const detailUrl = `${this.base}/work-orders/${id}`;
    const detail = await this.readCache<WorkOrderDetail>(detailUrl);
    if (!detail) return undefined;
    const next: WorkOrderDetail = structuredClone(detail);
    change(next);
    await this.writeCache(detailUrl, next);
    try {
      const prefix = this.key(`${this.base}/work-orders?`);
      for (const k of await idbKeys('cache')) {
        if (!String(k).startsWith(prefix)) continue;
        const entry = await idbGet<CacheEntry>('cache', k);
        if (!Array.isArray(entry?.body)) continue;
        let touched = false;
        const list = (entry!.body as Record<string, unknown>[]).map((w) => {
          if (w['id'] !== id) return w;
          touched = true;
          return { ...w, status: next.status, startedAt: next.startedAt, completedAt: next.completedAt, title: next.title, scheduledAt: next.scheduledAt };
        });
        if (touched) await idbPut('cache', { ...entry, body: list }, k);
      }
    } catch {
      /* las listas se corrigen al volver la señal */
    }
    return next;
  }

  /** Lee lo guardado de una URL, lo cambia y lo vuelve a guardar (con `fallback` si no había nada). */
  async updateCache<T>(url: string, change: (body: T) => T, fallback?: T): Promise<T | undefined> {
    const body = (await this.readCache<T>(url)) ?? fallback;
    if (body === undefined) return undefined;
    const next = change(structuredClone(body));
    await this.writeCache(url, next);
    return next;
  }

  /**
   * Agenda de un periodo que no se abrió con señal: se arma con todas las
   * órdenes guardadas en el teléfono (listas y detalles) que caen en el rango.
   */
  async agendaFromCache(url: string): Promise<unknown[] | undefined> {
    const q = new URL(url).searchParams;
    const from = q.get('from');
    const to = q.get('to');
    if (!from && !to) return undefined;
    try {
      const prefix = this.key(`${this.base}/work-orders`);
      const found = new Map<string, any>();
      for (const k of await idbKeys('cache')) {
        const key = String(k);
        if (!key.startsWith(prefix)) continue;
        const body = (await idbGet<CacheEntry>('cache', k))?.body as any;
        for (const w of Array.isArray(body) ? body : body && typeof body === 'object' && body.id ? [body] : []) {
          if (!w?.id || !w.scheduledAt || w.status === 'CANCELLED') continue;
          if ((from && w.scheduledAt < from) || (to && w.scheduledAt >= to)) continue;
          const prev = found.get(w.id);
          // La versión más reciente gana (el detalle trae los cambios hechos sin señal).
          if (!prev || !Array.isArray(body)) {
            found.set(w.id, {
              ...w,
              client: w.client ? { id: w.client.id, name: w.client.name, phone: w.client.phone ?? null } : prev?.client,
              equipment: w.equipment ? { id: w.equipment.id, name: w.equipment.name } : null,
            });
          }
        }
      }
      return [...found.values()].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
    } catch {
      return undefined;
    }
  }

  /**
   * Agrega un registro creado sin señal a las listas guardadas que empiezan
   * por `path` (p. ej. "/clients"), si `fits` dice que le corresponde por sus
   * filtros. Así aparece en las pantallas mientras se envía.
   */
  async addToLists<T>(path: string, item: T, fits: (q: URLSearchParams) => boolean, place: (list: T[], q: URLSearchParams) => T[] = (l) => [item, ...l]) {
    try {
      const base = this.key(`${this.base}${path}`);
      for (const k of await idbKeys('cache')) {
        const key = String(k);
        if (key !== base && !key.startsWith(base + '?')) continue;
        const entry = await idbGet<CacheEntry>('cache', k);
        if (!Array.isArray(entry?.body)) continue;
        const q = new URLSearchParams(key.slice(base.length + 1));
        if (!fits(q)) continue;
        await idbPut('cache', { ...entry, body: place(entry!.body as T[], q) }, k);
      }
    } catch {
      /* se corrige al volver la señal */
    }
  }

  // ─── Fotos y firmas locales ───────────────────────────────────────────────

  localUrl(blobKey: string) {
    return `${LOCAL}${blobKey}`;
  }

  /** URL para mostrar: la del servidor, o la de la foto que sigue en el teléfono. */
  src(url: string | null | undefined): string {
    if (!url) return '';
    return url.startsWith(LOCAL) ? (this.blobUrls()[url.slice(LOCAL.length)] ?? '') : url;
  }

  // ─── Cambios ──────────────────────────────────────────────────────────────

  /**
   * Envía el cambio si hay señal y no hay otros pendientes de esa orden (el
   * orden importa: la firma antes de terminar). Si no, lo guarda y devuelve
   * el resultado "optimista" que arma `optimistic`.
   */
  mutate<T>(
    item: Omit<OutboxItem, 'sub' | 'createdAt'>,
    optimistic: () => Promise<T>,
    blob?: Blob,
    /** Altas: si hay cualquier cambio en cola, se encola detrás (puede depender de él, p. ej. su cliente). */
    opts: { afterQueue?: boolean } = {},
  ): Observable<T> {
    return from(
      (async () => {
        const waits = this.hasPending(item.workOrderId) || (!!opts.afterQueue && this.pending().length > 0);
        if (this.online() && !waits) {
          try {
            return await firstValueFrom(this.send(item, blob));
          } catch (err) {
            if (!isNetworkError(err)) throw err;
            this.markOffline();
          }
        }
        await this.enqueue(item, blob);
        const res = await optimistic();
        this.scheduleDrain(this.online() ? 0 : RETRY_MS);
        return res;
      })(),
    );
  }

  private send(item: Omit<OutboxItem, 'sub' | 'createdAt'>, blob?: Blob): Observable<any> {
    let body: unknown = item.body;
    if (item.form) {
      const fd = new FormData();
      for (const [k, v] of Object.entries(item.form.fields)) fd.append(k, v);
      if (blob) fd.append('file', blob, item.form.fileName);
      body = fd;
    }
    return this.http.request(item.method, item.url, { body });
  }

  private async enqueue(item: Omit<OutboxItem, 'sub' | 'createdAt'>, blob?: Blob) {
    const sub = this.sub();
    if (!sub) throw new Error('Sin sesión');
    if (blob && item.form) {
      await idbPut('blobs', blob, item.form.blobKey);
      this.blobUrls.update((m) => ({ ...m, [item.form!.blobKey]: URL.createObjectURL(blob) }));
    }
    const full: OutboxItem = { ...item, sub, createdAt: new Date().toISOString() };
    const seq = (await idbPut('outbox', full)) as number;
    this.items.update((list) => [...list, { ...full, seq }]);
  }

  /** Quita un cambio que todavía no salió (p. ej. una foto que el técnico borra). */
  async dropLocal(localId: string): Promise<boolean> {
    const item = this.items().find((i) => i.localId === localId && !this.inFlight.has(i.seq!));
    if (!item) return false;
    await this.remove(item);
    return true;
  }

  /** El técnico descarta un cambio que el backend rechazó; la orden se vuelve a leer del servidor. */
  async discard(item: OutboxItem) {
    await this.remove(item);
    try {
      await idbDelete('cache', this.key(`${this.base}/work-orders/${item.workOrderId}`));
    } catch {
      /* se recarga igual */
    }
    this.version.update((v) => v + 1);
    if (this.pending().length) this.scheduleDrain(0);
  }

  private async remove(item: OutboxItem) {
    await idbDelete('outbox', item.seq!);
    if (item.form) {
      await idbDelete('blobs', item.form.blobKey).catch(() => undefined);
      const url = this.blobUrls()[item.form.blobKey];
      if (url) URL.revokeObjectURL(url);
      this.blobUrls.update(({ [item.form!.blobKey]: _, ...rest }) => rest);
    }
    this.items.update((list) => list.filter((i) => i.seq !== item.seq));
  }

  // ─── Envío de la cola ─────────────────────────────────────────────────────

  private inFlight = new Set<number>();

  scheduleDrain(ms = 0) {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.drain();
    }, ms);
  }

  async drain() {
    if (this.syncing() || !this.auth.isLoggedIn()) return;
    this.syncing.set(true);
    let sent = 0;
    let stopped = false;
    try {
      const blocked = new Set(this.failed().map((i) => i.workOrderId));
      for (const item of [...this.pending()]) {
        if (blocked.has(item.workOrderId)) continue;
        this.inFlight.add(item.seq!);
        try {
          const blob = item.form ? await idbGet<Blob>('blobs', item.form.blobKey) : undefined;
          const res = await firstValueFrom(this.send(item, blob));
          this.online.set(true);
          await this.afterSent(item, res);
          await this.remove(item);
          sent++;
        } catch (err) {
          if (isNetworkError(err) || (err instanceof HttpErrorResponse && [401, 408, 429].includes(err.status))) {
            if (isNetworkError(err)) this.online.set(false);
            stopped = true;
            break;
          }
          // Rechazado: queda a la vista y se frenan los demás cambios de esa orden.
          const gone = err instanceof HttpErrorResponse && err.status === 404 && item.url.includes('/work-orders/');
          const failed = {
            ...item,
            error: gone ? 'Esta orden ya no está a su nombre: la empresa la reasignó o usted salió del equipo.' : errorMessage(err, 'El servidor no aceptó este cambio.'),
          };
          await idbPut('outbox', failed);
          this.items.update((list) => list.map((i) => (i.seq === item.seq ? failed : i)));
          blocked.add(item.workOrderId);
        } finally {
          this.inFlight.delete(item.seq!);
        }
      }
    } finally {
      this.syncing.set(false);
      if (sent) this.version.update((v) => v + 1);
      if (stopped && this.pending().length) this.scheduleDrain(RETRY_MS);
    }
  }

  /** La foto o la firma ya están en el servidor: la orden guardada apunta a su URL. */
  private async afterSent(item: OutboxItem, res: any) {
    if (item.kind === 'evidence' && res?.url) {
      await this.patchWorkOrder(item.workOrderId, (wo) => {
        wo.evidence = wo.evidence.map((e) => (e.id === item.localId ? { ...e, url: res.url } : e));
      });
    }
    if (item.kind === 'signature' && res?.signatureUrl) {
      await this.patchWorkOrder(item.workOrderId, (wo) => {
        wo.signatureUrl = res.signatureUrl;
      });
    }
  }

  /**
   * Quita del teléfono las órdenes de una empresa que ya no le tocan al
   * técnico (las reasignaron o salió del equipo): traen datos de sus clientes.
   * Las que tienen cambios sin enviar se conservan hasta resolverlos.
   */
  async pruneAssigned(inTeam: boolean, openIds: Set<string>) {
    const mine = (w: any) => {
      if (w?.role !== 'ASSIGNEE' || this.hasPending(w.id)) return true;
      return inTeam && (w.status === 'COMPLETED' || w.status === 'CANCELLED' || openIds.has(w.id));
    };
    try {
      const prefix = this.key(`${this.base}/work-orders`);
      for (const k of await idbKeys('cache')) {
        if (!String(k).startsWith(prefix)) continue;
        const entry = await idbGet<CacheEntry>('cache', k);
        if (Array.isArray(entry?.body)) {
          const kept = entry!.body.filter(mine);
          if (kept.length !== entry!.body.length) await idbPut('cache', { ...entry, body: kept }, k);
        } else if (entry && !mine(entry.body)) await idbDelete('cache', k);
      }
    } catch {
      /* se intenta de nuevo en la próxima precarga */
    }
  }

  // ─── Precarga ─────────────────────────────────────────────────────────────

  /**
   * Con señal, deja en el teléfono las órdenes abiertas (con su detalle), los
   * tipos de equipo y el perfil, para tenerlos si luego no hay señal.
   */
  async prefetch(force = false) {
    if (!this.online() || !this.auth.isLoggedIn()) return;
    if (!force && Date.now() - this.lastPrefetch < PREFETCH_EVERY_MS) return;
    this.lastPrefetch = Date.now();
    try {
      // Si se cae la señal a mitad de camino, el interceptor responde con lo guardado: con eso no se limpia nada.
      let fresh = true;
      const get = async <T>(path: string) => {
        const res = await firstValueFrom(this.http.get<T>(`${this.base}${path}`, { observe: 'response' }));
        if (res.statusText === 'OFFLINE') fresh = false;
        return res.body as T;
      };
      // También las listas que usan los formularios, para crear sin señal.
      await Promise.all([get('/technicians/me'), get('/equipment-types'), get('/clients?take=200'), get('/clients?take=100')]);
      const team = await get<Team>('/team');
      const ids = new Set<string>();
      for (const status of ['IN_PROGRESS', 'ON_HOLD', 'SCHEDULED']) {
        const list = await get<{ id: string }[]>(`/work-orders?status=${status}&take=100`);
        list.forEach((w) => ids.add(w.id));
      }
      if (!fresh) return;
      await this.pruneAssigned(!!team.company, ids);
      for (const id of [...ids].slice(0, 40)) {
        if (!this.hasPending(id)) await get(`/work-orders/${id}`);
      }
    } catch {
      /* se intenta de nuevo más tarde */
    }
  }
}
