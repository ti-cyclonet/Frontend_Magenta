import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, WorkOrderInput } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { dateTimeInputToIso, isoToDateTimeInput, newId } from '../../core/format';
import { GeoPoint, pointOf } from '../../core/map';
import { safeReturn } from '../../core/nav';
import { WORK_ORDER_KIND, entries } from '../../core/labels';
import { ProfileStore } from '../../core/profile.store';
import { Client, Equipment, TeamMember, WorkOrderDetail, WorkOrderKind } from '../../core/models';
import { LocationFieldComponent } from '../../shared/location-field.component';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

const DURATIONS = [
  { value: 30, label: '30 min' },
  { value: 60, label: '1 hora' },
  { value: 90, label: '1 h 30' },
  { value: 120, label: '2 horas' },
  { value: 180, label: '3 horas' },
  { value: 240, label: '4 horas' },
  { value: 480, label: 'Todo el día' },
];

/** Crear (ordenes/nueva?cliente=&equipo=) o editar (ordenes/:id/editar) una OT abierta. */
@Component({
  selector: 'mg-work-order-form',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ErrorComponent, LoadingComponent, LocationFieldComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" [routerLink]="id ? ['/ordenes', id] : '/ordenes'" aria-label="Volver"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>{{ id ? 'Editar orden' : 'Nueva orden' }}</h1>
      </div>

      @if (loading()) {
        <mg-loading />
      } @else {
        <form class="mg-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          @if (editing(); as wo) {
            <div class="mg-card">
              <dl class="mg-dl">
                <dt>Orden</dt><dd>{{ wo.code }}</dd>
                <dt>Cliente</dt><dd>{{ wo.client.name }}</dd>
                <dt>Equipo</dt><dd>{{ wo.equipment?.name || 'Sin equipo' }}</dd>
              </dl>
            </div>
          } @else {
            <div class="mg-field">
              <label for="clientId">Cliente</label>
              @if (clients().length) {
                <select id="clientId" class="mg-select" formControlName="clientId" (change)="onClient()">
                  <option value="" disabled>Elija un cliente</option>
                  @for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }
                </select>
              }
              <a class="mg-small" routerLink="/clientes/nuevo" [queryParams]="{ volver: '/ordenes/nueva' }">
                <i class="bi bi-plus" aria-hidden="true"></i>Agregar un cliente nuevo</a>
            </div>

            @if (form.value.clientId) {
              <div class="mg-field">
                <label for="equipmentId">Equipo <span class="mg-muted">(opcional)</span></label>
                <select id="equipmentId" class="mg-select" formControlName="equipmentId">
                  <option value="">Sin equipo</option>
                  @for (e of equipment(); track e.id) { <option [value]="e.id">{{ e.name }}</option> }
                </select>
                <a class="mg-small" routerLink="/equipos/nuevo"
                   [queryParams]="{ cliente: form.value.clientId, volver: '/ordenes/nueva?cliente=' + form.value.clientId }">
                  <i class="bi bi-plus" aria-hidden="true"></i>Agregar un equipo a este cliente</a>
              </div>
            }
          }

          <div class="mg-field">
            <span class="mg-label" id="kind-label">Tipo de trabajo</span>
            <div class="mg-seg" role="group" aria-labelledby="kind-label">
              @for (k of kinds; track k[0]) {
                <button type="button" [attr.aria-pressed]="form.value.kind === k[0]" (click)="form.patchValue({ kind: k[0] })">{{ k[1] }}</button>
              }
            </div>
          </div>

          <div class="mg-field">
            <label for="title">¿Qué hay que hacer?</label>
            <input id="title" class="mg-input" formControlName="title" maxlength="160" placeholder="Ej.: Mantenimiento del aire de la sala" />
          </div>
          <div class="mg-field">
            <label for="description">Detalles <span class="mg-muted">(opcional)</span></label>
            <textarea id="description" class="mg-textarea" formControlName="description" maxlength="4000"
                      placeholder="Lo que le contó el cliente, la falla, qué llevar…"></textarea>
          </div>

          <div class="mg-row">
            <div class="mg-field">
              <label for="scheduledAt">Fecha y hora</label>
              <input id="scheduledAt" class="mg-input" type="datetime-local" formControlName="scheduledAt" />
            </div>
            <div class="mg-field">
              <label for="duration">Duración aproximada</label>
              <select id="duration" class="mg-select" formControlName="durationMinutes">
                <option [ngValue]="null">Sin definir</option>
                @for (d of durations; track d.value) { <option [ngValue]="d.value">{{ d.label }}</option> }
              </select>
            </div>
          </div>

          @if (editing()?.kotizaCitaId) { <p class="mg-muted">Si cambia la fecha o la duración, también cambia la cita en Kotiza. Si su cliente dejó un correo, se le avisa la nueva hora.</p> }

          <div class="mg-field">
            <label for="address">Dirección</label>
            <input id="address" class="mg-input" formControlName="address" maxlength="240" autocomplete="street-address" />
            <span class="mg-hint">Si la deja vacía, se usa la del cliente.</span>
          </div>
          <mg-location-field [(value)]="point" [hint]="id ? 'Si cambia la dirección, revísela.' : 'Márquela solo si no es donde el cliente.'" />

          @if (isCompany()) {
            @if (!id && members().length) {
              <div class="mg-field">
                <label for="assigned">¿Quién la hace?</label>
                <select id="assigned" class="mg-select" formControlName="assignedTechnicianId">
                  <option value="">Sin asignar</option>
                  <option [value]="me()">La hago yo</option>
                  @for (m of members(); track m.id) { <option [value]="m.id">{{ m.displayName }}</option> }
                </select>
              </div>
            }
            @if (editing()?.source !== 'SHOTRA') {
              <div class="mg-field">
                <label for="agreed">Valor para el cliente (COP) <span class="mg-muted">(opcional)</span></label>
                <input id="agreed" class="mg-input mg-num" type="number" inputmode="numeric" min="0" step="1" formControlName="agreedAmount" />
                <span class="mg-hint">Si lo escribe, el técnico lo ve y no lo puede cambiar. Si lo deja vacío, él escribe lo que cobró.</span>
              </div>
            }
          }

          <mg-error [message]="error()" />
          <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
            {{ busy() ? 'Guardando…' : id ? 'Guardar cambios' : 'Crear orden' }}
          </button>
        </form>
      }
    </div>
  `,
})
export class WorkOrderFormPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private profile = inject(ProfileStore);

  @Input() id?: string;
  @Input() volver?: string;
  point: GeoPoint | null = null;
  @Input() cliente?: string;
  @Input() equipo?: string;
  /** Fecha y hora sugeridas (desde la agenda): AAAA-MM-DDTHH:mm. */
  @Input() fecha?: string;
  /** Técnico sugerido (desde la agenda o la lista filtradas). */
  @Input() tecnico?: string;

  readonly kinds = entries(WORK_ORDER_KIND);
  readonly durations = DURATIONS;
  readonly form = this.fb.group({
    clientId: ['', Validators.required],
    equipmentId: [''],
    kind: ['CORRECTIVE' as WorkOrderKind],
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    description: [''],
    scheduledAt: [''],
    durationMinutes: [null as number | null],
    address: [''],
    assignedTechnicianId: [''],
    agreedAmount: [null as number | null, [Validators.min(0), Validators.max(1_000_000_000)]],
  });
  readonly isCompany = computed(() => !!this.profile.technician()?.teamName);
  readonly me = computed(() => this.profile.technician()?.id ?? '');
  readonly members = signal<TeamMember[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly clients = signal<Client[]>([]);
  readonly equipment = signal<Equipment[]>([]);
  readonly editing = signal<WorkOrderDetail | null>(null);
  /** Id de la nueva OT: si se reintenta por mala señal, no se crea dos veces. */
  private readonly newId = newId();

  async ngOnInit() {
    try {
      if (this.id) {
        const wo = await firstValueFrom(this.api.workOrder(this.id));
        if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED' || wo.role === 'ASSIGNEE') {
          await this.router.navigate(['/ordenes', wo.id]);
          return;
        }
        this.editing.set(wo);
        this.point = pointOf(wo);
        this.form.patchValue({
          clientId: wo.clientId,
          kind: wo.kind,
          title: wo.title,
          description: wo.description ?? '',
          scheduledAt: isoToDateTimeInput(wo.scheduledAt),
          durationMinutes: wo.durationMinutes,
          address: wo.address ?? '',
          agreedAmount: wo.agreedAmount ?? null,
        });
      } else {
        if (this.fecha && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(this.fecha)) this.form.patchValue({ scheduledAt: this.fecha });
        // Sin el equipo (p. ej. sin señal y nunca abierto) igual se puede crear la orden.
        if ((await this.profile.load())?.teamName) {
          this.api.team().subscribe({
            next: (t) => {
              this.members.set(t.members);
              if (this.tecnico && (this.tecnico === this.me() || t.members.some((m) => m.id === this.tecnico))) this.form.patchValue({ assignedTechnicianId: this.tecnico });
            },
            error: () => undefined,
          });
        }
        this.clients.set(await firstValueFrom(this.api.clients({ take: 200 })));
        if (this.cliente && this.clients().some((c) => c.id === this.cliente)) {
          this.form.patchValue({ clientId: this.cliente });
          await this.loadEquipment();
          if (this.equipo && this.equipment().some((e) => e.id === this.equipo)) {
            this.form.patchValue({ equipmentId: this.equipo, kind: 'PREVENTIVE' });
          }
        }
      }
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar los datos.'));
    } finally {
      this.loading.set(false);
    }
  }

  async onClient() {
    this.form.patchValue({ equipmentId: '' });
    await this.loadEquipment();
  }

  private async loadEquipment() {
    const clientId = this.form.value.clientId;
    this.equipment.set(clientId ? await firstValueFrom(this.api.equipmentList({ clientId, take: 200 })) : []);
  }

  async save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.form.controls.clientId.invalid ? 'Elija el cliente.' : this.form.controls.agreedAmount.invalid ? 'Revise el valor para el cliente.' : 'Escriba qué hay que hacer.');
      return;
    }
    const v = this.form.getRawValue();
    const data: WorkOrderInput = {
      kind: v.kind ?? 'CORRECTIVE',
      title: (v.title ?? '').trim(),
      description: v.description?.trim() || undefined,
      scheduledAt: dateTimeInputToIso(v.scheduledAt),
      durationMinutes: v.durationMinutes ?? undefined,
      address: v.address?.trim() || undefined,
      latitude: this.point?.lat ?? (this.id ? null : undefined),
      longitude: this.point?.lng ?? (this.id ? null : undefined),
      // null quita el valor que había; al crear, sin valor no se envía.
      agreedAmount: !this.isCompany() ? undefined : v.agreedAmount != null ? Math.round(Number(v.agreedAmount) * 100) / 100 : this.id ? null : undefined,
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (this.id) {
        await firstValueFrom(this.api.updateWorkOrder(this.id, data));
        await this.router.navigateByUrl(safeReturn(this.volver) ?? `/ordenes/${this.id}`);
        this.notice.done('Guardamos los cambios.');
      } else {
        const wo = await firstValueFrom(
          this.api.createWorkOrder({ ...data, id: this.newId, clientId: v.clientId!, equipmentId: v.equipmentId || undefined, assignedTechnicianId: v.assignedTechnicianId || undefined }),
        );
        await this.router.navigate(['/ordenes', wo.id], { replaceUrl: true });
        this.notice.done('Orden creada.');
      }
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
