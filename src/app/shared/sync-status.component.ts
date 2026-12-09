import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OfflineService, OutboxItem } from '../core/offline/offline.service';

/**
 * Aviso de conexión y de cambios por enviar. Sin señal, el técnico sigue
 * trabajando: lo que hace queda en el teléfono y se envía solo al volver.
 */
@Component({
  selector: 'mg-sync-status',
  standalone: true,
  imports: [RouterLink],
  template: `
    @if (failed().length) {
      <div class="mg-sync mg-sync-error" role="alert">
        <i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
        <span class="mg-sync-text">{{ failed().length === 1 ? '1 cambio no se pudo enviar.' : failed().length + ' cambios no se pudieron enviar.' }}</span>
        <button type="button" class="mg-btn mg-btn-sm mg-btn-ghost" (click)="open.set(!open())" [attr.aria-expanded]="open()">{{ open() ? 'Ocultar' : 'Ver' }}</button>
      </div>
      @if (open()) {
        <ul class="mg-sync-list">
          @for (i of failed(); track i.seq) {
            <li>
              <div><strong>{{ i.label }}</strong> · <a [routerLink]="['/ordenes', i.workOrderId]">ver la orden</a></div>
              <div class="mg-small">{{ i.error }}</div>
              <button type="button" class="mg-btn mg-btn-sm mg-btn-sec" (click)="discard(i)">Descartar este cambio</button>
            </li>
          }
        </ul>
      }
    } @else if (!offline.online()) {
      <div class="mg-sync mg-sync-off" role="status">
        <i class="bi bi-wifi-off" aria-hidden="true"></i>
        <span class="mg-sync-text">Sin conexión. Puede seguir trabajando: lo guardamos en el teléfono.
          @if (count()) { <strong>{{ countText() }}</strong> }</span>
      </div>
    } @else if (count()) {
      <div class="mg-sync" role="status">
        <i class="bi bi-cloud-arrow-up" aria-hidden="true"></i>
        <span class="mg-sync-text">{{ offline.syncing() ? 'Enviando ' : '' }}{{ countText() }}</span>
      </div>
    }
  `,
})
export class SyncStatusComponent {
  readonly offline = inject(OfflineService);
  readonly open = signal(false);
  readonly failed = this.offline.failed;
  readonly count = computed(() => this.offline.pending().length);
  readonly countText = computed(() => (this.count() === 1 ? '1 cambio por enviar.' : `${this.count()} cambios por enviar.`));

  async discard(item: OutboxItem) {
    await this.offline.discard(item);
    if (!this.failed().length) this.open.set(false);
  }
}
