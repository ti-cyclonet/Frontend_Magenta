import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe } from '../../core/format';
import { collectionTone } from '../../core/labels';
import { CollectionAccountList, CollectionAccountStatus } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

/** Cuentas de cobro del técnico: cuánto le deben y el estado de cada una. */
@Component({
  selector: 'mg-collections',
  standalone: true,
  imports: [RouterLink, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Cuentas de cobro</h1>
      </div>
      <mg-error [message]="error()" />
      @if (data(); as d) {
        <div class="mg-card">
          <div class="mg-total-row is-main" style="border-top:0;margin:0;padding:0"><span>Le deben</span><span>{{ d.pendingTotal | cop }}</span></div>
          <p class="mg-small mg-muted" style="margin:.35rem 0 0">{{ d.pendingCount === 1 ? '1 cuenta por cobrar' : d.pendingCount + ' cuentas por cobrar' }}</p>
        </div>
        <a class="mg-btn mg-btn-ghost mg-btn-block" routerLink="/cuenta/datos-de-cobro"><i class="bi bi-person-vcard" aria-hidden="true"></i>Sus datos para cobrar</a>
        <div class="mg-seg" role="group" aria-label="Estado">
          @for (f of filters; track f.label) {
            <button type="button" [attr.aria-pressed]="filter() === f.value" (click)="setFilter(f.value)">{{ f.label }}</button>
          }
        </div>
        @if (d.items.length) {
          <ul class="mg-list" style="margin-top:1rem">
            @for (a of d.items; track a.id) {
              <li>
                <a class="mg-item" [routerLink]="a.status === 'VOIDED' ? ['/ordenes', a.workOrderId] : ['/ordenes', a.workOrderId, 'cobro']">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ a.clientName }} · {{ a.amount | cop }}</span>
                    <span class="mg-item-sub">N.º {{ a.number }} · {{ a.issuedAt | fecha }} · {{ a.workOrder?.code }}</span>
                  </span>
                  <mg-badge [tone]="tone(a)" />
                </a>
              </li>
            }
          </ul>
          @if (d.items.length === take) { <p class="mg-small mg-muted">Se muestran las {{ take }} más recientes.</p> }
        } @else {
          <p class="mg-muted" style="margin-top:1rem">{{ filter() ? 'No hay cuentas de cobro en este estado.' : 'Todavía no tiene cuentas de cobro. Haga la primera desde una orden terminada.' }}</p>
        }
      } @else if (loading()) { <mg-loading /> }
    </div>
  `,
})
export class CollectionsPage implements OnInit {
  private api = inject(ApiService);
  readonly take = 200;
  readonly tone = collectionTone;
  readonly data = signal<CollectionAccountList | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly filter = signal<CollectionAccountStatus | undefined>(undefined);
  readonly filters: { label: string; value: CollectionAccountStatus | undefined }[] = [
    { label: 'Todas', value: undefined }, { label: 'Por cobrar', value: 'ISSUED' }, { label: 'Pagadas', value: 'PAID' }, { label: 'Anuladas', value: 'VOIDED' },
  ];

  ngOnInit() {
    this.load();
  }

  setFilter(value: CollectionAccountStatus | undefined) {
    this.filter.set(value);
    this.load();
  }

  private load() {
    const status = this.filter();
    this.error.set(null);
    this.api.collectionAccounts({ status, take: this.take }).subscribe({
      next: (d) => {
        if (status !== this.filter()) return; // llegó tarde: ya eligió otro filtro
        this.data.set(d);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar las cuentas de cobro.'));
        this.loading.set(false);
      },
    });
  }
}
