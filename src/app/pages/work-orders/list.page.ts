import { Component, Input, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RefreshService } from '../../core/refresh.service';
import { errorMessage } from '../../core/errors';
import { FechaPipe } from '../../core/format';
import { WORK_ORDER_KIND, WORK_ORDER_STATUS, entries, teamLabel } from '../../core/labels';
import { WorkOrder, WorkOrderStatus } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

const PAGE = 30;

@Component({
  selector: 'mg-work-orders',
  standalone: true,
  imports: [RouterLink, FechaPipe, BadgeComponent, LoadingComponent, ErrorComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Órdenes de trabajo</h1></div>

      <div class="mg-chips" role="group" aria-label="Filtrar por estado">
        <button type="button" [attr.aria-pressed]="!filter()" (click)="setFilter(null)">Todas</button>
        @for (s of statuses; track s[0]) {
          <button type="button" [attr.aria-pressed]="filter() === s[0]" (click)="setFilter(s[0])">{{ s[1].label }}</button>
        }
      </div>

      <mg-error [message]="error()" />
      @if (items().length) {
        <ul class="mg-list">
          @for (wo of items(); track wo.id) {
            <li>
              <a class="mg-item" [routerLink]="['/ordenes', wo.id]">
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ wo.title }}</span>
                  <span class="mg-item-sub">{{ wo.code }} · {{ wo.client?.name }}</span>
                  <span class="mg-item-sub">
                    {{ kind[wo.kind] }}
                    @if (wo.status === 'COMPLETED') { · Terminada el {{ wo.completedAt | fecha }} }
                    @else if (wo.scheduledAt) { · {{ wo.scheduledAt | fecha: 'completa' }} }
                  </span>
                  @if (team(wo); as t) { <span class="mg-item-sub"><i class="bi bi-people" aria-hidden="true"></i> {{ t }}</span> }
                </span>
                <mg-badge [tone]="status[wo.status]" />
              </a>
            </li>
          }
        </ul>
        @if (more()) {
          <button type="button" class="mg-btn mg-btn-sec mg-btn-block" [disabled]="loading()" (click)="load(false)">Ver más</button>
        }
      } @else if (!loading()) {
        <div class="mg-empty">
          <i class="bi bi-clipboard" aria-hidden="true"></i>
          {{ filter() ? 'No hay órdenes con ese estado.' : 'Todavía no tiene órdenes de trabajo.' }}
          @if (!filter()) { <p style="margin-top:.75rem"><a routerLink="/ordenes/nueva">Cree la primera</a></p> }
        </div>
      }
      @if (loading()) { <mg-loading /> }
    </div>
    <a class="mg-fab" routerLink="/ordenes/nueva" aria-label="Nueva orden de trabajo"><i class="bi bi-plus-lg" aria-hidden="true"></i></a>
  `,
})
export class WorkOrdersPage implements OnInit {
  private refresh = inject(RefreshService);
  private api = inject(ApiService);
  private router = inject(Router);

  @Input() estado?: string;

  readonly team = teamLabel;
  readonly status = WORK_ORDER_STATUS;
  readonly kind = WORK_ORDER_KIND;
  readonly statuses = entries(WORK_ORDER_STATUS);
  readonly filter = signal<WorkOrderStatus | null>(null);
  readonly items = signal<WorkOrder[]>([]);
  readonly loading = signal(false);
  readonly more = signal(false);
  readonly error = signal<string | null>(null);

  constructor() {
    // Las órdenes nuevas (p. ej. de Shotra) aparecen solas, si no se pidió "Ver más".
    let first = true;
    effect(() => {
      this.refresh.tick();
      if (first) return void (first = false);
      untracked(() => this.items().length <= PAGE && !this.loading() && this.load(true, true));
    });
  }

  ngOnInit() {
    if (this.estado && this.estado in WORK_ORDER_STATUS) this.filter.set(this.estado as WorkOrderStatus);
    this.load(true);
  }

  setFilter(s: WorkOrderStatus | null) {
    this.filter.set(s);
    this.router.navigate([], { queryParams: { estado: s }, replaceUrl: true });
    this.load(true);
  }

  load(reset: boolean, silent = false) {
    if (!silent) this.loading.set(true);
    if (!silent) this.error.set(null);
    const skip = reset ? 0 : this.items().length;
    this.api.workOrders({ status: this.filter() ?? undefined, take: PAGE, skip }).subscribe({
      next: (list) => {
        this.items.set(reset ? list : [...this.items(), ...list]);
        this.more.set(list.length === PAGE);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        if (silent) return;
        this.error.set(errorMessage(err, 'No pudimos cargar las órdenes.'));
      },
    });
  }
}
