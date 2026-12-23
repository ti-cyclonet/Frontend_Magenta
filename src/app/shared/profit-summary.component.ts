import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { CopPipe } from '../core/format';

/**
 * Lo que le queda al técnico y de dónde sale: cobró − gastos − comisión (−
 * pago a sus técnicos). Dice «pérdida» con palabras, ícono y color.
 */
@Component({
  selector: 'mg-profit-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CopPipe],
  template: `
    <div class="mg-card">
      @if (!count) {
        <p style="margin:0">Todavía no ha terminado órdenes {{ when }}. Aquí verá cuánto le queda después de sus gastos.</p>
      } @else {
        <div class="top">
          <span class="mg-stat-label">{{ profit < 0 ? 'Va perdiendo ' + when : 'Le quedan a ' + who + ' ' + when }}</span>
          <span class="big" [class.is-loss]="profit < 0">{{ (profit < 0 ? -profit : profit) | cop }}</span>
          @if (profit < 0) {
            <span class="mg-badge mg-badge-error"><i class="bi bi-graph-down-arrow" aria-hidden="true"></i>Pérdida</span>
          } @else if (profit > 0) {
            <span class="mg-badge mg-badge-ok"><i class="bi bi-graph-up-arrow" aria-hidden="true"></i>Ganancia</span>
          }
        </div>
        <p class="mg-small mg-muted" style="margin:.25rem 0 .75rem">
          @if (profit < 0) { Lo que cobró en {{ orders }} no alcanzó para {{ costs > revenue ? 'los gastos' : 'los gastos y la comisión' }}. Revise sus precios. }
          @else if (profit > 0) { De cada {{ 10000 | cop }} que cobró le quedan {{ share | cop }}, en {{ orders }}. }
          @else { Cobró lo mismo que gastó en {{ orders }}. }
        </p>
        <div class="mg-total-row"><span>Cobró a sus clientes</span><span>{{ revenue | cop }}</span></div>
        <div class="mg-total-row"><span>Gastos de los trabajos</span><span>− {{ costs | cop }}</span></div>
        @if (technicianPay) { <div class="mg-total-row"><span>Pago a sus técnicos</span><span>− {{ technicianPay | cop }}</span></div> }
        <div class="mg-total-row"><span>Comisión de Magenta</span><span>− {{ commission | cop }}</span></div>
        <div class="mg-total-row is-main"><span>{{ profit < 0 ? 'Pérdida' : 'Ganancia' }}</span><span>{{ profit | cop }}</span></div>
      }
    </div>
  `,
  styles: [`
    .top { display: flex; align-items: center; flex-wrap: wrap; gap: .25rem .75rem; }
    .top .mg-stat-label { flex-basis: 100%; }
    .big { font: 700 2rem/1.15 var(--mg-font-ui); font-variant-numeric: tabular-nums; }
    .is-loss { color: var(--mg-error); }
  `],
})
export class ProfitSummaryComponent {
  @Input({ required: true }) count = 0;
  @Input({ required: true }) revenue = 0;
  @Input({ required: true }) costs = 0;
  @Input({ required: true }) commission = 0;
  @Input() technicianPay = 0;
  @Input({ required: true }) profit = 0;
  @Input() when = 'este mes';
  @Input() who = 'usted';

  get orders() {
    return this.count === 1 ? 'una orden terminada' : `${this.count} órdenes terminadas`;
  }
  get share() {
    return this.revenue > 0 ? Math.round((this.profit / this.revenue) * 10_000) : 0;
  }
}
