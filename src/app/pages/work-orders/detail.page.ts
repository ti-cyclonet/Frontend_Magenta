import { Component, ElementRef, Input, OnInit, ViewChild, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { directionsUrl, pointOf } from '../../core/map';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { BiPipe, CopPipe, FechaPipe, newId, whatsappLink } from '../../core/format';
import { COST_KIND, EQUIPMENT_STATUS, WORK_ORDER_KIND, WORK_ORDER_STATUS, entries } from '../../core/labels';
import { ProfileStore } from '../../core/profile.store';
import { ChecklistItemDef, CostKind, CostPreset, TeamMember, WorkOrderDetail, WorkOrderEvidence } from '../../core/models';
import { EvidencePhotosComponent } from '../../shared/evidence-photos.component';
import { OfflineService } from '../../core/offline/offline.service';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';
import { OnlineChargeComponent } from './online-charge.component';
import { PartOrdersComponent } from './part-orders.component';

@Component({
  selector: 'mg-work-order-detail',
  standalone: true,
  imports: [
    BiPipe, RouterLink, ReactiveFormsModule, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent,
    EvidencePhotosComponent, PartOrdersComponent, OnlineChargeComponent,
  ],
  templateUrl: './detail.page.html',
})
export class WorkOrderDetailPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  readonly offline = inject(OfflineService);
  private fb = inject(FormBuilder);

  @Input() id!: string;
  @ViewChild('cancelDialog') cancelDialog?: ElementRef<HTMLDialogElement>;

  readonly status = WORK_ORDER_STATUS;
  readonly kind = WORK_ORDER_KIND;
  readonly equipmentStatus = EQUIPMENT_STATUS;
  readonly costKinds = entries(COST_KIND);
  readonly costKind = COST_KIND;

  readonly wo = signal<WorkOrderDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly costError = signal<string | null>(null);
  readonly addingCost = signal(false);
  readonly cancelReason = signal('');
  readonly linkBusy = signal(false);
  readonly linkError = signal<string | null>(null);
  readonly copied = signal(false);
  readonly confirmRevoke = signal(false);
  /** Si el teléfono no deja copiar solo, el enlace queda a la vista para copiarlo a mano. */
  readonly manualUrl = signal<string | null>(null);

  /** El enlace del informe existe y no ha vencido. */
  readonly reportActive = computed(() => {
    const wo = this.wo();
    return !!wo?.reportToken && !!wo.reportTokenExpiresAt && new Date(wo.reportTokenExpiresAt).getTime() > Date.now();
  });

  private profile = inject(ProfileStore);
  /** La orden es de una empresa que se la asignó a este técnico. */
  readonly assignee = computed(() => this.wo()?.role === 'ASSIGNEE');
  readonly members = signal<TeamMember[]>([]);
  readonly me = computed(() => this.profile.technician()?.id ?? '');
  /** La empresa la hace ella misma. */
  readonly selfAssigned = computed(() => !!this.wo()?.assignedTechnician && this.wo()?.assignedTechnician?.id === this.wo()?.technicianId);
  /** La empresa puede asignar: orden abierta y que no venga de Shotra. */
  readonly canAssign = computed(() => !this.assignee() && this.isOpen() && this.wo()?.source !== 'SHOTRA' && this.members().length > 0);
  /** Avisarle al técnico asignado por WhatsApp. */
  readonly notifyUrl = computed(() => {
    const wo = this.wo();
    const phone = whatsappLink(wo?.assignedTechnician?.phone);
    if (!wo || !phone || this.selfAssigned()) return null;
    return `${phone}?text=${encodeURIComponent(`Hola, ${wo.assignedTechnician!.displayName}. Le asigné la orden ${wo.code} (${wo.title}). Véala en Magenta: ${location.origin}/ordenes/${wo.id}`)}`;
  });

  async assign(select: HTMLSelectElement) {
    const wo = this.wo();
    const to = select.value || null;
    if (!wo || to === (wo.assignedTechnician?.id ?? null)) return;
    if (wo.status !== 'SCHEDULED' && wo.assignedTechnician && !this.selfAssigned() && !(await this.notice.confirm({
      title: '¿Desea reasignar la orden?', text: `${wo.assignedTechnician.displayName} ya la empezó. Si la reasigna, dejará de verla.`, ok: 'Sí, reasignar',
    }))) {
      select.value = wo.assignedTechnician.id;
      return;
    }
    const name = select.selectedOptions[0]?.text.trim();
    await this.run(() => firstValueFrom(this.api.assign(wo.id, to)), !to ? 'La orden quedó sin asignar.' : to === wo.technicianId ? 'La orden quedó a su nombre.' : `Orden asignada a ${name}.`);
    // Si no se pudo, el selector vuelve a mostrar lo que vale.
    if (this.error()) select.value = wo.assignedTechnician?.id ?? '';
  }

  /** Se enciende por ciudad, cuando hay almacenes suficientes. */
  private readonly partsEnabled = signal(false);
  readonly canBuyParts = computed(() => this.partsEnabled() && this.isOpen() && this.offline.online());

  readonly isOpen = computed(() => {
    const s = this.wo()?.status;
    return s === 'SCHEDULED' || s === 'IN_PROGRESS' || s === 'ON_HOLD';
  });
  readonly whatsapp = computed(() => whatsappLink(this.wo()?.client.phone));
  readonly mapsUrl = computed(() => directionsUrl(pointOf(this.wo()), this.wo()?.address));
  /** Respuestas del checklist del tipo de equipo, para mostrarlas al terminar. */
  readonly checklist = computed(() => {
    const wo = this.wo();
    const defs: ChecklistItemDef[] = wo?.equipment?.type?.checklist ?? [];
    return defs
      .filter((d) => d.type !== 'photo')
      .map((d) => ({ label: d.label, unit: d.unit, value: wo?.checklist?.[d.key], type: d.type }))
      .filter((r) => r.value !== undefined && r.value !== null && r.value !== '');
  });

  /** Ítems "photo" del checklist que tienen fotos (para el informe). */
  readonly photoItems = computed(() => {
    const wo = this.wo();
    const keys = new Set((wo?.evidence ?? []).map((e) => e.checklistKey));
    return (wo?.equipment?.type?.checklist ?? []).filter((d) => d.type === 'photo' && keys.has(d.key));
  });

  /** Fotos generales (no ligadas a un ítem del checklist). */
  readonly generalPhotos = computed(() => (this.wo()?.evidence ?? []).filter((e) => !e.checklistKey).length);

  /** Fotos subidas o quitadas sin recargar la orden. */
  setEvidence(list: WorkOrderEvidence[]) {
    this.wo.update((wo) => (wo ? { ...wo, evidence: list } : wo));
  }

  readonly costForm = this.fb.group({
    kind: ['PARTS' as CostKind],
    description: ['', [Validators.required, Validators.maxLength(200)]],
    quantity: [1 as number | null, [Validators.required, Validators.min(0.001)]],
    unitCost: [null as number | null, [Validators.required, Validators.min(0)]],
  });
  private costId = newId();
  readonly presets = signal<CostPreset[]>([]);
  readonly presetId = signal('');
  readonly savePreset = signal(false);
  readonly presetGroups = computed(() =>
    this.costKinds
      .map(([kind]) => ({ kind, items: this.presets().filter((p) => p.kind === kind) }))
      .filter((g) => g.items.length),
  );

  /** Abre el formulario de costo con los precios del técnico (también sin señal: quedan guardados). */
  openCost() {
    this.addingCost.set(true);
    this.presetId.set('');
    this.savePreset.set(false);
    this.api.costPresets().subscribe({ next: (list) => this.presets.set(list), error: () => undefined });
  }

  applyPreset(id: string) {
    this.presetId.set(id);
    const p = this.presets().find((x) => x.id === id);
    if (!p) {
      this.costForm.patchValue({ description: '', quantity: 1, unitCost: null });
      return;
    }
    this.costForm.patchValue({ kind: p.kind, description: p.description, quantity: p.quantity, unitCost: p.unitCost });
  }

  constructor() {
    // Cuando se envían cambios guardados sin señal, se vuelve a leer la orden del servidor.
    let first = true;
    effect(() => {
      this.offline.version();
      if (first) return void (first = false);
      untracked(() => this.load());
    });
  }

  ngOnInit() {
    this.load();
    this.api.partsAvailability().subscribe({ next: (r) => this.partsEnabled.set(r.enabled), error: () => undefined });
    void this.profile.load().then((t) => {
      if (t?.teamName) this.api.team().subscribe({ next: (team) => this.members.set(team.members), error: () => undefined });
    });
  }

  load() {
    this.api.workOrder(this.id).subscribe({
      next: (wo) => {
        this.wo.set(wo);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar la orden.'));
        this.loading.set(false);
      },
    });
  }

  async setStatus(status: 'IN_PROGRESS' | 'ON_HOLD') {
    await this.run(() => firstValueFrom(this.api.changeStatus(this.id, status)), status === 'IN_PROGRESS' ? 'Orden en curso.' : 'Orden en pausa.');
  }

  openCancel() {
    this.cancelReason.set('');
    this.cancelDialog?.nativeElement.showModal();
  }

  async confirmCancel() {
    const reason = this.cancelReason().trim();
    if (reason.length < 3) return;
    this.cancelDialog?.nativeElement.close();
    await this.run(() => firstValueFrom(this.api.changeStatus(this.id, 'CANCELLED', reason)), 'Orden cancelada.');
  }

  async addCost() {
    if (this.costForm.invalid) {
      this.costForm.markAllAsTouched();
      this.costError.set('Escriba la descripción, la cantidad y el valor.');
      return;
    }
    const v = this.costForm.getRawValue();
    this.busy.set(true);
    this.costError.set(null);
    try {
      await firstValueFrom(
        this.api.addCost(this.id, {
          id: this.costId,
          kind: v.kind ?? 'OTHER',
          description: (v.description ?? '').trim(),
          quantity: Number(v.quantity),
          unitCost: Number(v.unitCost),
        }),
      );
      if (this.savePreset() && !this.presetId()) {
        // Lo guarda para la próxima; si falla (p. ej. sin señal), el costo ya quedó.
        this.api.createCostPreset({ kind: v.kind ?? 'OTHER', description: (v.description ?? '').trim(), quantity: Number(v.quantity), unitCost: Number(v.unitCost) })
          .subscribe({ error: () => undefined });
      }
      this.costId = newId();
      this.presetId.set('');
      this.costForm.reset({ kind: v.kind, description: '', quantity: 1, unitCost: null });
      this.addingCost.set(false);
      this.load();
      this.notice.done('Costo agregado.');
    } catch (err) {
      this.costError.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async removeCost(costId: string) {
    if (!(await this.notice.confirm({ title: '¿Desea quitar este costo?', ok: 'Sí, quitar', danger: true }))) return;
    await this.run(() => firstValueFrom(this.api.removeCost(this.id, costId)), 'Costo quitado.');
  }

  checkValue(value: unknown, type: string, unit?: string): string {
    if (type === 'check') return value === true ? 'Sí' : 'No';
    return `${value}${unit ? ' ' + unit : ''}`;
  }

  /** Enlace del informe para el cliente; lo crea si no hay uno vigente. */
  private async reportUrl(): Promise<string> {
    let wo = this.wo()!;
    if (!this.reportActive()) {
      const link = await firstValueFrom(this.api.createReportLink(wo.id));
      this.wo.update((w) => (w ? { ...w, reportToken: link.token, reportTokenExpiresAt: link.expiresAt } : w));
      wo = this.wo()!;
    }
    return `${location.origin}/informe/${wo.reportToken}`;
  }

  async sendReport() {
    const wo = this.wo();
    if (!wo) return;
    // Se abre la ventana ya (dentro del toque) para que el navegador no la bloquee.
    const win = window.open('', '_blank');
    this.linkBusy.set(true);
    this.linkError.set(null);
    try {
      const url = await this.reportUrl();
      const text = `Hola, ${wo.client.name}. Le comparto el informe del trabajo ${wo.code} (${wo.title}): ${url}`;
      const phone = whatsappLink(wo.client.phone);
      const wa = `${phone ?? 'https://wa.me/'}?text=${encodeURIComponent(text)}`;
      if (win) win.location.href = wa;
      else location.assign(wa);
    } catch (err) {
      win?.close();
      this.linkError.set(errorMessage(err, 'No se pudo crear el enlace. Intente de nuevo.'));
    } finally {
      this.linkBusy.set(false);
    }
  }

  async copyReport() {
    this.linkBusy.set(true);
    this.linkError.set(null);
    try {
      const url = await this.reportUrl();
      try {
        await navigator.clipboard.writeText(url);
        this.manualUrl.set(null);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2500);
      } catch {
        this.manualUrl.set(url);
      }
    } catch (err) {
      this.linkError.set(errorMessage(err, 'No se pudo crear el enlace. Intente de nuevo.'));
    } finally {
      this.linkBusy.set(false);
    }
  }

  async revokeReport() {
    const wo = this.wo();
    if (!wo) return;
    this.linkBusy.set(true);
    this.linkError.set(null);
    try {
      await firstValueFrom(this.api.revokeReportLink(wo.id));
      this.wo.update((w) => (w ? { ...w, reportToken: null, reportTokenExpiresAt: null } : w));
      this.manualUrl.set(null);
      this.notice.done('El enlace del informe ya no funciona.');
    } catch (err) {
      this.linkError.set(errorMessage(err, 'No se pudo desactivar el enlace.'));
    } finally {
      this.linkBusy.set(false);
      this.confirmRevoke.set(false);
    }
  }

  private async run(action: () => Promise<unknown>, done?: string) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      this.load();
      if (done) this.notice.done(done);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
