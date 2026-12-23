import { Component, ElementRef, Input, OnDestroy, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { LayerGroup, Map as LMap, Marker } from 'leaflet';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { FechaPipe } from '../../core/format';
import { WORK_ORDER_STATUS, belongsTo, teamLabel } from '../../core/labels';
import { createMap, directionsUrl, loadLeaflet, pinIcon, pointOf } from '../../core/map';
import { TeamMember, WorkOrder } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { ProfileStore } from '../../core/profile.store';
import { RefreshService } from '../../core/refresh.service';
import { TechnicianFilterComponent } from '../../shared/technician-filter.component';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';
import { DayKey, addDays, labelDay, startIso, today } from './calendar';

/** Orden con su número del día (por hora): el mismo en el mapa y en la lista. */
interface Stop {
  wo: WorkOrder;
  n: number;
}

/**
 * Mapa de las órdenes de un día, para repartirlas por zonas. Muestra dónde es
 * cada orden, nunca dónde está el técnico.
 */
@Component({
  selector: 'mg-day-map',
  standalone: true,
  imports: [RouterLink, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent, TechnicianFilterComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/agenda" [queryParams]="{ fecha: day(), tecnico: who() || null }" aria-label="Volver a la agenda"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Mapa del día</h1>
      </div>
      <div class="mg-cal-nav" style="margin-bottom:.75rem">
        <button type="button" class="mg-icon-btn" aria-label="Ver el día anterior" (click)="go(-1)"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
        <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" [disabled]="day() === todayKey" (click)="setDay(todayKey)">Hoy</button>
        <button type="button" class="mg-icon-btn" aria-label="Ver el día siguiente" (click)="go(1)"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
        <h2 class="mg-cal-title" aria-live="polite">{{ title() }}</h2>
      </div>
      <mg-technician-filter [value]="who()" (changed)="setWho($event)" />
      <mg-error [message]="error()" />

      <div [hidden]="!placed().length">
        <div #box class="mg-map mg-day-map" role="application" aria-label="Mapa de las órdenes del día. La lista de abajo tiene las mismas órdenes."></div>
        <mg-error [message]="mapError()" />
      </div>

      @if (current(); as s) {
        <div class="mg-card mg-day-card" aria-live="polite">
          <strong>{{ s.n }}. {{ s.wo.title }}</strong>
          <span class="mg-item-sub">{{ s.wo.scheduledAt | fecha: 'hora' }} · {{ s.wo.client?.name }}</span>
          @if (s.wo.address) { <span class="mg-item-sub">{{ s.wo.address }}</span> }
          @if (canAssign(s.wo)) {
            <div class="mg-field" style="margin-top:.75rem">
              <label for="map-assign">Asignada a</label>
              <select #sel id="map-assign" class="mg-select" [disabled]="busy()" (change)="assign(s.wo, sel)">
                <option value="" [selected]="!s.wo.assignedTechnician">Sin asignar</option>
                <option [value]="me()" [selected]="s.wo.assignedTechnician?.id === me()">Usted</option>
                @for (m of members(); track m.id) { <option [value]="m.id" [selected]="s.wo.assignedTechnician?.id === m.id">{{ m.displayName }}</option> }
              </select>
            </div>
          } @else if (team(s.wo)) { <span class="mg-item-sub">{{ team(s.wo) }}</span> }
          <div class="mg-actions">
            <a class="mg-btn mg-btn-sm" [routerLink]="['/ordenes', s.wo.id]">Abrir orden</a>
            <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="directions(s.wo)" target="_blank" rel="noopener"><i class="bi bi-geo-alt" aria-hidden="true"></i>Cómo llegar</a>
          </div>
        </div>
      }

      @if (loading()) {
        <mg-loading />
      } @else if (!stops().length && !error()) {
        <div class="mg-empty"><i class="bi bi-map" aria-hidden="true"></i>{{ who() ? 'Sin órdenes para ese filtro este día.' : 'Sin órdenes este día.' }}</div>
      }

      @if (placed().length) {
        <div class="mg-section"><h2>En el mapa</h2></div>
        <ul class="mg-list">
          @for (s of placed(); track s.wo.id) {
            <li>
              <button type="button" class="mg-item" [attr.aria-pressed]="s.wo.id === selected()" (click)="pick(s.wo.id, true)">
                <span class="mg-day-num mg-tone-{{ tone(s.wo) }}">{{ s.n }}</span>
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ s.wo.title }}</span>
                  <span class="mg-item-sub">{{ s.wo.scheduledAt | fecha: 'hora' }} · @if (team(s.wo); as t) { {{ t }} · }{{ s.wo.client?.name }}</span>
                </span>
                <mg-badge [tone]="status[s.wo.status]" />
              </button>
            </li>
          }
        </ul>
      }

      @if (unplaced().length) {
        <div class="mg-section"><h2>Sin ubicación</h2></div>
        <p class="mg-small mg-muted" style="margin:0 0 .5rem">No salen en el mapa. Márquela una vez en el cliente y sus próximas órdenes ya la tendrán.</p>
        <ul class="mg-list">
          @for (s of unplaced(); track s.wo.id) {
            <li class="mg-item">
              <span class="mg-day-num mg-tone-{{ tone(s.wo) }}">{{ s.n }}</span>
              <a class="mg-item-body mg-day-link" [routerLink]="['/ordenes', s.wo.id]">
                <span class="mg-item-title">{{ s.wo.title }}</span>
                <span class="mg-item-sub">{{ s.wo.scheduledAt | fecha: 'hora' }} · @if (team(s.wo); as t) { {{ t }} · }{{ s.wo.client?.name }}</span>
              </a>
              @if (markLink(s.wo); as l) {
                <a class="mg-btn mg-btn-sec mg-btn-sm" [routerLink]="l" [queryParams]="{ volver: here() }" [attr.aria-label]="'Marcar la ubicación de ' + (s.wo.client?.name ?? s.wo.title)">Marcar</a>
              }
            </li>
          }
        </ul>
      }
    </div>
  `,
  styles: [`
    .mg-day-map { height: min(52vh, 460px); }
    .mg-day-card { margin-top: .75rem; }
    .mg-day-card > strong { display: block; }
    .mg-day-num { width: 32px; height: 32px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; font-weight: 700; background: var(--mg-tone); color: var(--mg-fondo); }
    .mg-day-link { color: inherit; text-decoration: none; }
    .mg-item[aria-pressed='true'] { border-color: var(--mg-azul-ui); box-shadow: inset 0 0 0 1px var(--mg-azul-ui); }
  `],
})
export class DayMapPage implements OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);
  private profile = inject(ProfileStore);
  private notice = inject(NoticeService);
  private refresh = inject(RefreshService);

  @Input() set fecha(v: string | undefined) {
    if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) this.day.set(v);
  }
  @Input() set tecnico(v: string | undefined) {
    this.who.set(v ?? '');
  }
  @ViewChild('box', { static: true }) box!: ElementRef<HTMLElement>;

  readonly todayKey = today();
  readonly day = signal<DayKey>(this.todayKey);
  readonly who = signal('');
  readonly orders = signal<WorkOrder[]>([]);
  readonly members = signal<TeamMember[]>([]);
  readonly selected = signal<string | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly mapError = signal<string | null>(null);
  readonly status = WORK_ORDER_STATUS;
  readonly team = teamLabel;
  readonly title = computed(() => labelDay(this.day()));
  readonly me = computed(() => this.profile.technician()?.id ?? '');
  readonly here = computed(() => `/agenda/mapa?fecha=${this.day()}${this.who() ? `&tecnico=${this.who()}` : ''}`);

  readonly stops = computed<Stop[]>(() => {
    const who = this.who();
    return this.orders()
      .filter((wo) => wo.status !== 'CANCELLED' && (!who || belongsTo(wo, who, this.me())))
      .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))
      .map((wo, i) => ({ wo, n: i + 1 }));
  });
  readonly placed = computed(() => this.stops().filter((s) => pointOf(s.wo)));
  readonly unplaced = computed(() => this.stops().filter((s) => !pointOf(s.wo)));
  readonly current = computed(() => this.placed().find((s) => s.wo.id === this.selected()) ?? null);

  private L?: Awaited<ReturnType<typeof loadLeaflet>>;
  private map?: LMap;
  private layer?: LayerGroup;
  private markers = new Map<string, Marker>();
  /** Lo último que se encuadró: un refresco de fondo no mueve el mapa que la persona está viendo. */
  private framed = '';
  private request = 0;
  private gone = false;

  constructor() {
    void this.profile.load().then((t) => {
      if (t?.teamName) this.api.team().subscribe({ next: (team) => this.members.set(team.members), error: () => undefined });
    });
    effect(() => {
      this.day();
      untracked(() => void this.load());
    });
    let first = true;
    effect(() => {
      this.refresh.tick();
      if (first) return void (first = false);
      untracked(() => void this.load(true));
    });
    effect(() => {
      const placed = this.placed();
      const selected = this.selected();
      untracked(() => void this.draw(placed, selected));
    });
  }

  private async load(silent = false) {
    const turn = ++this.request;
    if (!silent) {
      this.loading.set(true);
      this.error.set(null);
      this.orders.set([]);
    }
    try {
      const list = await firstValueFrom(this.api.workOrders({ from: startIso(this.day()), to: startIso(addDays(this.day(), 1)) }));
      if (turn === this.request) this.orders.set(list);
    } catch (err) {
      if (turn === this.request && !silent) this.error.set(errorMessage(err, 'No pudimos cargar las órdenes del día.'));
    } finally {
      if (turn === this.request) this.loading.set(false);
    }
  }

  private async draw(placed: Stop[], selected: string | null) {
    if (!placed.length && !this.map) return;
    try {
      this.L ??= await loadLeaflet();
      this.mapError.set(null);
    } catch {
      return this.mapError.set('No se pudo abrir el mapa. Revise su conexión; la lista de abajo sigue funcionando.');
    }
    // Mientras se descargaba cambió la lista o se cerró la página: dibuja el turno más nuevo.
    if (this.gone || placed !== this.placed() || selected !== this.selected()) return;
    await new Promise((r) => setTimeout(r)); // el recuadro deja de estar oculto
    if (this.gone || placed !== this.placed() || selected !== this.selected()) return;
    const L = this.L;
    if (!this.map) {
      this.map = createMap(L, this.box.nativeElement, pointOf(placed[0].wo)!, 13);
      this.layer = L.layerGroup().addTo(this.map);
    }
    this.map.invalidateSize();
    this.layer!.clearLayers();
    this.markers.clear();
    const at = new Map<string, number>();
    for (const s of placed) {
      const p = pointOf(s.wo)!;
      const key = `${p.lat},${p.lng}`;
      const who = s.wo.unassigned ? 'Sin asignar' : s.wo.role === 'ASSIGNEE' ? null : this.team(s.wo)?.split(' ')[0];
      // Varias órdenes en el mismo lugar: una al lado de la otra, según lo que ocupa su etiqueta.
      const shift = at.get(key) ?? 0;
      at.set(key, shift + Math.max(34, (who?.length ?? 0) * 7 + 6));
      const marker = L.marker(p, {
        icon: pinIcon(L, { text: String(s.n), label: who, tone: this.tone(s.wo), selected: s.wo.id === selected, shift }),
        title: `${s.n}. ${s.wo.title}`, zIndexOffset: s.wo.id === selected ? 1000 : 0,
      }).addTo(this.layer!);
      marker.getElement()?.setAttribute('aria-label', `Orden ${s.n}: ${s.wo.title}${who ? ', ' + who : ''}`);
      marker.on('click', () => this.pick(s.wo.id));
      this.markers.set(s.wo.id, marker);
    }
    const frame = this.day() + placed.map((s) => s.wo.id + JSON.stringify(pointOf(s.wo))).sort().join();
    if (placed.length && frame !== this.framed) {
      this.framed = frame;
      this.map.fitBounds(L.latLngBounds(placed.map((s) => pointOf(s.wo)!)), { padding: [48, 48], maxZoom: 15, animate: false });
    }
  }

  /** Desde la lista, el mapa se centra en la orden y vuelve a la vista. */
  pick(id: string, fromList = false) {
    this.selected.set(id);
    if (!fromList) return;
    const p = pointOf(this.placed().find((s) => s.wo.id === id)?.wo);
    if (p) this.map?.panTo(p);
    this.box.nativeElement.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  tone(wo: WorkOrder) {
    return wo.unassigned ? 'alerta' : wo.status === 'COMPLETED' ? 'ok' : 'azul';
  }

  /** Solo lo que no ha empezado: reasignar lo que ya está en curso se confirma en la orden. */
  canAssign(wo: WorkOrder) {
    return wo.role !== 'ASSIGNEE' && wo.source !== 'SHOTRA' && wo.status === 'SCHEDULED' && this.members().length > 0;
  }

  async assign(wo: WorkOrder, select: HTMLSelectElement) {
    const to = select.value || null;
    const name = select.selectedOptions[0]?.text.trim();
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.assign(wo.id, to));
      this.notice.done(!to ? 'La orden quedó sin asignar.' : to === this.me() ? 'La orden quedó a su nombre.' : `Orden asignada a ${name}.`);
      await this.load(true);
    } catch (err) {
      select.value = wo.assignedTechnician?.id ?? '';
      this.error.set(errorMessage(err, 'No se pudo asignar la orden.'));
    } finally {
      this.busy.set(false);
    }
  }

  directions = (wo: WorkOrder) => directionsUrl(pointOf(wo), wo.address);

  /** Dónde se marca: en el cliente o, si la orden va a otra dirección, en la orden. */
  markLink(wo: WorkOrder): string[] | null {
    if (wo.role === 'ASSIGNEE' || !['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD'].includes(wo.status)) return null;
    const own = wo.address && wo.address.trim().toLowerCase() !== (wo.client?.address ?? '').trim().toLowerCase();
    return own ? ['/ordenes', wo.id, 'editar'] : ['/clientes', wo.clientId, 'editar'];
  }

  go(step: number) {
    this.setDay(addDays(this.day(), step));
  }

  setDay(d: DayKey) {
    this.selected.set(null);
    this.day.set(d);
    this.sync();
  }

  setWho(v: string) {
    this.selected.set(null);
    this.who.set(v);
    this.sync();
  }

  private sync() {
    void this.router.navigate([], { queryParams: { fecha: this.day(), tecnico: this.who() || null }, replaceUrl: true });
  }

  ngOnDestroy() {
    this.gone = true;
    this.map?.remove();
  }
}
