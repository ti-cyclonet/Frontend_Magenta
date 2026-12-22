import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, formatMoney, whatsappLink } from '../../core/format';
import { settlementTone } from '../../core/labels';
import { SettlementDetail } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

/** Liquidación: la empresa la marca pagada o la anula; el técnico la consulta. */
@Component({
  selector: 'mg-settlement',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back mg-no-print" [routerLink]="back()" aria-label="Volver"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Liquidación{{ data() ? ' N.º ' + data()!.number : '' }}</h1>
      </div>
      <mg-error [message]="error()" />
      @if (data(); as s) {
        <div class="mg-card">
          <mg-badge [tone]="tone(s.status)" />
          <dl class="mg-dl" style="margin-top:.75rem">
            <dt>Empresa</dt><dd>{{ s.companyName }}</dd>
            <dt>Técnico</dt><dd>{{ s.technician.displayName }}</dd>
            <dt>Fecha</dt><dd>{{ s.createdAt | fecha }}</dd>
            @if (s.status === 'PAID') { <dt>Pagada</dt><dd>{{ s.paidAt | fecha }}@if (s.paymentReference) { · {{ s.paymentReference }} }</dd> }
          </dl>
        </div>
        <ul class="mg-list">
          @for (o of s.items; track o.workOrderId) {
            <li class="mg-item">
              <span class="mg-item-body"><span class="mg-item-title">{{ o.title }}</span>
                <span class="mg-item-sub">{{ o.code }} · {{ o.completedAt | fecha }}</span></span>
              <strong class="mg-num">{{ o.amount | cop }}</strong>
            </li>
          }
        </ul>
        <div class="mg-card">
          <div class="mg-total-row"><span>{{ s.orders === 1 ? '1 orden' : s.orders + ' órdenes' }}</span><span>{{ s.ordersTotal | cop }}</span></div>
          @if (s.adjustment) { <div class="mg-total-row"><span>{{ s.adjustmentNote }}</span><span>{{ s.adjustment | cop }}</span></div> }
          <div class="mg-total-row is-main"><span>Total</span><span>{{ s.total | cop }}</span></div>
        </div>

        <div class="mg-no-print">
          @if (s.role === 'COMPANY') {
            @if (s.status === 'PENDING') {
              <form class="mg-card mg-form" (ngSubmit)="paid(true)" novalidate>
                <div class="mg-field">
                  <label for="ref">¿Cómo le pagó? <span class="mg-muted">(opcional)</span></label>
                  <input id="ref" name="ref" class="mg-input" maxlength="120" [(ngModel)]="reference" placeholder="Ej.: Nequi, efectivo" />
                </div>
                <button type="submit" class="mg-btn" [disabled]="busy()"><i class="bi bi-check-lg" aria-hidden="true"></i>Marcar como pagada</button>
              </form>
            }
            @if (whatsapp(); as w) { <a class="mg-btn mg-btn-sec mg-btn-block" [href]="w" target="_blank" rel="noopener"><i class="bi bi-whatsapp" aria-hidden="true"></i>Avisarle por WhatsApp</a> }
          }
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" (click)="print()"><i class="bi bi-printer" aria-hidden="true"></i>Guardar en PDF</button>
          @if (s.role === 'COMPANY') {
            @if (s.status === 'PAID') { <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" [disabled]="busy()" (click)="paid(false)">Marcar como no pagada</button> }
            @else { <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" [disabled]="busy()" (click)="void()">Anular la liquidación</button> }
          }
        </div>
        <p class="mg-small mg-muted">Es un control interno: no reemplaza la nómina ni los documentos tributarios.</p>
      } @else if (loading()) { <mg-loading /> }
    </div>
  `,
})
export class SettlementPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);
  @Input() id = '';
  readonly tone = settlementTone;
  readonly data = signal<SettlementDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  reference = '';

  readonly back = computed(() => {
    const s = this.data();
    return s?.role === 'COMPANY' ? ['/cuenta/pago-tecnicos', s.technicianId] : s ? ['/cuenta/mis-pagos'] : ['/cuenta'];
  });
  readonly whatsapp = computed(() => {
    const s = this.data();
    const phone = whatsappLink(s?.technician.phone);
    if (!s || !phone) return null;
    const text = `Hola, ${s.technician.displayName}. ${s.status === 'PAID' ? 'Le pagué' : 'Esta es'} la liquidación N.º ${s.number} de ${s.companyName}: ${s.orders === 1 ? '1 orden' : s.orders + ' órdenes'}, total ${formatMoney(s.total)}. Véala en Magenta: ${location.origin}/liquidaciones/${s.id}`;
    return `${phone}?text=${encodeURIComponent(text)}`;
  });

  async ngOnInit() {
    try {
      this.data.set(await firstValueFrom(this.api.settlement(this.id)));
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar la liquidación.'));
    } finally {
      this.loading.set(false);
    }
  }

  async paid(paid: boolean) {
    if (!paid && !(await this.notice.confirm({ title: '¿Desea marcarla como no pagada?', text: 'El técnico la verá pendiente.', ok: 'Sí, no está pagada' }))) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.data.set(await firstValueFrom(this.api.settlementPaid(this.id, paid, this.reference.trim() || undefined)));
      this.notice.done(paid ? 'Liquidación marcada como pagada.' : 'Liquidación marcada como no pagada.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async void() {
    if (!(await this.notice.confirm({ title: '¿Desea anular esta liquidación?', text: 'Sus órdenes vuelven a quedar por liquidar.', ok: 'Sí, anular', danger: true }))) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.voidSettlement(this.id));
      await this.router.navigate(this.back(), { replaceUrl: true });
      this.notice.done('Liquidación anulada.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  print() {
    window.print();
  }
}
