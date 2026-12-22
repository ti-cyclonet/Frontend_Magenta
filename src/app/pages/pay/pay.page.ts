import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe } from '../../core/format';
import { rateLabel } from '../../core/labels';
import { PayOverview, PayRate } from '../../core/models';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';
import { RateFormComponent } from './rate-form.component';

/** La empresa: tarifa general y cuánto le debe a cada técnico. */
@Component({
  selector: 'mg-pay',
  standalone: true,
  imports: [RouterLink, CopPipe, RateFormComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Pago a técnicos</h1>
      </div>
      <mg-error [message]="error()" />
      @if (data(); as d) {
        <div class="mg-card">
          <h2>Tarifa general</h2>
          @if (editing()) {
            <mg-rate-form [rate]="d.rate" [busy]="busy()" (saved)="save($event)" (cancelled)="editing.set(false)" />
          } @else {
            <p><strong>{{ d.rate ? label(d.rate) : 'Sin definir' }}</strong></p>
            <p class="mg-small mg-muted">Se aplica al terminar cada orden asignada. Si la cambia, las órdenes ya terminadas conservan la que tenían.</p>
            <button type="button" class="mg-btn mg-btn-sec mg-btn-block" (click)="editing.set(true)">{{ d.rate ? 'Cambiar tarifa' : 'Definir tarifa' }}</button>
          }
        </div>

        <div class="mg-section"><h2>Técnicos</h2></div>
        @if (d.technicians.length) {
          <ul class="mg-list">
            @for (t of d.technicians; track t.id) {
              <li>
                <a class="mg-item" [routerLink]="['/cuenta/pago-tecnicos', t.id]">
                  <span class="mg-item-icon"><i class="bi bi-person" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ t.displayName }}@if (!t.active) { <span class="mg-muted"> (retirado)</span> }</span>
                    <span class="mg-item-sub">{{ t.rate ? label(t.rate) : 'Tarifa general' }}</span>
                    <span class="mg-item-sub">Por liquidar: <strong>{{ t.pendingAmount | cop }}</strong> · {{ t.pendingOrders === 1 ? '1 orden' : t.pendingOrders + ' órdenes' }}</span>
                    @if (t.withoutRate) { <span class="mg-item-sub"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i> {{ t.withoutRate === 1 ? '1 orden sin tarifa' : t.withoutRate + ' órdenes sin tarifa' }}</span> }
                    @if (t.unpaidSettlements) { <span class="mg-item-sub">Liquidado sin pagar: <strong>{{ t.unpaidAmount | cop }}</strong></span> }
                  </span>
                  <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
                </a>
              </li>
            }
          </ul>
        } @else {
          <div class="mg-empty"><i class="bi bi-people" aria-hidden="true"></i>Todavía no hay técnicos en su equipo.
            <a class="mg-btn mg-btn-sec" routerLink="/cuenta/equipo">Invitar a un técnico</a></div>
        }
        <p class="mg-small mg-muted">Magenta calcula cuánto le debe a cada técnico; el pago lo hace usted por fuera. No reemplaza la nómina ni los documentos tributarios.</p>
      } @else if (loading()) { <mg-loading /> }
    </div>
  `,
})
export class PayPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  readonly label = rateLabel;
  readonly data = signal<PayOverview | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly editing = signal(false);
  readonly error = signal<string | null>(null);

  async ngOnInit() {
    try {
      this.data.set(await firstValueFrom(this.api.payOverview()));
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar los pagos.'));
    } finally {
      this.loading.set(false);
    }
  }

  async save(rate: PayRate) {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.data.set(await firstValueFrom(this.api.setPayRate(rate)));
      this.editing.set(false);
      this.notice.done('Guardamos la tarifa general.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
