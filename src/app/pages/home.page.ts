import { Component, OnInit, computed, inject, signal, effect, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { ApiService } from '../core/api.service';
import { RefreshService } from '../core/refresh.service';
import { errorMessage } from '../core/errors';
import { BiPipe, CopPipe, FechaPipe, currentPeriod, todayBounds } from '../core/format';
import { EQUIPMENT_STATUS, WORK_ORDER_STATUS, teamLabel } from '../core/labels';
import { homeAlerts } from '../core/home-alerts';
import { Equipment, MonthSummary, Statement, WorkOrder } from '../core/models';
import { ProfileStore } from '../core/profile.store';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../shared/ui';

@Component({
  selector: 'mg-home',
  standalone: true,
  imports: [BiPipe, RouterLink, CopPipe, FechaPipe, BadgeComponent, LoadingComponent, ErrorComponent],
  template: `
    <div class="mg-page">
      <h1>{{ greeting() }}</h1>
      <p class="mg-muted">{{ today }}</p>

      <mg-error [message]="error()" />
      @if (loading()) {
        <mg-loading />
      } @else {
        @if (alerts().length) {
          <div class="mg-section"><h2>Avisos</h2></div>
          <ul class="mg-list">
            @for (a of alerts(); track a.title) {
              <li>
                <a class="mg-item" [routerLink]="a.link" [queryParams]="a.query">
                  <span class="mg-item-icon is-{{ a.tone }}"><i class="bi {{ a.icon }}" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ a.title }}</span>
                    <span class="mg-item-sub">{{ a.text }}</span>
                  </span>
                  <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
                </a>
              </li>
            }
          </ul>
        }
        <div class="mg-section"><h2>Hoy</h2><a routerLink="/ordenes" class="mg-small">Ver todas</a></div>
        @if (agenda().length) {
          <ul class="mg-list">
            @for (wo of agenda(); track wo.id) {
              <li>
                <a class="mg-item" [routerLink]="['/ordenes', wo.id]">
                  <span class="mg-item-icon"><i class="bi bi-clock" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ wo.scheduledAt | fecha: 'hora' }} · {{ wo.title }}</span>
                    <span class="mg-item-sub">{{ wo.client?.name }}@if (wo.address) { · {{ wo.address }} }</span>
                    @if (team(wo); as t) { <span class="mg-item-sub"><i class="bi bi-people" aria-hidden="true"></i> {{ t }}</span> }
                  </span>
                  <mg-badge [tone]="status[wo.status]" />
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="mg-empty"><i class="bi bi-calendar-check" aria-hidden="true"></i>No tiene trabajos programados para hoy.</div>
        }

        @if (pending().length) {
          <div class="mg-section"><h2>Pendientes</h2></div>
          <ul class="mg-list">
            @for (wo of pending(); track wo.id) {
              <li>
                <a class="mg-item" [routerLink]="['/ordenes', wo.id]">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ wo.title }}</span>
                    <span class="mg-item-sub">{{ wo.code }} · {{ wo.client?.name }}</span>
                    @if (team(wo); as t) { <span class="mg-item-sub"><i class="bi bi-people" aria-hidden="true"></i> {{ t }}</span> }
                  </span>
                  <mg-badge [tone]="status[wo.status]" />
                </a>
              </li>
            }
          </ul>
        }

        @if (due().length) {
          <div class="mg-section"><h2>Mantenimientos por hacer</h2><a routerLink="/equipos" [queryParams]="{ vencen: 1 }" class="mg-small">Ver todos</a></div>
          <ul class="mg-list">
            @for (eq of due().slice(0, 5); track eq.id) {
              <li>
                <a class="mg-item" [routerLink]="['/equipos', eq.id]">
                  <span class="mg-item-icon"><i class="bi {{ eq.type?.icon | bi }}" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ eq.name }}</span>
                    <span class="mg-item-sub">{{ eq.client?.name }} · {{ isOverdue(eq) ? 'Vencido el' : 'Toca el' }} {{ eq.nextMaintenanceAt | fecha }}</span>
                  </span>
                  @if (isOverdue(eq)) {
                    <span class="mg-badge mg-badge-error"><i class="bi bi-exclamation-circle" aria-hidden="true"></i>Vencido</span>
                  } @else {
                    <span class="mg-badge mg-badge-alerta"><i class="bi bi-calendar-event" aria-hidden="true"></i>Pronto</span>
                  }
                </a>
              </li>
            }
          </ul>
        }

        @if (summary(); as s) {
          <div class="mg-section"><h2>Este mes</h2><a routerLink="/indicadores" class="mg-small">Ver indicadores</a></div>
          <div class="mg-stats">
            <div class="mg-stat"><span class="mg-stat-value">{{ s.completedCount }}</span><span class="mg-stat-label">Órdenes terminadas</span></div>
            <div class="mg-stat"><span class="mg-stat-value">{{ s.revenue | cop }}</span><span class="mg-stat-label">Cobrado</span></div>
            <div class="mg-stat"><span class="mg-stat-value">{{ s.costs | cop }}</span><span class="mg-stat-label">Costos</span></div>
            <div class="mg-stat"><span class="mg-stat-value">{{ s.profit | cop }}</span><span class="mg-stat-label">Utilidad</span></div>
          </div>
          <p class="mg-small mg-muted" style="margin-top:.5rem">La utilidad ya descuenta la comisión de Magenta ({{ s.commission | cop }}){{ s.technicianPay ? ' y el pago a sus técnicos (' + (s.technicianPay | cop) + ')' : '' }}.</p>
        }
      }
    </div>
    <a class="mg-fab" routerLink="/ordenes/nueva" aria-label="Nueva orden de trabajo"><i class="bi bi-plus-lg" aria-hidden="true"></i></a>
  `,
})
export class HomePage implements OnInit {
  private refresh = inject(RefreshService);
  private api = inject(ApiService);
  private profile = inject(ProfileStore);

  readonly team = teamLabel;
  readonly status = WORK_ORDER_STATUS;
  readonly equipmentStatus = EQUIPMENT_STATUS;
  readonly today = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', weekday: 'long', day: 'numeric', month: 'long' })
    .format(new Date())
    .replace(/^./, (c) => c.toUpperCase());

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly agenda = signal<WorkOrder[]>([]);
  readonly open = signal<WorkOrder[]>([]);
  readonly due = signal<Equipment[]>([]);
  readonly summary = signal<MonthSummary | null>(null);
  readonly statement = signal<Statement | null>(null);
  readonly alerts = computed(() => homeAlerts({
    summary: this.summary(), statement: this.statement(), overdueEquipment: this.due().filter((e) => this.isOverdue(e)).length,
  }));

  /** Abiertas que no están en la agenda de hoy (en curso, en pausa, sin fecha o atrasadas). */
  readonly pending = computed(() => {
    const today = new Set(this.agenda().map((w) => w.id));
    return this.open().filter((w) => !today.has(w.id)).slice(0, 8);
  });

  readonly greeting = computed(() => {
    const name = this.profile.technician()?.displayName?.split(' ')[0];
    const h = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Bogota', hour: 'numeric', hourCycle: 'h23' }).format(new Date()));
    const hello = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
    return name ? `${hello}, ${name}` : hello;
  });

  constructor() {
    // Las órdenes nuevas (p. ej. de Shotra) aparecen sin recargar la página.
    let first = true;
    effect(() => {
      this.refresh.tick();
      if (first) return void (first = false);
      untracked(() => this.load(true));
    });
  }

  ngOnInit() {
    this.load();
  }

  /** `silent`: refresco de fondo, sin borrar lo que se ve si falla. */
  private load(silent = false) {
    const { from, to } = todayBounds();
    // Fin del día dentro de 7 días: la misma URL todo el día, así sirve lo guardado sin señal.
    const in7 = new Date(new Date(to).getTime() + 7 * 86_400_000).toISOString();
    forkJoin({
      agenda: this.api.workOrders({ from, to, take: 50 }),
      progress: this.api.workOrders({ status: 'IN_PROGRESS', take: 20 }),
      hold: this.api.workOrders({ status: 'ON_HOLD', take: 20 }),
      scheduled: this.api.workOrders({ status: 'SCHEDULED', take: 50 }),
      due: this.api.equipmentList({ dueBefore: in7, take: 50 }),
      summary: this.api.summary(currentPeriod()),
      // Sin él, Inicio funciona igual: solo faltan los avisos de la comisión.
      statement: this.api.statement().pipe(catchError(() => of(null))),
    }).subscribe({
      next: (r) => {
        this.agenda.set(r.agenda.filter((w) => w.status !== 'CANCELLED'));
        this.open.set([...r.progress, ...r.hold, ...r.scheduled.filter((w) => !w.scheduledAt || w.scheduledAt < from)]);
        this.due.set(r.due.filter((e) => e.status !== 'RETIRED'));
        this.summary.set(r.summary);
        this.statement.set(r.statement);
        this.loading.set(false);
      },
      error: (err) => {
        if (silent) return;
        this.error.set(errorMessage(err, 'No pudimos cargar su resumen.'));
        this.loading.set(false);
      },
    });
  }

  isOverdue(eq: Equipment): boolean {
    return !!eq.nextMaintenanceAt && new Date(eq.nextMaintenanceAt).getTime() < Date.now();
  }
}
