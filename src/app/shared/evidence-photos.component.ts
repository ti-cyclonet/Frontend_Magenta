import { Component, EventEmitter, Input, OnDestroy, Output, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/errors';
import { newId } from '../core/format';
import { EVIDENCE_STAGE, entries } from '../core/labels';
import { EvidenceStage, WorkOrderEvidence } from '../core/models';
import { MAX_UPLOAD_BYTES, compressPhoto } from '../core/photos';
import { OfflineService } from '../core/offline/offline.service';

interface Pending {
  id: string;
  preview: string;
  blob: Blob;
  stage: EvidenceStage;
  takenAt: string;
  state: 'waiting' | 'uploading' | 'error';
  error?: string;
}

const STAGE_ORDER: EvidenceStage[] = ['BEFORE', 'DURING', 'AFTER', 'DOCUMENT'];

/**
 * Fotos de evidencia de una OT. Sin `checklistKey` muestra las fotos generales
 * (antes, durante, después); con él, solo las de ese ítem del checklist. Las
 * fotos se reducen en el teléfono y se suben de a una, cada una con su UUID:
 * si se cae la señal, "Reintentar" no la duplica.
 */
@Component({
  selector: 'mg-evidence-photos',
  standalone: true,
  template: `
    @if (editable && !checklistKey) {
      <div class="mg-seg" role="group" aria-label="Momento de la foto">
        @for (s of stages; track s[0]) {
          <button type="button" [attr.aria-pressed]="stage() === s[0]" (click)="stage.set(s[0])">{{ s[1] }}</button>
        }
      </div>
    }
    <div class="mg-photos">
      @for (e of shown(); track e.id) {
        <figure class="mg-photo">
          <a [href]="offline.src(e.url)" target="_blank" rel="noopener" [attr.aria-label]="'Ver foto ' + (label(e) || '') + ' en tamaño completo'">
            <img [src]="thumb(e.url)" alt="" loading="lazy" />
          </a>
          @if (!checklistKey) { <figcaption>{{ label(e) }}</figcaption> }
          @if (shotraShare && !e.url.startsWith('local:')) {
            @if (e.shotraPortfolioAt) {
              <span class="mg-photo-tag"><i class="bi bi-check2" aria-hidden="true"></i> En Shotra</span>
            } @else if (sharing() === e.id) {
              <div class="mg-photo-over">
                <span>¿Llevarla a Shotra? Será pública.</span>
                <span class="mg-photo-btns">
                  <button type="button" class="mg-btn mg-btn-sm" [disabled]="busyId() === e.id" (click)="share(e)">{{ busyId() === e.id ? 'Llevando…' : 'Llevar' }}</button>
                  <button type="button" class="mg-btn mg-btn-sm mg-btn-sec" (click)="sharing.set(null)">No</button>
                </span>
              </div>
            } @else {
              <button type="button" class="mg-photo-share" aria-label="Llevar esta foto a mi portafolio de Shotra" (click)="sharing.set(e.id)">
                <i class="bi bi-send" aria-hidden="true"></i></button>
            }
          }
          @if (editable) {
            @if (confirming() === e.id) {
              <div class="mg-photo-over">
                <span>¿Quitar la foto?</span>
                <span class="mg-photo-btns">
                  <button type="button" class="mg-btn mg-btn-sm mg-btn-danger" [disabled]="busyId() === e.id" (click)="remove(e)">Quitar</button>
                  <button type="button" class="mg-btn mg-btn-sm mg-btn-sec" (click)="confirming.set(null)">No</button>
                </span>
              </div>
            } @else {
              <button type="button" class="mg-photo-del" aria-label="Quitar la foto" (click)="confirming.set(e.id)">
                <i class="bi bi-x-lg" aria-hidden="true"></i></button>
            }
          }
        </figure>
      }
      @for (p of pending(); track p.id) {
        <figure class="mg-photo">
          <img [src]="p.preview" alt="" />
          <div class="mg-photo-over" [class.is-error]="p.state === 'error'" role="status">
            @if (p.state === 'error') {
              <span><i class="bi bi-exclamation-circle" aria-hidden="true"></i> {{ p.error }}</span>
              <span class="mg-photo-btns">
                <button type="button" class="mg-btn mg-btn-sm" (click)="retry(p)">Reintentar</button>
                <button type="button" class="mg-btn mg-btn-sm mg-btn-sec" (click)="discard(p)">Descartar</button>
              </span>
            } @else {
              <span><i class="bi bi-cloud-arrow-up" aria-hidden="true"></i> {{ p.state === 'uploading' ? 'Subiendo…' : 'En espera…' }}</span>
            }
          </div>
        </figure>
      }
      @if (editable) {
        <label class="mg-photo-add">
          <input type="file" accept="image/*" [multiple]="!checklistKey" (change)="pick($event)" />
          <i class="bi bi-camera" aria-hidden="true"></i>
          <span>{{ shown().length || pending().length ? 'Otra foto' : 'Tomar foto' }}</span>
        </label>
      }
    </div>
    @if (!editable && !shown().length) { <p class="mg-small mg-muted">Sin fotos.</p> }
    @if (notice(); as n) { <p class="mg-error-text" role="alert">{{ n }}</p> }
  `,
})
export class EvidencePhotosComponent implements OnDestroy {
  private api = inject(ApiService);
  readonly offline = inject(OfflineService);

  @Input({ required: true }) workOrderId!: string;
  /** Todas las fotos de la OT; el componente muestra las que le tocan. */
  @Input({ required: true }) set items(v: WorkOrderEvidence[] | null | undefined) {
    this.all.set(v ?? []);
  }
  @Input() editable = false;
  /** Orden terminada: cada foto se puede llevar al portafolio de Shotra. */
  @Input() shotraShare = false;
  /** Ítem "photo" del checklist; sin él, fotos generales. */
  @Input() checklistKey: string | null = null;
  @Input() set defaultStage(v: EvidenceStage) {
    this.stage.set(v);
  }
  /** Emite la lista completa actualizada (subidas y borradas). */
  @Output() itemsChange = new EventEmitter<WorkOrderEvidence[]>();

  readonly stages = entries(EVIDENCE_STAGE);
  readonly stage = signal<EvidenceStage>('AFTER');
  readonly all = signal<WorkOrderEvidence[]>([]);
  readonly pending = signal<Pending[]>([]);
  readonly confirming = signal<string | null>(null);
  readonly busyId = signal<string | null>(null);
  readonly sharing = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  private uploading = false;

  readonly shown = computed(() =>
    this.all()
      .filter((e) => (e.checklistKey ?? null) === this.checklistKey)
      .sort((a, b) => STAGE_ORDER.indexOf(a.stage) - STAGE_ORDER.indexOf(b.stage) || a.createdAt.localeCompare(b.createdAt)),
  );

  label(e: WorkOrderEvidence): string {
    return (EVIDENCE_STAGE as Record<string, string>)[e.stage] ?? '';
  }

  /** Miniatura de Cloudinary (300 px) en vez de la foto completa. */
  thumb(url: string): string {
    if (url.startsWith('local:')) return this.offline.src(url);
    return url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_fill,w_300,h_300,q_auto,f_auto/') : url;
  }

  async pick(event: Event) {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.notice.set(null);
    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        this.notice.set('Solo se pueden agregar fotos.');
        continue;
      }
      const blob = await compressPhoto(file);
      if (blob.size > MAX_UPLOAD_BYTES) {
        this.notice.set('Una foto pesa más de 8 MB. Tómela de nuevo con menos resolución.');
        continue;
      }
      const takenAt = new Date(Math.min(file.lastModified || Date.now(), Date.now())).toISOString();
      this.pending.update((list) => [
        ...list,
        { id: newId(), preview: URL.createObjectURL(blob), blob, stage: this.stage(), takenAt, state: 'waiting' },
      ]);
    }
    void this.drain();
  }

  retry(p: Pending) {
    this.patch(p.id, { state: 'waiting', error: undefined });
    void this.drain();
  }

  discard(p: Pending) {
    URL.revokeObjectURL(p.preview);
    this.pending.update((list) => list.filter((x) => x.id !== p.id));
  }

  async remove(e: WorkOrderEvidence) {
    this.busyId.set(e.id);
    this.notice.set(null);
    try {
      await firstValueFrom(this.api.removeEvidence(this.workOrderId, e.id));
      this.emit(this.all().filter((x) => x.id !== e.id));
    } catch (err) {
      this.notice.set(errorMessage(err, 'No se pudo quitar la foto.'));
    } finally {
      this.busyId.set(null);
      this.confirming.set(null);
    }
  }

  async share(e: WorkOrderEvidence) {
    this.busyId.set(e.id);
    this.notice.set(null);
    try {
      const res = await firstValueFrom(this.api.shareToShotra(this.workOrderId, e.id));
      this.emit(this.all().map((x) => (x.id === e.id ? { ...x, shotraPortfolioAt: res.shotraPortfolioAt } : x)));
    } catch (err) {
      this.notice.set(errorMessage(err, 'No se pudo llevar la foto a Shotra.'));
    } finally {
      this.busyId.set(null);
      this.sharing.set(null);
    }
  }

  /** Sube las fotos en espera de a una (mejor con mala señal). */
  private async drain() {
    if (this.uploading) return;
    this.uploading = true;
    try {
      let next: Pending | undefined;
      while ((next = this.pending().find((p) => p.state === 'waiting'))) {
        const p = next;
        this.patch(p.id, { state: 'uploading' });
        try {
          const saved = await firstValueFrom(
            this.api.addEvidence(
              this.workOrderId,
              { id: p.id, stage: this.checklistKey ? 'AFTER' : p.stage, checklistKey: this.checklistKey ?? undefined, takenAt: p.takenAt },
              p.blob,
            ),
          );
          this.discard(p);
          this.emit([...this.all().filter((x) => x.id !== saved.id), saved]);
        } catch (err) {
          this.patch(p.id, { state: 'error', error: errorMessage(err, 'No se pudo subir.') });
        }
      }
    } finally {
      this.uploading = false;
    }
  }

  private patch(id: string, change: Partial<Pending>) {
    this.pending.update((list) => list.map((p) => (p.id === id ? { ...p, ...change } : p)));
  }

  private emit(list: WorkOrderEvidence[]) {
    this.all.set(list);
    this.itemsChange.emit(list);
  }

  /** Fotos que aún no se suben (para avisar antes de terminar la orden). */
  get unsent(): number {
    return this.pending().length;
  }

  ngOnDestroy() {
    for (const p of this.pending()) URL.revokeObjectURL(p.preview);
  }
}
