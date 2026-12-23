import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, whatsappLink } from '../../core/format';
import { PART_ORDER_STATUS } from '../../core/labels';
import { PartOrder } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { BadgeComponent, ErrorComponent } from '../../shared/ui';

/** El pedido todavía puede cambiar en el almacén. */
export const isPendingPart = (p: PartOrder) => p.status !== 'RECEIVED' && p.status !== 'CANCELLED';

/**
 * Repuestos pedidos desde una orden. Al abrirse consulta su estado en el
 * almacén; «Ya lo recibí» suma el costo a la orden (una sola vez).
 */
@Component({
  selector: 'mg-part-orders',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CopPipe, FechaPipe, BadgeComponent, ErrorComponent],
  template: `
    <mg-error [message]="error()" />
    @for (p of items; track p.id) {
      <div class="mg-card" style="margin-bottom:.5rem">
        <div style="display:flex;gap:.75rem;align-items:flex-start;justify-content:space-between;flex-wrap:wrap">
          <div style="min-width:0"><strong>{{ p.storeName }}</strong>
            <span class="mg-item-sub">{{ p.orderCode ? p.orderCode + ' · ' : '' }}{{ p.createdAt | fecha }}</span></div>
          <mg-badge [tone]="tones[p.status]" />
        </div>
        <ul style="margin:.5rem 0;padding-left:1.1rem">
          @for (i of p.items; track $index) { <li>{{ i.quantity }} × {{ i.name }}</li> }
        </ul>
        <div class="mg-total-row"><span>Total{{ p.deliveryFee ? ' con domicilio' : '' }}</span><strong class="mg-num">{{ p.total | cop }}</strong></div>
        @switch (p.status) {
          @case ('SENDING') { <p class="mg-small mg-muted" style="margin:.25rem 0 0">No recibimos la respuesta del almacén. Lo estamos confirmando; no lo pida otra vez todavía.</p> }
          @case ('CANCELLED') { <p class="mg-small mg-muted" style="margin:.25rem 0 0">El almacén lo canceló. No suma a los costos.</p> }
          @case ('RECEIVED') { <p class="mg-small mg-muted" style="margin:.25rem 0 0">Recibido el {{ p.receivedAt | fecha }}. Su valor ya está en los costos.</p> }
          @default {
            @if (p.fulfillment === 'PICKUP' && p.storeAddress) { <p class="mg-small mg-muted" style="margin:.25rem 0 0">Recoger en {{ p.storeAddress }}</p> }
            @if (!p.mine) { <p class="mg-small mg-muted" style="margin:.25rem 0 0">Lo pidió el técnico. El costo entra cuando lo reciba.</p> }
          }
        }
        @if (p.mine && pending(p) && p.status !== 'SENDING') {
          <div class="mg-actions" style="margin-top:.75rem">
            @if (p.trackingUrl) { <a class="mg-btn mg-btn-ghost mg-btn-sm" [href]="p.trackingUrl" target="_blank" rel="noopener"><i class="bi bi-box-arrow-up-right" aria-hidden="true"></i>Ver o pagar</a> }
            @if (contact(p); as url) { <a class="mg-btn mg-btn-ghost mg-btn-sm" [href]="url" target="_blank" rel="noopener"><i class="bi bi-chat-dots" aria-hidden="true"></i>Escribirle</a> }
            <button type="button" class="mg-btn mg-btn-sm" [disabled]="busy()" (click)="receive(p)"><i class="bi bi-box-seam" aria-hidden="true"></i>Ya lo recibí</button>
          </div>
        }
      </div>
    }`,
})
export class PartOrdersComponent implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);

  @Input({ required: true }) workOrderId!: string;
  @Input({ required: true }) items: PartOrder[] = [];
  /** Cambió algo (estado o costo): hay que volver a leer la orden. */
  @Output() changed = new EventEmitter<PartOrder[]>();

  readonly tones = PART_ORDER_STATUS;
  readonly pending = isPendingPart;
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit() {
    if (!this.items.some(isPendingPart)) return;
    this.api.partOrders(this.workOrderId).subscribe({
      next: (list) => {
        const key = (l: PartOrder[]) => l.map((p) => `${p.id}${p.status}${p.total}`).sort().join();
        const shown = new Set(this.items.map((p) => p.id));
        if (key(list.filter((p) => shown.has(p.id))) !== key(this.items)) this.changed.emit(list);
      },
      error: () => undefined, // Sin señal se ve lo último que se supo.
    });
  }

  contact(p: PartOrder): string | null {
    const phone = whatsappLink(p.storePhone);
    return phone && `${phone}?text=${encodeURIComponent(`Hola. Le escribo por el pedido ${p.orderCode}, hecho desde Magenta.`)}`;
  }

  async receive(p: PartOrder) {
    if (!(await this.notice.confirm({
      title: '¿Ya tiene el repuesto?', text: 'Su valor entra a los costos de la orden. Si pagó otro valor, luego puede quitar el costo y agregar el correcto.', ok: 'Sí, lo recibí',
    }))) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.receivePart(this.workOrderId, p.id));
      this.notice.done('Repuesto recibido. El costo quedó en la orden.');
      this.changed.emit([saved]);
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
