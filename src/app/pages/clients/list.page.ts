import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { Client } from '../../core/models';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

@Component({
  selector: 'mg-clients',
  standalone: true,
  imports: [RouterLink, LoadingComponent, ErrorComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Clientes</h1></div>
      <div class="mg-search">
        <i class="bi bi-search" aria-hidden="true"></i>
        <label for="q" class="mg-sr-only">Buscar clientes</label>
        <input id="q" class="mg-input" type="search" placeholder="Buscar por nombre, teléfono o dirección"
               (input)="search$.next($any($event.target).value)" />
      </div>

      <mg-error [message]="error()" />
      @if (loading()) {
        <mg-loading />
      } @else if (clients().length) {
        <ul class="mg-list">
          @for (c of clients(); track c.id) {
            <li>
              <a class="mg-item" [routerLink]="['/clientes', c.id]">
                <span class="mg-item-icon"><i class="bi bi-person" aria-hidden="true"></i></span>
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ c.name }}</span>
                  <span class="mg-item-sub">{{ c.phone || c.address || c.city || 'Sin datos de contacto' }}</span>
                  @if (c._count) {
                    <span class="mg-item-sub">{{ c._count.equipment }} {{ c._count.equipment === 1 ? 'equipo' : 'equipos' }} ·
                      {{ c._count.workOrders }} {{ c._count.workOrders === 1 ? 'orden' : 'órdenes' }}</span>
                  }
                </span>
                <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
              </a>
            </li>
          }
        </ul>
      } @else {
        <div class="mg-empty">
          <i class="bi bi-people" aria-hidden="true"></i>
          {{ query ? 'Ningún cliente coincide con la búsqueda.' : 'Todavía no tiene clientes.' }}
          @if (!query) { <p style="margin-top:.75rem"><a routerLink="/clientes/nuevo">Agregue el primero</a></p> }
        </div>
      }
    </div>
    <a class="mg-fab" routerLink="/clientes/nuevo" aria-label="Nuevo cliente"><i class="bi bi-person-plus" aria-hidden="true"></i></a>
  `,
})
export class ClientsPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  readonly search$ = new Subject<string>();
  readonly clients = signal<Client[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  query = '';
  private sub?: Subscription;

  ngOnInit() {
    this.sub = this.search$
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        tap((q) => {
          this.query = q.trim();
          this.loading.set(true);
        }),
        switchMap((q) => this.api.clients({ q: q.trim() || undefined, take: 100 })),
      )
      .subscribe({ next: (list) => this.done(list), error: (err) => this.fail(err) });
    this.api.clients({ take: 100 }).subscribe({ next: (list) => this.done(list), error: (err) => this.fail(err) });
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  private done(list: Client[]) {
    this.clients.set(list);
    this.error.set(null);
    this.loading.set(false);
  }

  private fail(err: unknown) {
    this.error.set(errorMessage(err, 'No pudimos cargar los clientes.'));
    this.loading.set(false);
  }
}
