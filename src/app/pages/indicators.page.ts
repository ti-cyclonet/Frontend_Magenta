import { Component, Input, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/errors';
import { CopPipe, FechaPipe, formatMoney } from '../core/format';
import { Indicators } from '../core/models';
import { RefreshService } from '../core/refresh.service';
import { TechnicianFilterComponent } from '../shared/technician-filter.component';
import { ErrorComponent, LoadingComponent } from '../shared/ui';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const RANGES = [3, 6, 12];

/**
 * Indicadores del técnico: cómo le va (utilidad por mes), qué tan puntual es,
 * qué tan rápido responde, qué clientes le dejan más y qué equipos fallan
 * seguido. Una sola serie por gráfico (sin leyenda); la tabla repite los datos.
 */
@Component({
  selector: 'mg-indicators',
  standalone: true,
  imports: [RouterLink, CopPipe, FechaPipe, ErrorComponent, LoadingComponent, TechnicianFilterComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Indicadores</h1></div>

      <mg-technician-filter [value]="who()" [unassigned]="false" [otherName]="names()[who()]" (changed)="setWho($event)" />

      <div class="mg-seg" role="group" aria-label="Periodo: últimos meses">
        @for (r of ranges; track r) {
          <button type="button" [attr.aria-pressed]="months() === r" (click)="months.set(r)">{{ r }} meses</button>
        }
      </div>

      <mg-error [message]="error()" />
      @if (data(); as d) {
        <div class="mg-stats" style="margin-top:1rem">
          <div class="mg-stat"><span class="mg-stat-value">{{ d.totals.profit | cop }}</span><span class="mg-stat-label">Utilidad</span></div>
          <div class="mg-stat"><span class="mg-stat-value">{{ d.totals.completed }}</span><span class="mg-stat-label">Órdenes terminadas</span></div>
          <div class="mg-stat">
            <span class="mg-stat-value">{{ d.onTime.rate === null ? '—' : d.onTime.rate + ' %' }}</span>
            <span class="mg-stat-label">A tiempo @if (d.onTime.scheduled) { ({{ d.onTime.onTime }} de {{ d.onTime.scheduled }}) }</span>
          </div>
          <div class="mg-stat">
            <span class="mg-stat-value">{{ responseLabel(d) }}</span>
            <span class="mg-stat-label">Respuesta en reparaciones</span>
          </div>
          <div class="mg-stat">
            <span class="mg-stat-value">@if (d.rating.average !== null) { <i class="bi bi-star-fill mg-star" aria-hidden="true"></i> }{{ d.rating.average ?? '—' }}</span>
            <span class="mg-stat-label">Calificación @if (d.rating.count) { ({{ d.rating.count }}) }</span>
          </div>
          <a class="mg-stat mg-stat-link" routerLink="/ordenes" [queryParams]="{ estado: 'SCHEDULED', tecnico: who() || null }">
            <span class="mg-stat-value">{{ d.open }}</span>
            <span class="mg-stat-label">Abiertas @if (d.overdue) { · <strong class="mg-error-text">{{ d.overdue }} atrasadas</strong> }</span>
          </a>
        </div>
        <p class="mg-small mg-muted" style="margin:.5rem 0 0">A tiempo: terminadas el día programado o antes. Respuesta: la mitad de sus reparaciones las inicia en este tiempo o menos desde que las crea.</p>

        @if (d.team && d.team.length > 1) {
          <div class="mg-section"><h2>Por técnico</h2></div>
          <ul class="mg-list">
            @for (t of d.team; track t.id) {
              <li>
                <a class="mg-item" routerLink="/indicadores" [queryParams]="{ tecnico: t.id }">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ t.self ? 'Usted' : t.name }}@if (!t.active) { <span class="mg-muted"> · retirado</span> }</span>
                    <span class="mg-item-sub">{{ t.completed }} {{ t.completed === 1 ? 'terminada' : 'terminadas' }} · cobrado {{ t.revenue | cop }}@if (t.pay) { · su pago {{ t.pay | cop }} }</span>
                    @if (t.onTimeRate !== null || t.rating !== null) {
                      <span class="mg-item-sub">@if (t.onTimeRate !== null) { A tiempo {{ t.onTimeRate }} % }@if (t.onTimeRate !== null && t.rating !== null) { · }@if (t.rating !== null) { Calificación {{ t.rating }} }</span>
                    }
                  </span>
                  <span class="mg-num"><strong>{{ t.profit | cop }}</strong><br /><span class="mg-small mg-muted">utilidad</span></span>
                </a>
              </li>
            }
          </ul>
        }

        <div class="mg-section"><h2>Utilidad por mes</h2></div>
        <div class="mg-card">
          <div class="mg-bars" role="img" [attr.aria-label]="chartLabel(d)">
            @for (m of d.months; track m.period) {
              <div class="mg-bar-col" tabindex="0" [attr.aria-label]="monthLabel(m.period) + ': ' + money(m.profit)" (mouseenter)="hover.set(m.period)" (mouseleave)="hover.set(null)" (focus)="hover.set(m.period)" (blur)="hover.set(null)">
                <span class="mg-bar-value" [class.is-shown]="hover() === m.period || ($last && !hover())">{{ m.profit | cop }}</span>
                <span class="mg-bar-track">
                  <span class="mg-bar" [class.is-loss]="m.profit < 0" [style.height.%]="barHeight(m.profit)"></span>
                </span>
                <span class="mg-bar-label">{{ monthLabel(m.period) }}</span>
              </div>
            }
          </div>
          <details class="mg-table-toggle">
            <summary>Ver la tabla</summary>
            <div class="mg-table-wrap">
              <table class="mg-table">
                <thead><tr><th scope="col">Mes</th><th scope="col">Órdenes</th><th scope="col">Cobrado</th><th scope="col">Costos</th><th scope="col">Comisión</th>@if (hasPay()) { <th scope="col">Técnicos</th> }<th scope="col">Utilidad</th></tr></thead>
                <tbody>
                  @for (m of d.months; track m.period) {
                    <tr><th scope="row">{{ monthLabel(m.period) }}</th><td>{{ m.completed }}</td><td>{{ m.revenue | cop }}</td><td>{{ m.costs | cop }}</td><td>{{ m.commission | cop }}</td>@if (hasPay()) { <td>{{ m.technicianPay | cop }}</td> }<td><strong>{{ m.profit | cop }}</strong></td></tr>
                  }
                </tbody>
              </table>
            </div>
          </details>
        </div>

        <div class="mg-section"><h2>Clientes que más le dejan</h2></div>
        @if (d.topClients.length) {
          <ul class="mg-list">
            @for (c of d.topClients; track c.clientId) {
              <li>
                <a class="mg-item" [routerLink]="['/clientes', c.clientId]">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ c.name }}</span>
                    <span class="mg-item-sub">{{ c.orders }} {{ c.orders === 1 ? 'orden' : 'órdenes' }} · cobrado {{ c.revenue | cop }}</span>
                    <span class="mg-share" aria-hidden="true"><span [style.width.%]="share(c.profit, d)"></span></span>
                  </span>
                  <span class="mg-num"><strong>{{ c.profit | cop }}</strong></span>
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="mg-small mg-muted">Todavía no hay órdenes terminadas en este periodo.</p>
        }

        <div class="mg-section"><h2>Fallas repetidas</h2></div>
        <p class="mg-small mg-muted" style="margin-top:0">Equipos con dos o más reparaciones en los últimos 90 días.</p>
        @if (d.repeatFailures.length) {
          <ul class="mg-list">
            @for (r of d.repeatFailures; track r.equipmentId) {
              <li>
                <a class="mg-item" [routerLink]="['/equipos', r.equipmentId]">
                  <span class="mg-item-icon"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ r.name }}</span>
                    <span class="mg-item-sub"><strong>{{ r.count }} reparaciones</strong> · {{ r.clientName }} · última el {{ r.lastAt | fecha }}</span>
                  </span>
                  <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="mg-alert mg-alert-ok" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i><span>Ningún equipo ha fallado dos veces en los últimos 90 días.</span></div>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class IndicatorsPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private refresh = inject(RefreshService);

  readonly ranges = RANGES;
  readonly months = signal(6);
  /** Empresa: id de la persona elegida; vacío = todos. */
  readonly who = signal('');
  @Input() set tecnico(v: string | undefined) {
    if ((v ?? '') === this.who()) return;
    // No dejar a la vista los datos de otra persona mientras cargan.
    this.data.set(null);
    this.loading.set(true);
    this.who.set(v ?? '');
  }
  /** Nombres vistos en la comparación, para quien ya no está en el equipo. */
  readonly names = signal<Record<string, string>>({});
  readonly data = signal<Indicators | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly hover = signal<string | null>(null);

  /** Columna de pago a técnicos: solo si hubo alguno. */
  readonly hasPay = computed(() => !!this.data()?.months.some((m) => m.technicianPay));

  /** Escala de las barras: la utilidad más alta (o la pérdida más grande) del periodo. */
  private readonly maxAbs = computed(() => Math.max(1, ...(this.data()?.months ?? []).map((m) => Math.abs(m.profit))));

  constructor() {
    let first = true;
    effect(() => {
      const months = this.months();
      this.who();
      this.refresh.tick();
      if (first) return void (first = false);
      untracked(() => this.load(months, true));
    });
  }

  ngOnInit() {
    this.load(this.months());
  }

  private load(months: number, silent = false) {
    if (!silent) this.loading.set(true);
    const who = this.who();
    this.api.indicators(months, who || undefined).subscribe({
      next: (d) => {
        // Cambió el filtro mientras llegaba: vale la última consulta.
        if (who !== this.who() || months !== this.months()) return;
        if (d.team) this.names.set(Object.fromEntries(d.team.map((t) => [t.id, t.name])));
        this.data.set(d);
        this.error.set(null);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (!silent || !this.data()) {
          this.error.set(errorMessage(err, 'No pudimos cargar los indicadores.'));
        }
      },
    });
  }

  setWho(v: string) {
    void this.router.navigate([], { queryParams: { tecnico: v || null } });
  }

  barHeight(profit: number) {
    return profit <= 0 ? 0 : Math.max(2, (profit / this.maxAbs()) * 100);
  }

  share(profit: number, d: Indicators) {
    const top = Math.max(1, ...d.topClients.map((c) => c.profit));
    return Math.max(0, (profit / top) * 100);
  }

  monthLabel(period: string) {
    const [y, m] = period.split('-').map(Number);
    const cur = new Date().getFullYear();
    return `${MONTHS[m - 1]}${y !== cur ? ' ' + String(y).slice(2) : ''}`;
  }

  money(v: number) {
    return formatMoney(v);
  }

  chartLabel(d: Indicators) {
    return 'Utilidad por mes: ' + d.months.map((m) => `${this.monthLabel(m.period)} ${formatMoney(m.profit)}`).join(', ');
  }

  responseLabel(d: Indicators) {
    const h = d.responseHours.median;
    if (h === null) return '—';
    if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
    if (h < 48) return `${Math.round(h)} h`;
    return `${Math.round(h / 24)} días`;
  }
}
