import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe } from '../../core/format';
import { rateLabel, settlementTone } from '../../core/labels';
import { MyPay } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

/** Lo que las empresas le pagan al técnico. */
@Component({
  selector: 'mg-my-pay',
  standalone: true,
  imports: [RouterLink, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta/equipo" aria-label="Volver a equipo de trabajo"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Mis pagos</h1>
      </div>
      <mg-error [message]="error()" />
      @if (companies(); as list) {
        @for (c of list; track $index) {
          <div class="mg-card">
            <h2>{{ c.name }}</h2>
            <p class="mg-muted">{{ c.rate ? 'Le paga ' + label(c.rate) + '.' : 'La empresa no ha definido su tarifa en Magenta.' }}</p>
            <div class="mg-total-row is-main"><span>Por liquidar</span><span>{{ total(c) | cop }}</span></div>
          </div>
          @if (c.orders.length) {
            <ul class="mg-list">
              @for (o of c.orders; track o.workOrderId) {
                <li class="mg-item"><span class="mg-item-body"><span class="mg-item-title">{{ o.title }}</span>
                  <span class="mg-item-sub">{{ o.code }} · {{ o.completedAt | fecha }}</span></span>
                  <strong class="mg-num">{{ o.amount === null ? 'Sin tarifa' : (o.amount | cop) }}</strong></li>
              }
            </ul>
          }
          @if (c.settlements.length) {
            <div class="mg-section"><h2>Liquidaciones</h2></div>
            <ul class="mg-list">
              @for (s of c.settlements; track s.id) {
                <li><a class="mg-item" [routerLink]="['/liquidaciones', s.id]">
                  <span class="mg-item-body"><span class="mg-item-title">N.º {{ s.number }} · {{ s.total | cop }}</span>
                    <span class="mg-item-sub">{{ s.createdAt | fecha }} · {{ s.orders === 1 ? '1 orden' : s.orders + ' órdenes' }}</span></span>
                  <mg-badge [tone]="tone(s.status)" />
                </a></li>
              }
            </ul>
          }
        } @empty { <p class="mg-muted">Aquí verá lo que le paga una empresa cuando termine órdenes de su equipo.</p> }
      } @else if (loading()) { <mg-loading /> }
    </div>
  `,
})
export class MyPayPage implements OnInit {
  private api = inject(ApiService);
  readonly label = rateLabel;
  readonly tone = settlementTone;
  readonly companies = signal<MyPay[] | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  total(c: MyPay) {
    return c.orders.reduce((sum, o) => sum + (o.amount ?? 0), 0);
  }

  async ngOnInit() {
    try {
      this.companies.set(await firstValueFrom(this.api.myPay()));
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar sus pagos.'));
    } finally {
      this.loading.set(false);
    }
  }
}
