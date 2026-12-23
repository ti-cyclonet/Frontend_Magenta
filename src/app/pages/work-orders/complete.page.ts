import { Component, Input, OnInit, QueryList, ViewChild, ViewChildren, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, dateInputToIso, isoToDateInput } from '../../core/format';
import { EQUIPMENT_STATUS, entries } from '../../core/labels';
import { ChecklistItemDef, EquipmentStatus, PartOrder, WorkOrderDetail, WorkOrderEvidence } from '../../core/models';
import { EvidencePhotosComponent } from '../../shared/evidence-photos.component';
import { SignaturePadComponent } from '../../shared/signature-pad.component';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';
import { PartOrdersComponent, isPendingPart } from './part-orders.component';

/**
 * Cierre de la OT: checklist del tipo de equipo (con sus fotos), fotos del
 * trabajo, valor cobrado (base de la comisión de Magenta), informe, cómo queda
 * el equipo y firma de quien recibe. Cerrar dos veces no cobra dos veces (el
 * backend lo controla).
 */
@Component({
  selector: 'mg-complete-work-order',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, ErrorComponent, LoadingComponent, EvidencePhotosComponent, SignaturePadComponent, PartOrdersComponent],
  templateUrl: './complete.page.html',
})
export class CompleteWorkOrderPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);

  @Input() id!: string;

  readonly equipmentStatuses = entries(EQUIPMENT_STATUS).filter(([k]) => k !== 'RETIRED');
  readonly wo = signal<WorkOrderDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly confirming = signal(false);
  readonly evidence = signal<WorkOrderEvidence[]>([]);
  /** Firma tomada al revisar (el lienzo puede cambiar después). */
  private signature: Blob | null = null;
  readonly signed = signal(false);

  @ViewChild(SignaturePadComponent) private pad?: SignaturePadComponent;
  @ViewChildren(EvidencePhotosComponent) private photoLists?: QueryList<EvidencePhotosComponent>;

  answers: Record<string, unknown> = {};
  chargedAmount: number | null = null;
  findings = '';
  recommendations = '';
  signedByName = '';
  equipmentStatus: EquipmentStatus = 'OPERATIVE';
  nextMaintenance = '';

  readonly items = computed<ChecklistItemDef[]>(() => this.wo()?.equipment?.type?.checklist ?? []);
  /** OT de Shotra: el valor es el acordado allá y no se escribe. */
  readonly shotraPrice = computed(() => {
    const wo = this.wo();
    return wo?.source === 'SHOTRA' && wo.shotraAgreedPrice != null ? wo.shotraAgreedPrice : null;
  });

  /** Repuestos que pidió y no ha marcado como recibidos: su costo todavía no está en la orden. */
  readonly pendingParts = computed(() => (this.wo()?.partOrders ?? []).filter((p) => p.mine && isPendingPart(p)));

  onParts(list: PartOrder[]) {
    this.wo.update((wo) => (wo ? { ...wo, partOrders: (wo.partOrders ?? []).map((p) => list.find((x) => x.id === p.id) ?? p) } : wo));
  }

  /** Orden de una empresa con el valor ya fijado: el técnico no lo escribe. */
  readonly agreedPrice = computed(() => {
    const wo = this.wo();
    return wo?.role === 'ASSIGNEE' && wo.source !== 'SHOTRA' && wo.agreedAmount != null ? wo.agreedAmount : null;
  });

  /** Tasa de la comisión, para avisar si el valor deja pérdida (null: no se pudo leer). */
  private readonly rate = signal<number | null>(null);

  /** Lo que perdería el dueño de la orden con el valor escrito; null si no pierde o si no cobró. */
  loss(): { amount: number; costs: number; fee: number } | null {
    const wo = this.wo();
    const charged = Number(this.chargedAmount) || 0;
    if (!wo?.totals || charged <= 0) return null;
    const costs = wo.totals.costs;
    const fee = Math.round((charged * (this.rate() ?? 0)) / 100);
    const amount = costs + fee - charged;
    return amount > 0 ? { amount, costs, fee } : null;
  }

  async ngOnInit() {
    this.api.statement().subscribe({ next: (s) => this.rate.set(s.ratePercent ?? null), error: () => undefined });
    try {
      const wo = await firstValueFrom(this.api.workOrder(this.id));
      if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') {
        await this.router.navigate(['/ordenes', wo.id], { replaceUrl: true });
        return;
      }
      this.wo.set(wo);
      if (wo.source === 'SHOTRA' && wo.shotraAgreedPrice != null) this.chargedAmount = wo.shotraAgreedPrice;
      else if (wo.agreedAmount != null) this.chargedAmount = wo.agreedAmount;
      this.evidence.set(wo.evidence ?? []);
      this.answers = { ...(wo.checklist ?? {}) };
      this.findings = wo.findings ?? '';
      this.recommendations = wo.recommendations ?? '';
      if (wo.equipment) {
        this.equipmentStatus = wo.equipment.status === 'RETIRED' ? 'OPERATIVE' : wo.equipment.status;
        // Si la fecha prevista ya pasó (este trabajo es ese mantenimiento), se sugiere la siguiente.
        const next = wo.equipment.nextMaintenanceAt;
        const pending = next && new Date(next).getTime() > Date.now() + 86_400_000;
        this.nextMaintenance = pending ? isoToDateInput(next) : this.suggestNext(wo);
      }
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar la orden.'));
    } finally {
      this.loading.set(false);
    }
  }

  /** Preventivo: sugiere el próximo en 3 meses. */
  private suggestNext(wo: WorkOrderDetail): string {
    if (wo.kind !== 'PREVENTIVE') return '';
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return isoToDateInput(d.toISOString());
  }

  /** Obligatorios sin responder; una foto obligatoria necesita al menos una foto subida. */
  missing(): string[] {
    const photos = new Set(this.evidence().map((e) => e.checklistKey).filter(Boolean));
    return this.items()
      .filter((i) => i.required)
      .filter((i) => {
        if (i.type === 'photo') return !photos.has(i.key);
        const v = this.answers[i.key];
        return i.type === 'check' ? v !== true : v === undefined || v === null || String(v).trim() === '';
      })
      .map((i) => i.label);
  }

  /** Guarda el avance del checklist sin cerrar (por si se cae la señal). */
  async saveProgress() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(
        this.api.updateWorkOrder(this.id, {
          checklist: this.cleanAnswers(),
          findings: this.findings.trim() || undefined,
          recommendations: this.recommendations.trim() || undefined,
        }),
      );
      await this.router.navigate(['/ordenes', this.id]);
      this.notice.done('Guardamos su avance.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  onPhotos(list: WorkOrderEvidence[]) {
    this.evidence.set(list);
    this.error.set(null);
  }

  photosOf(key: string | null): number {
    return this.evidence().filter((e) => (e.checklistKey ?? null) === key).length;
  }

  async review() {
    const unsent = this.photoLists?.reduce((n, list) => n + list.unsent, 0) ?? 0;
    if (unsent) {
      this.error.set(
        unsent === 1
          ? 'Hay una foto sin subir. Espere a que suba o descártela.'
          : `Hay ${unsent} fotos sin subir. Espere a que suban o descártelas.`,
      );
      return;
    }
    const missing = this.missing();
    if (missing.length) {
      this.error.set(`Falta responder: ${missing.join(', ')}.`);
      return;
    }
    if (this.chargedAmount === null || this.chargedAmount === undefined || Number.isNaN(Number(this.chargedAmount)) || Number(this.chargedAmount) < 0) {
      this.error.set('Escriba cuánto le cobró al cliente. Si no cobró, escriba 0.');
      return;
    }
    this.signature = (await this.pad?.toPng()) ?? null;
    this.signed.set(!!this.signature);
    if (this.signature && !this.signedByName.trim()) {
      this.error.set('Escriba el nombre de quien firma.');
      return;
    }
    this.error.set(null);
    this.confirming.set(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async complete() {
    const wo = this.wo();
    if (!wo) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      // La firma va primero: si no sube, la orden no se cierra sin ella.
      if (this.signature) await firstValueFrom(this.api.setSignature(this.id, this.signature));
      await firstValueFrom(
        this.api.complete(this.id, {
          chargedAmount: Math.round(Number(this.chargedAmount) * 100) / 100,
          checklist: this.cleanAnswers(),
          findings: this.findings.trim() || undefined,
          recommendations: this.recommendations.trim() || undefined,
          signedByName: this.signedByName.trim() || undefined,
          equipmentStatus: wo.equipment ? this.equipmentStatus : undefined,
          nextMaintenanceAt: wo.equipment ? dateInputToIso(this.nextMaintenance) : undefined,
        }),
      );
      await this.router.navigate(['/ordenes', this.id], { replaceUrl: true });
      this.notice.done('Orden terminada.');
    } catch (err) {
      this.confirming.set(false);
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  private cleanAnswers(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const item of this.items()) {
      const v = this.answers[item.key];
      if (v === undefined || v === null || v === '') continue;
      out[item.key] = item.type === 'number' ? Number(v) : v;
    }
    return out;
  }
}
