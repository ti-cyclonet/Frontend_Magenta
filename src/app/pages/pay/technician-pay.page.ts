import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, formatMoney, isoToDateInput, newId } from '../../core/format';
import { rateLabel, settlementTone } from '../../core/labels';
import { PayOrder, PayRate, TechnicianPay } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';
import { RateFormComponent } from './rate-form.component';

/** Un técnico de la empresa: su tarifa, las órdenes por liquidar y sus liquidaciones. */
@Component({
  selector: 'mg-technician-pay',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, FechaPipe, RateFormComponent, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta/pago-tecnicos" aria-label="Volver a pago a técnicos"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>{{ data()?.displayName || 'Técnico' }}</h1>
      </div>
      <mg-error [message]="error()" />
      @if (data(); as d) {
        <div class="mg-card">
          <h2>Tarifa</h2>
          @if (editingRate()) {
            <mg-rate-form [rate]="d.rate ?? d.generalRate" [busy]="busy()" (saved)="saveRate($event)" (cancelled)="editingRate.set(false)" />
          } @else {
            <p><strong>{{ d.rate ? label(d.rate) : d.generalRate ? label(d.generalRate) : 'Sin definir' }}</strong>
              @if (!d.rate && d.generalRate) { <span class="mg-muted"> (la general)</span> }</p>
            <div class="mg-actions">
              <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" (click)="editingRate.set(true)">{{ d.rate ? 'Cambiar' : 'Poner una propia' }}</button>
              @if (d.rate) { <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="saveRate(null)">Usar la general</button> }
            </div>
          }
        </div>

        <div class="mg-section"><h2>Por liquidar</h2></div>
        @if (d.orders.length) {
          <div class="mg-field">
            <label for="until">Incluir las terminadas hasta</label>
            <input id="until" type="date" class="mg-input" [ngModel]="until()" (ngModelChange)="selectUntil($event)" />
          </div>
          <ul class="mg-list" style="margin-top:.75rem">
            @for (o of d.orders; track o.workOrderId) {
              <li class="mg-item" style="flex-wrap:wrap">
                <label class="mg-item-body" style="display:flex;gap:.75rem;align-items:center;min-height:44px;cursor:pointer">
                  <input type="checkbox" style="width:24px;height:24px;flex-shrink:0;accent-color:var(--mg-azul-ui)" [checked]="chosen().has(o.workOrderId)" [disabled]="o.amount === null" (change)="toggle(o.workOrderId)" />
                  <span>
                    <span class="mg-item-title">{{ o.title }}</span>
                    <span class="mg-item-sub">{{ o.code }} · {{ o.completedAt | fecha }} · Cobrado {{ o.chargedAmount | cop }}</span>
                    <span class="mg-item-sub">{{ o.custom ? 'Valor especial' : o.rate ? label(o.rate) : 'Sin tarifa' }}</span>
                  </span>
                </label>
                <strong class="mg-num">{{ o.amount | cop }}</strong>
                <button type="button" class="mg-icon-btn" [attr.aria-label]="'Cambiar el pago de ' + o.code" (click)="openAmount(o)"><i class="bi bi-pencil" aria-hidden="true"></i></button>
                @if (amountFor() === o.workOrderId) {
                  <form class="mg-form" style="flex-basis:100%" (ngSubmit)="saveAmount(o)" novalidate>
                    <div class="mg-field">
                      <label for="amount">Pago por esta orden (COP)</label>
                      <input id="amount" name="amount" class="mg-input mg-num" type="number" inputmode="numeric" min="0" step="1" [(ngModel)]="amount" />
                    </div>
                    <div class="mg-actions" style="margin-top:0">
                      <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="amountFor.set(null)">Cancelar</button>
                      @if (o.custom) { <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="run(api.setPayAmount(o.workOrderId, null))">Usar la tarifa</button> }
                      <button type="submit" class="mg-btn mg-btn-sm" [disabled]="busy()">Guardar</button>
                    </div>
                  </form>
                }
              </li>
            }
          </ul>

          <form class="mg-card mg-form" (ngSubmit)="settle()" novalidate>
            @if (adjusting()) {
              <div class="mg-seg" role="group" aria-label="Tipo de ajuste">
                <button type="button" [attr.aria-pressed]="sign() === 1" (click)="sign.set(1)">Sumar</button>
                <button type="button" [attr.aria-pressed]="sign() === -1" (click)="sign.set(-1)">Descontar</button>
              </div>
              <div class="mg-row">
                <div class="mg-field">
                  <label for="adj">Valor (COP)</label>
                  <input id="adj" name="adj" class="mg-input mg-num" type="number" inputmode="numeric" min="0" step="1" [ngModel]="adjustment()" (ngModelChange)="adjustment.set($event)" />
                </div>
                <div class="mg-field">
                  <label for="adjNote">Motivo</label>
                  <input id="adjNote" name="adjNote" class="mg-input" maxlength="200" [(ngModel)]="adjustmentNote" [placeholder]="sign() === 1 ? 'Ej.: reembolso de repuestos' : 'Ej.: anticipo'" />
                </div>
              </div>
              <span class="mg-hint">El técnico verá el valor y el motivo.</span>
            } @else {
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="adjusting.set(true)"><i class="bi bi-plus-slash-minus" aria-hidden="true"></i>Agregar bono, reembolso o descuento</button>
            }
            <div>
              <div class="mg-total-row"><span>{{ chosen().size === 1 ? '1 orden' : chosen().size + ' órdenes' }}</span><span>{{ ordersTotal() | cop }}</span></div>
              @if (signed()) { <div class="mg-total-row"><span>Ajuste</span><span>{{ signed() | cop }}</span></div> }
              <div class="mg-total-row is-main"><span>Total</span><span>{{ ordersTotal() + signed() | cop }}</span></div>
            </div>
            <mg-error [message]="settleError()" />
            <button type="submit" class="mg-btn" [disabled]="busy() || !chosen().size">Hacer liquidación</button>
          </form>
        } @else {
          <p class="mg-muted">No hay órdenes por liquidar. Aparecen aquí cuando {{ d.displayName }} termina una orden asignada.</p>
        }

        @if (d.settlements.length) {
          <div class="mg-section"><h2>Liquidaciones</h2></div>
          <ul class="mg-list">
            @for (s of d.settlements; track s.id) {
              <li><a class="mg-item" [routerLink]="['/liquidaciones', s.id]">
                <span class="mg-item-body"><span class="mg-item-title">N.º {{ s.number }} · {{ s.total | cop }}</span>
                  <span class="mg-item-sub">{{ s.createdAt | fecha }} · {{ s.orders === 1 ? '1 orden' : s.orders + ' órdenes' }}</span></span>
                <mg-badge [tone]="tone(s.status)" />
              </a></li>
            }
          </ul>
        }
      } @else if (loading()) { <mg-loading /> }
    </div>
  `,
})
export class TechnicianPayPage implements OnInit {
  readonly api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);
  @Input() id = '';

  readonly label = rateLabel;
  readonly tone = settlementTone;
  readonly data = signal<TechnicianPay | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly settleError = signal<string | null>(null);
  readonly editingRate = signal(false);
  readonly until = signal('');
  readonly chosen = signal(new Set<string>());
  readonly amountFor = signal<string | null>(null);
  amount: number | null = null;
  readonly adjusting = signal(false);
  readonly sign = signal<1 | -1>(1);
  readonly adjustment = signal<number | null>(null);
  adjustmentNote = '';
  /** Id de la próxima liquidación: reintentar por mala señal no crea dos. */
  private settlementId = newId();

  readonly signed = computed(() => this.sign() * Math.max(0, Math.round(Number(this.adjustment()) || 0)));
  readonly ordersTotal = computed(() =>
    (this.data()?.orders ?? []).filter((o) => this.chosen().has(o.workOrderId)).reduce((sum, o) => sum + (o.amount ?? 0), 0));

  async ngOnInit() {
    await this.run(this.api.technicianPay(this.id));
    this.selectUntil('');
    this.loading.set(false);
  }

  async run(req: Observable<TechnicianPay>): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const before = this.data();
      const d = await firstValueFrom(req);
      this.data.set(d);
      this.amountFor.set(null);
      // Conserva lo elegido; lo que acaba de recibir tarifa entra solo.
      const had = new Map((before?.orders ?? []).map((o) => [o.workOrderId, o.amount]));
      this.chosen.set(new Set(d.orders
        .filter((o) => o.amount !== null && (this.chosen().has(o.workOrderId) || had.get(o.workOrderId) == null) && this.inRange(o))
        .map((o) => o.workOrderId)));
      return true;
    } catch (err) {
      this.error.set(errorMessage(err));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private inRange(o: PayOrder) {
    return !this.until() || isoToDateInput(o.completedAt) <= this.until();
  }

  selectUntil(date: string) {
    this.until.set(date || '');
    this.chosen.set(new Set((this.data()?.orders ?? []).filter((o) => o.amount !== null && this.inRange(o)).map((o) => o.workOrderId)));
  }

  toggle(id: string) {
    const next = new Set(this.chosen());
    if (!next.delete(id)) next.add(id);
    this.chosen.set(next);
  }

  async saveRate(rate: PayRate | null) {
    if (await this.run(this.api.setTechnicianPayRate(this.id, rate))) {
      this.editingRate.set(false);
      this.notice.done('Guardamos la tarifa.');
    }
  }

  openAmount(o: PayOrder) {
    this.amount = o.amount;
    this.amountFor.set(this.amountFor() === o.workOrderId ? null : o.workOrderId);
  }

  async saveAmount(o: PayOrder) {
    if (this.amount === null || !(Number(this.amount) >= 0) || Number(this.amount) > 1_000_000_000) {
      this.error.set('Escriba cuánto le paga por esta orden. Puede ser cero.');
      return;
    }
    if (await this.run(this.api.setPayAmount(o.workOrderId, Math.round(Number(this.amount))))) this.notice.done('Guardamos el pago de la orden.');
  }

  async settle() {
    const adjustment = this.signed();
    const total = this.ordersTotal() + adjustment;
    this.settleError.set(null);
    if (adjustment && !this.adjustmentNote.trim()) return this.settleError.set('Escriba el motivo del ajuste.');
    if (total < 0) return this.settleError.set('El descuento no puede ser mayor que el pago.');
    if (!(await this.notice.confirm({ title: `¿Desea hacer la liquidación por ${formatMoney(total)}?`, text: `${this.data()?.displayName} la verá en Magenta.`, ok: 'Sí, liquidar' }))) return;
    this.busy.set(true);
    try {
      const s = await firstValueFrom(this.api.settle({
        id: this.settlementId, technicianId: this.id, workOrderIds: [...this.chosen()],
        adjustment: adjustment || undefined, adjustmentNote: adjustment ? this.adjustmentNote.trim() : undefined, expectedTotal: total,
      }));
      await this.router.navigate(['/liquidaciones', s.id]);
      this.notice.done('Liquidación hecha.');
    } catch (err) {
      this.settleError.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
