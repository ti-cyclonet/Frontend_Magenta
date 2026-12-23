import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe } from '../../core/format';
import { CHARGE_STATUS, Tone } from '../../core/labels';
import { ChargeStatus, Statement } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

/**
 * Estado de cuenta de la comisión de Magenta: lo acumulado se factura en el
 * corte (≈5 días antes del día 1) si llega al mínimo, por cualquier monto; se paga en
 * FactoNet.
 */
@Component({
  selector: 'mg-statement',
  standalone: true,
  imports: [RouterLink, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Estado de cuenta</h1>
      </div>
      <mg-error [message]="error()" />

      @if (st(); as s) {
        <div class="mg-stats">
          <div class="mg-stat"><span class="mg-stat-value">{{ s.accruedTotal | cop }}</span><span class="mg-stat-label">Por facturar</span></div>
          <div class="mg-stat"><span class="mg-stat-value">{{ s.invoicedTotal | cop }}</span><span class="mg-stat-label">Facturado, por pagar</span></div>
          <div class="mg-stat"><span class="mg-stat-value">{{ s.paidTotal | cop }}</span><span class="mg-stat-label">Pagado</span></div>
          <div class="mg-stat"><span class="mg-stat-value">{{ s.nextCutoff | fecha }}</span><span class="mg-stat-label">Próximo corte</span></div>
        </div>

        <div class="mg-card" style="margin-top:.75rem">
          @if (s.accruedTotal >= s.billingThreshold) {
            <p>Ya llegó al mínimo de {{ s.billingThreshold | cop }}: en el corte del {{ s.nextCutoff | fecha }} le facturaremos todo lo acumulado,
              <strong>{{ s.accruedTotal | cop }}</strong>. La factura se paga en FactoNet.</p>
          } @else {
            <p>Lleva <strong>{{ s.accruedTotal | cop }}</strong>. En el corte del {{ s.nextCutoff | fecha }} se factura todo lo acumulado
              si llega a {{ s.billingThreshold | cop }} o más, sin importar cuánto lo supere. Si no llega, sigue acumulando para el mes siguiente.</p>
          }
          @if (s.onlinePendingTotal) {
            <p>Además, {{ s.onlinePendingTotal | cop }} se descontarán de cobros en línea que sus clientes todavía no pagan. No van en la factura.</p>
          }
          @if (s.invoicedTotal > 0) {
            <div class="mg-alert mg-alert-warn" style="margin:0"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
              <span>Tiene {{ s.invoicedTotal | cop }} facturados por pagar. Si no se pagan a tiempo, su acceso a Magenta se suspende.</span></div>
          }
          <a class="mg-btn mg-btn-block" style="margin-top:1rem" [href]="factonetUrl" target="_blank" rel="noopener">
            <i class="bi bi-credit-card" aria-hidden="true"></i>Ir a FactoNet</a>
        </div>

        @if (s.monthlyCap; as cap) {
          <div class="mg-section"><h2>Tope de este mes</h2></div>
          <div class="mg-card">
            <p style="margin-top:0">{{ company() ? 'Cada técnico suma por separado' : 'Su comisión suma' }} hasta <strong>{{ cap | cop }}</strong> al mes. Después, las órdenes que termine en el mes no pagan comisión.</p>
            @for (u of s.capUsage; track u.technicianId) {
              <div style="margin-top:.75rem">
                <div class="mg-total-row" style="padding:0"><span>{{ u.self ? 'Usted' : u.name }}</span><strong>{{ u.commission | cop }}</strong></div>
                <div class="mg-meter" [class.is-full]="u.commission >= cap" aria-hidden="true"><span [style.width.%]="pct(u.commission, cap)"></span></div>
                <span class="mg-small mg-muted">
                  @if (u.commission >= cap) { <i class="bi bi-check-circle" aria-hidden="true"></i> Llegó al tope. }
                  @else { Faltan {{ cap - u.commission | cop }} para el tope. }
                  @if (u.saved) { Ahorro del mes: {{ u.saved | cop }}. }
                </span>
              </div>
            }
          </div>
        }

        <div class="mg-section"><h2>Movimientos</h2></div>
        @if (s.charges.length) {
          <ul class="mg-list">
            @for (c of s.charges; track c.id) {
              <li class="mg-item">
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ c.workOrderTitle }}</span>
                  <span class="mg-item-sub">{{ c.workOrderCode }} · {{ c.ratePercent }} % de {{ c.grossAmount | cop }}</span>
                  @if (c.uncappedAmount) { <span class="mg-item-sub">Sin el tope del mes: {{ c.uncappedAmount | cop }}</span> }
                  <mg-badge [tone]="c.uncappedAmount && !c.commissionAmount ? free : c.online ? online[c.status] : status[c.status]" />
                </span>
                <strong class="mg-num">{{ c.commissionAmount | cop }}</strong>
              </li>
            }
          </ul>
          <p class="mg-small mg-muted">Se muestran los últimos 50 movimientos.</p>
        } @else {
          <div class="mg-empty"><i class="bi bi-receipt" aria-hidden="true"></i>Todavía no tiene comisiones. Se generan al terminar órdenes con valor cobrado.</div>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class StatementPage implements OnInit {
  private api = inject(ApiService);
  readonly status = CHARGE_STATUS;
  /** El tope del mes la dejó en cero. */
  readonly free: Tone = { label: 'Sin comisión por el tope', icon: 'bi-check-circle', tone: 'ok' };
  /** Comisión que se cobra con el pago en línea, no con la factura. */
  readonly online: Record<ChargeStatus, Tone> = {
    ...CHARGE_STATUS,
    ACCRUED: { label: 'Se descuenta al pagar en línea', icon: 'bi-qr-code', tone: 'azul' },
    PAID: { label: 'Descontada del pago en línea', icon: 'bi-check-circle', tone: 'ok' },
    WAIVED: { label: 'Anulada: se devolvió el pago', icon: 'bi-arrow-counterclockwise', tone: 'gris' },
  };
  readonly company = computed(() => (this.st()?.capUsage?.length ?? 0) > 1);
  readonly factonetUrl = environment.factonetUrl;
  readonly st = signal<Statement | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly hasCharges = computed(() => (this.st()?.charges.length ?? 0) > 0);

  pct(value: number, cap: number) {
    return Math.min(100, (value / cap) * 100);
  }

  ngOnInit() {
    this.api.statement().subscribe({
      next: (s) => {
        this.st.set(s);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar su estado de cuenta.'));
        this.loading.set(false);
      },
    });
  }
}
