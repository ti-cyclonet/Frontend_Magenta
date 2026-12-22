import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PayRate } from '../../core/models';

type Mode = 'CHARGED' | 'NET_COSTS' | 'FIXED';

/** Tarifa del técnico: porcentaje (de lo cobrado o menos los costos) o valor fijo por orden. */
@Component({
  selector: 'mg-rate-form',
  standalone: true,
  imports: [FormsModule],
  template: `
    <form class="mg-form" (ngSubmit)="submit()" novalidate>
      <div class="mg-field">
        <label for="rate-mode">¿Cómo le paga por cada orden?</label>
        <select id="rate-mode" name="mode" class="mg-select" [ngModel]="mode()" (ngModelChange)="setMode($event)">
          <option value="CHARGED">Un porcentaje de lo cobrado</option>
          <option value="NET_COSTS">Un porcentaje de lo cobrado menos los costos</option>
          <option value="FIXED">Un valor fijo por orden</option>
        </select>
        @if (mode() === 'NET_COSTS') {
          <span class="mg-hint">Descuenta repuestos y demás costos antes de aplicar el porcentaje. Con su pago, el técnico podría deducir cuánto suman esos costos.</span>
        }
      </div>
      <div class="mg-field">
        <label for="rate-value">{{ mode() === 'FIXED' ? 'Valor por orden (COP)' : 'Porcentaje' }}</label>
        <input id="rate-value" name="value" class="mg-input mg-num" type="number" inputmode="decimal" min="0" [attr.max]="mode() === 'FIXED' ? null : 100" step="any"
               [(ngModel)]="value" [placeholder]="mode() === 'FIXED' ? 'Ej.: 35000' : 'Ej.: 40'" />
      </div>
      @if (error()) { <p class="mg-small" role="alert" style="color:var(--mg-error);margin:0">{{ error() }}</p> }
      <div class="mg-actions" style="margin-top:0">
        <button type="button" class="mg-btn mg-btn-ghost" (click)="cancelled.emit()">Cancelar</button>
        <button type="submit" class="mg-btn" [disabled]="busy">Guardar tarifa</button>
      </div>
    </form>
  `,
})
export class RateFormComponent {
  @Input() busy = false;
  @Input() set rate(r: PayRate | null) {
    this.mode.set(!r ? 'CHARGED' : r.type === 'FIXED' ? 'FIXED' : r.base);
    this.value = r?.value ?? null;
  }
  @Output() saved = new EventEmitter<PayRate>();
  @Output() cancelled = new EventEmitter<void>();
  readonly mode = signal<Mode>('CHARGED');
  readonly error = signal<string | null>(null);
  value: number | null = null;

  setMode(m: Mode) {
    // Un porcentaje no sirve como valor en pesos, ni al revés.
    if ((m === 'FIXED') !== (this.mode() === 'FIXED')) this.value = null;
    this.mode.set(m);
  }

  submit() {
    const fixed = this.mode() === 'FIXED';
    const v = Math.round(Number(this.value) * 100) / 100;
    if (!this.value || !(v > 0) || (!fixed && v > 100) || v > 1_000_000_000) {
      this.error.set(fixed ? 'Escriba cuánto le paga por orden.' : 'Escriba un porcentaje entre 1 y 100.');
      return;
    }
    this.error.set(null);
    this.saved.emit({ type: fixed ? 'FIXED' : 'PERCENT', base: this.mode() === 'NET_COSTS' ? 'NET_COSTS' : 'CHARGED', value: v });
  }
}
