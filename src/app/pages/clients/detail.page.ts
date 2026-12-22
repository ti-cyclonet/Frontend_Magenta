import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { BiPipe, FechaPipe, whatsappLink } from '../../core/format';
import { EQUIPMENT_STATUS, WORK_ORDER_STATUS } from '../../core/labels';
import { ClientDetail } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

@Component({
  selector: 'mg-client-detail',
  standalone: true,
  imports: [BiPipe, RouterLink, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/clientes" aria-label="Volver a los clientes"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>{{ client()?.name ?? 'Cliente' }}</h1>
        @if (client() && !client()!.archivedAt) {
          <a class="mg-icon-btn" [routerLink]="['/clientes', id, 'editar']" aria-label="Editar el cliente"><i class="bi bi-pencil" aria-hidden="true"></i></a>
        }
      </div>
      <mg-error [message]="error()" />

      @if (client(); as c) {
        @if (c.archivedAt) {
          <div class="mg-alert mg-alert-warn"><i class="bi bi-archive" aria-hidden="true"></i>
            <span>Este cliente está archivado.
              <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="restore()">Sacarlo del archivo</button></span></div>
        }
        <div class="mg-card">
          <dl class="mg-dl">
            @if (c.phone) { <dt>Teléfono</dt><dd>{{ c.phone }}</dd> }
            @if (c.address) { <dt>Dirección</dt><dd>{{ c.address }}@if (c.city) {, {{ c.city }} }</dd> }
            @else if (c.city) { <dt>Ciudad</dt><dd>{{ c.city }}</dd> }
            @if (c.documentId) { <dt>Documento</dt><dd>{{ c.documentId }}</dd> }
            @if (c.email) { <dt>Correo</dt><dd>{{ c.email }}</dd> }
          </dl>
          @if (c.notes) { <p class="mg-muted" style="margin:.75rem 0 0;white-space:pre-line">{{ c.notes }}</p> }
          <div class="mg-actions">
            @if (c.phone) { <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="'tel:' + c.phone"><i class="bi bi-telephone" aria-hidden="true"></i>Llamar</a> }
            @if (whatsapp(); as wa) { <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="wa" target="_blank" rel="noopener"><i class="bi bi-whatsapp" aria-hidden="true"></i>WhatsApp</a> }
            @if (mapsUrl(); as m) { <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="m" target="_blank" rel="noopener"><i class="bi bi-geo-alt" aria-hidden="true"></i>Cómo llegar</a> }
          </div>
        </div>

        @if (!c.archivedAt) {
          <a class="mg-btn mg-btn-block" routerLink="/ordenes/nueva" [queryParams]="{ cliente: c.id }">
            <i class="bi bi-clipboard-plus" aria-hidden="true"></i>Nueva orden para este cliente</a>
        }

        <div class="mg-section">
          <h2>Equipos</h2>
          @if (!c.archivedAt) {
            <a class="mg-btn mg-btn-ghost mg-btn-sm" routerLink="/equipos/nuevo" [queryParams]="{ cliente: c.id }"><i class="bi bi-plus-lg" aria-hidden="true"></i>Agregar</a>
          }
        </div>
        @if (c.equipment.length) {
          <ul class="mg-list">
            @for (e of c.equipment; track e.id) {
              <li>
                <a class="mg-item" [routerLink]="['/equipos', e.id]">
                  <span class="mg-item-icon"><i class="bi {{ e.type.icon | bi }}" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ e.name }}</span>
                    <span class="mg-item-sub">{{ e.type.name }}@if (e.location) { · {{ e.location }} }</span>
                  </span>
                  <mg-badge [tone]="equipmentStatus[e.status]" />
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="mg-muted mg-small">Registre los equipos del cliente para llevar su hoja de vida y recordar los mantenimientos.</p>
        }

        <div class="mg-section"><h2>Últimas órdenes</h2></div>
        @if (c.workOrders.length) {
          <ul class="mg-list">
            @for (wo of c.workOrders; track wo.id) {
              <li>
                <a class="mg-item" [routerLink]="['/ordenes', wo.id]">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ wo.title }}</span>
                    <span class="mg-item-sub">{{ wo.code }} · {{ (wo.completedAt || wo.scheduledAt || wo.createdAt) | fecha }}</span>
                  </span>
                  <mg-badge [tone]="woStatus[wo.status]" />
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="mg-muted mg-small">Este cliente todavía no tiene órdenes.</p>
        }

        @if (!c.archivedAt) {
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" style="margin-top:1.5rem" [disabled]="busy()" (click)="archive()">
            <i class="bi bi-archive" aria-hidden="true"></i>Archivar cliente</button>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class ClientDetailPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);

  @Input() id!: string;

  readonly equipmentStatus = EQUIPMENT_STATUS;
  readonly woStatus = WORK_ORDER_STATUS;
  readonly client = signal<ClientDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly whatsapp = computed(() => whatsappLink(this.client()?.phone));
  readonly mapsUrl = computed(() => {
    const c = this.client();
    const q = [c?.address, c?.city].filter(Boolean).join(', ');
    return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
  });

  ngOnInit() {
    this.load();
  }

  private load() {
    this.api.client(this.id).subscribe({
      next: (c) => {
        this.client.set(c);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar el cliente.'));
        this.loading.set(false);
      },
    });
  }

  async archive() {
    if (!(await this.notice.confirm({ title: '¿Desea archivar este cliente?', text: 'Sus equipos y órdenes se conservan.', ok: 'Sí, archivar' }))) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.archiveClient(this.id));
      await this.router.navigate(['/clientes']);
      this.notice.done('Cliente archivado.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async restore() {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.updateClient(this.id, { archived: false }));
      this.load();
      this.notice.done('Cliente recuperado.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
