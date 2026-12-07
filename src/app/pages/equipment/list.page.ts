import { Component, Input, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { BiPipe, FechaPipe } from '../../core/format';
import { EQUIPMENT_STATUS } from '../../core/labels';
import { Equipment, EquipmentStatus } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

type Filter = 'todos' | 'vencen' | 'NEEDS_ATTENTION' | 'OUT_OF_SERVICE';

@Component({
  selector: 'mg-equipment',
  standalone: true,
  imports: [BiPipe, RouterLink, FechaPipe, BadgeComponent, LoadingComponent, ErrorComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Equipos</h1></div>
      <div class="mg-search">
        <i class="bi bi-search" aria-hidden="true"></i>
        <label for="q" class="mg-sr-only">Buscar equipos</label>
        <input id="q" class="mg-input" type="search" placeholder="Buscar por nombre, marca, modelo o serial"
               (input)="search$.next($any($event.target).value)" />
      </div>
      <div class="mg-chips" role="group" aria-label="Filtrar equipos">
        @for (f of filters; track f.key) {
          <button type="button" [attr.aria-pressed]="filter() === f.key" (click)="setFilter(f.key)">{{ f.label }}</button>
        }
      </div>

      <mg-error [message]="error()" />
      @if (loading()) {
        <mg-loading />
      } @else if (items().length) {
        <ul class="mg-list">
          @for (e of items(); track e.id) {
            <li>
              <a class="mg-item" [routerLink]="['/equipos', e.id]">
                <span class="mg-item-icon"><i class="bi {{ e.type?.icon | bi }}" aria-hidden="true"></i></span>
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ e.name }}</span>
                  <span class="mg-item-sub">{{ e.client?.name }} · {{ e.type?.name }}</span>
                  @if (e.nextMaintenanceAt) {
                    <span class="mg-item-sub">Próximo mantenimiento: {{ e.nextMaintenanceAt | fecha }}@if (overdue(e)) { <strong> (vencido)</strong> }</span>
                  }
                </span>
                <mg-badge [tone]="status[e.status]" />
              </a>
            </li>
          }
        </ul>
      } @else {
        <div class="mg-empty">
          <i class="bi bi-gear-wide-connected" aria-hidden="true"></i>
          @switch (filter()) {
            @case ('vencen') { No hay mantenimientos para los próximos 30 días. }
            @case ('todos') { {{ query ? 'Ningún equipo coincide con la búsqueda.' : 'Todavía no tiene equipos registrados.' }} }
            @default { No hay equipos con ese estado. }
          }
        </div>
      }
    </div>
    <a class="mg-fab" routerLink="/equipos/nuevo" aria-label="Nuevo equipo"><i class="bi bi-plus-lg" aria-hidden="true"></i></a>
  `,
})
export class EquipmentPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private router = inject(Router);

  @Input() vencen?: string;

  readonly status = EQUIPMENT_STATUS;
  readonly filters: { key: Filter; label: string }[] = [
    { key: 'todos', label: 'Todos' },
    { key: 'vencen', label: 'Mantenimiento por hacer' },
    { key: 'NEEDS_ATTENTION', label: 'Necesitan atención' },
    { key: 'OUT_OF_SERVICE', label: 'Fuera de servicio' },
  ];
  readonly filter = signal<Filter>('todos');
  readonly items = signal<Equipment[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly search$ = new Subject<string>();
  query = '';
  private sub?: Subscription;

  ngOnInit() {
    if (this.vencen) this.filter.set('vencen');
    this.sub = this.search$.pipe(debounceTime(300), distinctUntilChanged()).subscribe((q) => {
      this.query = q.trim();
      this.load();
    });
    this.load();
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  setFilter(f: Filter) {
    this.filter.set(f);
    this.router.navigate([], { queryParams: { vencen: f === 'vencen' ? 1 : null }, replaceUrl: true });
    this.load();
  }

  overdue(e: Equipment) {
    return !!e.nextMaintenanceAt && new Date(e.nextMaintenanceAt).getTime() < Date.now();
  }

  private load() {
    const f = this.filter();
    this.loading.set(true);
    this.api
      .equipmentList({
        q: this.query || undefined,
        take: 100,
        dueBefore: f === 'vencen' ? new Date(Date.now() + 30 * 86_400_000).toISOString() : undefined,
        status: f === 'NEEDS_ATTENTION' || f === 'OUT_OF_SERVICE' ? (f as EquipmentStatus) : undefined,
      })
      .subscribe({
        next: (list) => {
          this.items.set(f === 'vencen' ? list.filter((e) => e.status !== 'RETIRED') : list);
          this.error.set(null);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(errorMessage(err, 'No pudimos cargar los equipos.'));
          this.loading.set(false);
        },
      });
  }
}
