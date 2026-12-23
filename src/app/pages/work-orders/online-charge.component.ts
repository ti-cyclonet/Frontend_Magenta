import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnDestroy, OnInit, Output, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, formatMoney, whatsappLink } from '../../core/format';
import { OnlineCharge, OnlinePaymentsStatus } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { ErrorComponent } from '../../shared/ui';

const POLL_MS = 5_000;
/** Después de este tiempo deja de preguntar solo (batería y datos); queda el botón. */
const POLL_FOR_MS = 15 * 60_000;

/**
 * Cobrar una orden terminada con Mercado Pago: QR para mostrar o enlace para
 * enviar. Mientras está abierto pregunta si ya pagaron. Si el cobro en línea
 * no está encendido en el servidor, dice «Próximamente».
 */
@Component({
  selector: 'mg-online-charge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, CopPipe, FechaPipe, ErrorComponent],
  template: `
    @if (status(); as st) {
      @if (!st.available) {
        <button type="button" class="mg-btn mg-btn-sec mg-btn-block" disabled>
          <i class="bi bi-qr-code" aria-hidden="true"></i>Cobrar en línea · Próximamente</button>
        <p class="mg-small mg-muted" style="text-align:center;margin-top:.25rem">
          Pronto podrá cobrarle con Mercado Pago. <a routerLink="/cuenta/pagos-en-linea">¿Cómo funcionará?</a></p>
      } @else if (charge()?.status === 'PAID') {
        <div class="mg-alert mg-alert-ok" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i>
          <span>Pagada en línea el {{ charge()!.paidAt | fecha }}: {{ charge()!.amount | cop }}. El dinero está en su cuenta de Mercado Pago.
            @if (charge()!.fee) { Ya se descontó la comisión de Magenta ({{ charge()!.fee | cop }}): no se la facturamos. }</span></div>
        @if (charge()!.paidTwice) {
          <div class="mg-alert mg-alert-warn"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <span>Su cliente pagó dos veces. Devuélvale uno de los pagos desde la app de Mercado Pago.</span></div>
        }
      } @else if (open()) {
        @if (open(); as c) {
        <div class="mg-card box">
          <h3>Cobro en línea por {{ c.amount | cop }}</h3>
          @if (c.processing) {
            <div class="mg-alert mg-alert-info" role="status"><i class="bi bi-hourglass-split" aria-hidden="true"></i>
              <span>Su cliente ya empezó a pagar. Mercado Pago está confirmando el pago.</span></div>
          } @else {
            @if (c.rejected) {
              <div class="mg-alert mg-alert-warn" role="status"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
                <span>El último intento de pago no fue aprobado. Su cliente puede intentar de nuevo con el mismo código.</span></div>
            }
            @if (qr(); as src) { <img class="qr" [src]="src" width="240" height="240" alt="Código QR para pagar" /> }
            <p>Pídale a su cliente que lo escanee con la cámara, o envíele el enlace. Sirve hasta el {{ c.expiresAt | fecha }}.</p>
            <div class="mg-actions" style="justify-content:center">
              <a class="mg-btn" [href]="whatsapp()" target="_blank" rel="noopener"><i class="bi bi-whatsapp" aria-hidden="true"></i>Enviar enlace</a>
              <button type="button" class="mg-btn mg-btn-sec" (click)="copy()"><i class="bi" [class.bi-check-lg]="copied()" [class.bi-clipboard]="!copied()" aria-hidden="true"></i>{{ copied() ? 'Copiado' : 'Copiar enlace' }}</button>
            </div>
          }
          <p class="mg-small mg-muted" style="margin-top:.75rem">Cuando pague, esta pantalla lo mostrará sola.
            @if (c.fee) { Del pago se descuenta la comisión de Magenta ({{ c.fee | cop }}), que ya no se le factura, y la tarifa de Mercado Pago. }
            @else { Del pago se descuenta la tarifa de Mercado Pago. }</p>
          <mg-error [message]="error()" />
          <div class="mg-actions" style="justify-content:center">
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="check()"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i>Revisar el pago</button>
            @if (!c.processing) { <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="cancel()">Me pagó de otra forma</button> }
          </div>
        </div>
        }
      } @else if (!settled) {
        @if (charge()?.status === 'REFUNDED') {
          <div class="mg-alert mg-alert-warn"><i class="bi bi-arrow-counterclockwise" aria-hidden="true"></i>
            <span>El pago en línea se devolvió al cliente el {{ charge()!.refundedAt | fecha }}. La comisión de Magenta se anuló.</span></div>
        }
        <mg-error [message]="error()" />
        @if (st.connected) {
          <button type="button" class="mg-btn mg-btn-sec mg-btn-block" [disabled]="busy()" (click)="create()">
            <i class="bi bi-qr-code" aria-hidden="true"></i>{{ busy() ? 'Preparando el cobro…' : 'Cobrar en línea' }}</button>
          <p class="mg-small mg-muted" style="text-align:center;margin-top:.25rem">Con un código QR o un enlace de Mercado Pago.</p>
        } @else {
          <a class="mg-btn mg-btn-sec mg-btn-block" routerLink="/cuenta/pagos-en-linea"><i class="bi bi-qr-code" aria-hidden="true"></i>Cobrar en línea</a>
          <p class="mg-small mg-muted" style="text-align:center;margin-top:.25rem">{{ st.needsReconnect ? 'Debe conectar de nuevo su cuenta de Mercado Pago.' : 'Primero conecte su cuenta de Mercado Pago. Es una sola vez.' }}</p>
        }
      }
    }
  `,
  styles: [`
    .box { text-align: center; margin-bottom: .75rem; }
    .box h3 { margin: 0 0 .75rem; }
    .box .mg-alert { text-align: left; }
    .qr { display: block; margin: 0 auto; max-width: 100%; height: auto; border-radius: 12px; }
  `],
})
export class OnlineChargeComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private notice = inject(NoticeService);

  @Input({ required: true }) workOrderId!: string;
  @Input() clientPhone: string | null = null;
  @Input() title = '';
  /** La cuenta de cobro ya está pagada: no se ofrece cobrar otra vez. */
  @Input() settled = false;
  /** Se pagó o se devolvió: la orden cambió. */
  @Output() changed = new EventEmitter<void>();

  readonly status = signal<OnlinePaymentsStatus | null>(null);
  readonly charge = signal<OnlineCharge | null>(null);
  readonly open = computed(() => (this.charge()?.status === 'CREATED' && this.charge()?.checkoutUrl ? this.charge() : null));
  readonly qr = signal<string | null>(null);
  readonly busy = signal(false);
  readonly copied = signal(false);
  readonly error = signal<string | null>(null);
  private timer?: ReturnType<typeof setTimeout>;
  private pollUntil = 0;
  private gone = false;

  readonly whatsapp = computed(() => {
    const c = this.open();
    const text = c ? `Hola. Puede pagar ${formatMoney(c.amount)}${this.title ? ` por «${this.title}»` : ''} con Mercado Pago en este enlace: ${c.checkoutUrl}` : '';
    return `${whatsappLink(this.clientPhone) ?? 'https://wa.me/'}?text=${encodeURIComponent(text)}`;
  });

  async ngOnInit() {
    try {
      const status = await firstValueFrom(this.api.onlinePayments());
      if (status.available) this.set((await firstValueFrom(this.api.onlineCharge(this.workOrderId))).charge, true);
      this.status.set(status);
    } catch {
      // Sin señal no se puede cobrar en línea: la orden se ve igual, sin este bloque.
    }
  }

  ngOnDestroy() {
    this.gone = true;
    clearTimeout(this.timer);
  }

  private set(c: OnlineCharge | null, first = false) {
    if (this.gone) return;
    const before = this.charge();
    this.charge.set(c);
    if (c?.checkoutUrl && c.checkoutUrl !== before?.checkoutUrl) {
      this.pollUntil = Date.now() + POLL_FOR_MS;
      void this.draw(c.checkoutUrl);
    }
    if (!first && c?.status !== before?.status) {
      if (c?.status === 'PAID') this.notice.done('Su cliente ya pagó.');
      if (c?.status === 'PAID' || before?.status === 'PAID') this.changed.emit();
    }
    clearTimeout(this.timer);
    if (c?.status === 'CREATED') this.timer = setTimeout(() => this.poll(), POLL_MS);
  }

  private async draw(url: string) {
    this.qr.set(null);
    // CommonJS: según cómo se empaquete, las funciones llegan en `default`.
    const mod = await import('qrcode');
    const { toDataURL } = (mod as unknown as { default?: typeof mod }).default ?? mod;
    this.qr.set(await toDataURL(url, { width: 480, margin: 4, errorCorrectionLevel: 'M' }));
  }

  private async poll() {
    if (this.gone || Date.now() > this.pollUntil) return;
    if (document.visibilityState === 'visible' && !this.busy()) {
      try {
        return this.set((await firstValueFrom(this.api.onlineCharge(this.workOrderId))).charge);
      } catch {
        // Se reintenta en la próxima vuelta.
      }
    }
    if (!this.gone) this.timer = setTimeout(() => this.poll(), POLL_MS);
  }

  create() {
    return this.run(async () => this.set((await firstValueFrom(this.api.createOnlineCharge(this.workOrderId))).charge));
  }

  check() {
    this.pollUntil = Date.now() + POLL_FOR_MS;
    return this.run(async () => {
      const { charge } = await firstValueFrom(this.api.onlineCharge(this.workOrderId));
      this.set(charge);
      if (charge?.status === 'CREATED' && !charge.processing) this.notice.done('Todavía no aparece el pago.');
    });
  }

  async cancel() {
    const yes = await this.notice.confirm({
      title: '¿Le pagó de otra forma?',
      text: 'El código y el enlace dejarán de servir. La comisión de Magenta de esta orden irá en su factura del mes.',
      ok: 'Sí, anular el cobro',
    });
    if (!yes) return;
    await this.run(async () => this.set((await firstValueFrom(this.api.cancelOnlineCharge(this.workOrderId))).charge));
  }

  async copy() {
    try {
      await navigator.clipboard.writeText(this.open()!.checkoutUrl!);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2500);
    } catch {
      this.error.set('Su teléfono no dejó copiar. Use «Enviar enlace».');
    }
  }

  private async run(what: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await what();
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos completar el cobro. Revise su conexión e intente de nuevo.'));
    } finally {
      this.busy.set(false);
    }
  }
}
