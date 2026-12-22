import { Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { NoticeService } from '../core/notice.service';
import { errorMessage } from '../core/errors';
import { FechaPipe, dateTimeInputToIso, isoToDateTimeInput } from '../core/format';
import { MaintenancePlan, TeamMember } from '../core/models';
import { ProfileStore } from '../core/profile.store';
import { ErrorComponent } from './ui';

const DURATIONS = [
  { value: 0, label: 'Sin definir' }, { value: 30, label: '30 min' }, { value: 60, label: '1 hora' }, { value: 90, label: '1 h 30' },
  { value: 120, label: '2 horas' }, { value: 180, label: '3 horas' }, { value: 240, label: '4 horas' }, { value: 480, label: 'Todo el día' },
];
const LEADS = [
  { value: 0, label: 'El mismo día' }, { value: 1, label: '1 día antes' }, { value: 3, label: '3 días antes' },
  { value: 7, label: '7 días antes' }, { value: 14, label: '14 días antes' }, { value: 30, label: '30 días antes' },
];

/**
 * Mantenimiento recurrente del equipo ("cada 3 meses"): unos días antes de
 * cada fecha, Magenta crea sola la orden preventiva y la pone en la agenda.
 */
@Component({
  selector: 'mg-maintenance-plan',
  standalone: true,
  imports: [FormsModule, FechaPipe, ErrorComponent],
  template: `
    <div class="mg-section"><h2>Mantenimiento recurrente</h2></div>
    @if (editing()) {
      <form class="mg-card mg-form" (ngSubmit)="save()" novalidate>
        <div class="mg-field">
          <span class="mg-label" id="plan-every">Cada</span>
          <div class="mg-row" role="group" aria-labelledby="plan-every">
            <input class="mg-input mg-num" type="number" inputmode="numeric" min="1" max="52" name="every" [(ngModel)]="every" aria-label="Cantidad" style="max-width:6rem" />
            <div class="mg-seg" role="group" aria-label="Unidad">
              <button type="button" [attr.aria-pressed]="unit === 'MONTHS'" (click)="unit = 'MONTHS'">Meses</button>
              <button type="button" [attr.aria-pressed]="unit === 'WEEKS'" (click)="unit = 'WEEKS'">Semanas</button>
            </div>
          </div>
        </div>
        <div class="mg-field">
          <label for="plan-next">Próxima visita</label>
          <input id="plan-next" class="mg-input" type="datetime-local" name="next" [(ngModel)]="next" />
          <span class="mg-hint">Las siguientes se calculan desde esta fecha y hora.</span>
        </div>
        <div class="mg-row">
          <div class="mg-field">
            <label for="plan-dur">Duración</label>
            <select id="plan-dur" class="mg-select" name="dur" [(ngModel)]="duration">
              @for (d of durations; track d.value) { <option [ngValue]="d.value">{{ d.label }}</option> }
            </select>
          </div>
          <div class="mg-field">
            <label for="plan-lead">Crear la orden</label>
            <select id="plan-lead" class="mg-select" name="lead" [(ngModel)]="lead">
              @for (l of leads; track l.value) { <option [ngValue]="l.value">{{ l.label }}</option> }
            </select>
          </div>
        </div>
        <div class="mg-field">
          <label for="plan-title">Título de la orden <span class="mg-muted">(opcional)</span></label>
          <input id="plan-title" class="mg-input" name="title" maxlength="160" [(ngModel)]="title" [placeholder]="'Mantenimiento preventivo: ' + equipmentName" />
        </div>
        @if (isCompany() && members(); as team) {
          @if (team.length || who) {
            <div class="mg-field">
              <label for="plan-who">¿Quién lo hace?</label>
              <select id="plan-who" class="mg-select" name="who" [(ngModel)]="who">
                <option value="">Sin asignar</option>
                <option [value]="me()">Lo hago yo</option>
                @for (m of team; track m.id) { <option [value]="m.id">{{ m.displayName }}</option> }
              </select>
              <span class="mg-hint">Cada orden nueva le llega ya asignada. Las que ya se crearon no cambian.</span>
            </div>
          }
        }
        <mg-error [message]="error()" />
        <div class="mg-actions" style="margin-top:0">
          <button type="button" class="mg-btn mg-btn-ghost" (click)="editing.set(false); error.set(null)">Cancelar</button>
          <button type="submit" class="mg-btn" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar' }}</button>
        </div>
      </form>
    } @else {
    @if (plan; as p) {
      <div class="mg-card">
        <p style="margin:0"><strong>Cada {{ p.every }} {{ unitLabel(p) }}</strong>
          @if (!p.active) { <span class="mg-badge mg-badge-gris" style="margin-left:.35rem"><i class="bi bi-pause-circle" aria-hidden="true"></i>En pausa</span> }</p>
        <dl class="mg-dl" style="margin-top:.5rem">
          <dt>Próxima visita</dt><dd>{{ p.nextDueAt | fecha: 'completa' }}</dd>
          <dt>Orden</dt><dd>{{ p.leadDays ? 'Se crea ' + p.leadDays + (p.leadDays === 1 ? ' día' : ' días') + ' antes' : 'Se crea el mismo día' }}</dd>
          @if (isCompany()) { <dt>Técnico</dt><dd>{{ whoLabel(p) }}</dd> }
        </dl>
        <mg-error [message]="error()" />
        <div class="mg-actions">
          <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" (click)="startEdit()"><i class="bi bi-pencil" aria-hidden="true"></i>Editar</button>
          <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" [disabled]="busy()" (click)="toggle(p)">
            <i class="bi" [class.bi-pause-fill]="p.active" [class.bi-play-fill]="!p.active" aria-hidden="true"></i>{{ p.active ? 'Pausar' : 'Reanudar' }}</button>
          @if (confirmRemove()) {
            <button type="button" class="mg-btn mg-btn-danger mg-btn-sm" [disabled]="busy()" (click)="remove()">Sí, quitar</button>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="confirmRemove.set(false)">No</button>
          } @else {
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="confirmRemove.set(true)">Quitar</button>
          }
        </div>
      </div>
    } @else {
      <div class="mg-card">
        <p class="mg-small mg-muted" style="margin:0 0 .75rem">Programe este equipo y Magenta creará sola la orden de mantenimiento antes de cada fecha, con su lista de revisión, y la pondrá en la agenda.</p>
        <button type="button" class="mg-btn mg-btn-sec mg-btn-block" (click)="startEdit()"><i class="bi bi-arrow-repeat" aria-hidden="true"></i>Programar mantenimiento recurrente</button>
      </div>
    }
    }
  `,
})
export class MaintenancePlanComponent {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private profile = inject(ProfileStore);

  @Input({ required: true }) equipmentId!: string;
  @Input() equipmentName = '';
  @Input() plan: MaintenancePlan | null | undefined = null;
  /** Fecha sugerida si no hay plan: el próximo mantenimiento del equipo. */
  @Input() suggestedDate: string | null = null;
  /** Cambió el plan (o se crearon órdenes): la hoja de vida se vuelve a leer. */
  @Output() changed = new EventEmitter<void>();

  readonly durations = DURATIONS;
  readonly leads = LEADS;
  readonly editing = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly confirmRemove = signal(false);
  readonly isCompany = computed(() => !!this.profile.technician()?.teamName);
  readonly me = computed(() => this.profile.technician()?.id ?? '');
  /** El equipo de trabajo; null hasta que carga: sin él no se ofrece ni se cambia el técnico. */
  readonly members = signal<TeamMember[] | null>(null);

  every = 3;
  unit: 'WEEKS' | 'MONTHS' = 'MONTHS';
  next = '';
  duration = 60;
  lead = 7;
  title = '';
  who = '';

  whoLabel(p: MaintenancePlan) {
    return !p.assignedTechnician ? 'Sin asignar' : p.assignedTechnician.id === this.me() ? 'Usted' : p.assignedTechnician.displayName;
  }

  unitLabel(p: MaintenancePlan) {
    return p.unit === 'WEEKS' ? (p.every === 1 ? 'semana' : 'semanas') : p.every === 1 ? 'mes' : 'meses';
  }

  startEdit() {
    const p = this.plan;
    this.every = p?.every ?? 3;
    this.unit = p?.unit ?? 'MONTHS';
    this.duration = p?.durationMinutes ?? 60;
    this.lead = p?.leadDays ?? 7;
    this.title = p?.title ?? '';
    this.who = p?.assignedTechnician?.id ?? '';
    this.members.set(null);
    if (this.isCompany()) this.api.team().subscribe({ next: (t) => this.members.set(t.members), error: () => undefined });
    const base = p?.nextDueAt ?? (this.suggestedDate && new Date(this.suggestedDate).getTime() > Date.now() ? this.suggestedDate : null);
    // Sin fecha: en un mes, a las 9:00 a. m.
    this.next = base ? isoToDateTimeInput(base) : isoToDateTimeInput(new Date(Date.now() + 30 * 86_400_000).toISOString()).slice(0, 11) + '09:00';
    this.error.set(null);
    this.editing.set(true);
  }

  async save() {
    const every = Math.round(Number(this.every));
    if (!(every >= 1 && every <= 52)) return this.error.set('Escriba cada cuánto: de 1 a 52.');
    const iso = dateTimeInputToIso(this.next);
    if (!iso) return this.error.set('Elija la fecha y hora de la próxima visita.');
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.savePlan(this.equipmentId, {
        every, unit: this.unit, nextDueAt: iso, leadDays: this.lead, active: this.plan?.active ?? true,
        durationMinutes: this.duration || undefined, title: this.title.trim() || undefined,
        assignedTechnicianId: this.isCompany() && this.members() ? this.who || null : undefined,
      }));
      this.editing.set(false);
      this.changed.emit();
      this.notice.done('Guardamos el mantenimiento recurrente.');
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo guardar el plan.'));
    } finally {
      this.busy.set(false);
    }
  }

  async toggle(p: MaintenancePlan) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.savePlan(this.equipmentId, {
        every: p.every, unit: p.unit, nextDueAt: p.nextDueAt, leadDays: p.leadDays, active: !p.active,
        durationMinutes: p.durationMinutes ?? undefined, title: p.title ?? undefined,
      }));
      this.changed.emit();
      this.notice.done(p.active ? 'Mantenimiento recurrente en pausa.' : 'Mantenimiento recurrente activo.');
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo cambiar el plan.'));
    } finally {
      this.busy.set(false);
    }
  }

  async remove() {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.deletePlan(this.equipmentId));
      this.confirmRemove.set(false);
      this.changed.emit();
      this.notice.done('Quitamos el mantenimiento recurrente.');
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo quitar el plan.'));
    } finally {
      this.busy.set(false);
    }
  }
}
