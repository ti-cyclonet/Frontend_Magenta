import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, dateInputToIso, isoToDateInput } from '../../core/format';
import { EQUIPMENT_STATUS, entries } from '../../core/labels';
import { ChecklistItemDef, EquipmentStatus, WorkOrderDetail } from '../../core/models';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

/**
 * Cierre de la OT: checklist del tipo de equipo, valor cobrado (base de la
 * comisión de Magenta), informe, quién recibe y cómo queda el equipo. Cerrar
 * dos veces no cobra dos veces (el backend lo controla).
 */
@Component({
  selector: 'mg-complete-work-order',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, ErrorComponent, LoadingComponent],
  templateUrl: './complete.page.html',
})
export class CompleteWorkOrderPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);

  @Input() id!: string;

  readonly equipmentStatuses = entries(EQUIPMENT_STATUS).filter(([k]) => k !== 'RETIRED');
  readonly wo = signal<WorkOrderDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly confirming = signal(false);

  answers: Record<string, unknown> = {};
  chargedAmount: number | null = null;
  findings = '';
  recommendations = '';
  signedByName = '';
  equipmentStatus: EquipmentStatus = 'OPERATIVE';
  nextMaintenance = '';

  readonly items = computed<ChecklistItemDef[]>(() => this.wo()?.equipment?.type?.checklist ?? []);
  readonly hasPhotoItems = computed(() => this.items().some((i) => i.type === 'photo'));

  async ngOnInit() {
    try {
      const wo = await firstValueFrom(this.api.workOrder(this.id));
      if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') {
        await this.router.navigate(['/ordenes', wo.id], { replaceUrl: true });
        return;
      }
      this.wo.set(wo);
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

  /** Obligatorios sin responder (las fotos todavía no bloquean, como en el backend). */
  missing(): string[] {
    return this.items()
      .filter((i) => i.required && i.type !== 'photo')
      .filter((i) => {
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
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  review() {
    const missing = this.missing();
    if (missing.length) {
      this.error.set(`Falta responder: ${missing.join(', ')}.`);
      return;
    }
    if (this.chargedAmount === null || this.chargedAmount === undefined || Number.isNaN(Number(this.chargedAmount)) || Number(this.chargedAmount) < 0) {
      this.error.set('Escriba cuánto le cobró al cliente. Si no cobró, escriba 0.');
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
