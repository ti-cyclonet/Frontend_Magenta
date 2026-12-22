import { Component, Input, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RefreshService } from '../../core/refresh.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { FechaPipe } from '../../core/format';
import { UNASSIGNED, WORK_ORDER_KIND, WORK_ORDER_STATUS, entries, teamLabel } from '../../core/labels';
import { WorkOrder, WorkOrderStatus } from '../../core/models';
import { TechnicianFilterComponent } from '../../shared/technician-filter.component';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

const PAGE = 30;

@Component({
  selector: 'mg-work-orders',
  standalone: true,
  imports: [RouterLink, FechaPipe, BadgeComponent, LoadingComponent, ErrorComponent, TechnicianFilterComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Órdenes de trabajo</h1></div>

      <mg-technician-filter #tech [value]="who()" (changed)="setWho($event)" />

      @if (late()) {
        <div class="mg-alert mg-alert-warn"><i class="bi bi-calendar-x" aria-hidden="true"></i>
          <span>Órdenes programadas para un día anterior y sin iniciar. Inícielas, termínelas o cámbieles la fecha.</span></div>
        <button type="button" class="mg-btn mg-btn-sm mg-btn-ghost" (click)="setFilter(null)">Ver todas las órdenes</button>
      } @else if (who() !== none) {
      <div class="mg-chips" role="group" aria-label="Filtrar por estado">
        <button type="button" [attr.aria-pressed]="!filter()" (click)="setFilter(null)">Todas</button>
        @for (s of statuses; track s[0]) {
          <button type="button" [attr.aria-pressed]="filter() === s[0]" (click)="setFilter(s[0])">{{ s[1].label }}</button>
        }
      </div>
      } @else {
        <p class="mg-small mg-muted" style="margin-top:0">Órdenes abiertas que nadie tiene, primero las más próximas.</p>
      }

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
              @if (who() === none && tech.members().length) {
                <select #to class="mg-select" style="margin:.25rem 0 .75rem" [attr.aria-label]="'Asignar ' + wo.title" [disabled]="assigning() === wo.id" (change)="assign(wo, to)">
                  <option value="">Asignar a…</option>
                  <option [value]="tech.me()">Usted</option>
                  @for (m of tech.members(); track m.id) { <option [value]="m.id">{{ m.displayName }}</option> }
                </select>
              }
            </li>
          }
        </ul>
        @if (more()) {
          <button type="button" class="mg-btn mg-btn-sec mg-btn-block" [disabled]="loading()" (click)="load(false)">Ver más</button>
        }
      } @else if (!loading()) {
        <div class="mg-empty">
          <i class="bi bi-clipboard" aria-hidden="true"></i>
          {{ late() ? 'No tiene órdenes atrasadas.' : who() === none ? 'Todas las órdenes abiertas tienen técnico.' : filter() ? 'No hay órdenes con ese estado.' : who() ? 'Este técnico no tiene órdenes.' : 'Todavía no tiene órdenes de trabajo.' }}
          @if (!filter() && !who() && !late()) { <p style="margin-top:.75rem"><a routerLink="/ordenes/nueva">Cree la primera</a></p> }
        </div>
      }
      @if (loading()) { <mg-loading /> }
    </div>
    <a class="mg-fab" routerLink="/ordenes/nueva" [queryParams]="{ tecnico: who() || null }" aria-label="Nueva orden de trabajo"><i class="bi bi-plus-lg" aria-hidden="true"></i></a>
  `,
})
export class WorkOrdersPage implements OnInit {
  private refresh = inject(RefreshService);
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);

  @Input() estado?: string;
  /** 1: solo las atrasadas (aviso de Inicio). */
  @Input() atrasadas?: string;
  /** Empresa: id de un técnico o "none" (sin asignar). */
  @Input() tecnico?: string;

  readonly team = teamLabel;
  readonly status = WORK_ORDER_STATUS;
  readonly kind = WORK_ORDER_KIND;
  readonly statuses = entries(WORK_ORDER_STATUS);
  readonly none = UNASSIGNED;
  readonly who = signal('');
  readonly late = signal(false);
  readonly assigning = signal<string | null>(null);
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
    this.who.set(this.tecnico ?? '');
    this.late.set(this.atrasadas === '1');
    if (this.estado && this.estado in WORK_ORDER_STATUS) this.filter.set(this.estado as WorkOrderStatus);
    this.load(true);
  }

  setFilter(s: WorkOrderStatus | null) {
    this.filter.set(s);
    this.late.set(false);
    this.sync();
  }

  setWho(v: string) {
    this.who.set(v);
    // Sin asignar solo hay abiertas: el filtro por estado no aplica.
    if (v === UNASSIGNED) this.filter.set(null);
    this.sync();
  }

  private sync() {
    this.router.navigate([], { queryParams: { estado: this.filter(), tecnico: this.who() || null, atrasadas: this.late() ? 1 : null }, replaceUrl: true });
    this.items.set([]);
    this.load(true);
  }

  /** Reparte desde la lista: la orden asignada sale de «Sin asignar». */
  assign(wo: WorkOrder, select: HTMLSelectElement) {
    if (!select.value) return;
    this.assigning.set(wo.id);
    this.error.set(null);
    this.api.assign(wo.id, select.value).subscribe({
      next: () => {
        this.notice.done(select.value === wo.technicianId ? 'La orden quedó a su nombre.' : `Orden asignada a ${select.selectedOptions[0]?.text.trim()}.`);
        this.items.update((l) => l.filter((x) => x.id !== wo.id));
        this.assigning.set(null);
        if (!this.items().length && this.more()) this.load(true);
      },
      error: (err) => {
        select.value = '';
        this.assigning.set(null);
        this.error.set(errorMessage(err, 'No pudimos asignar la orden.'));
      },
    });
  }

  load(reset: boolean, silent = false) {
    if (!silent) this.loading.set(true);
    if (!silent) this.error.set(null);
    const skip = reset ? 0 : this.items().length;
    const asked = `${this.filter()}|${this.who()}|${this.late()}`;
    this.api.workOrders({ status: this.filter() ?? undefined, assignee: this.who() || undefined, overdue: this.late() || undefined, take: PAGE, skip }).subscribe({
      next: (list) => {
        // Cambió el filtro mientras llegaba: vale la última consulta.
        if (asked !== `${this.filter()}|${this.who()}|${this.late()}`) return;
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
