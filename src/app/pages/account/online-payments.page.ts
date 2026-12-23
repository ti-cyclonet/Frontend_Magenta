import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe } from '../../core/format';
import { OnlinePaymentsStatus } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

const RESULT: Record<string, { ok: boolean; text: string }> = {
  conectado: { ok: true, text: 'Su cuenta de Mercado Pago quedó conectada. Ya puede cobrar en línea sus órdenes terminadas.' },
  cancelado: { ok: false, text: 'No se conectó la cuenta: se canceló en Mercado Pago.' },
  vencido: { ok: false, text: 'Pasó mucho tiempo y la autorización venció. Conéctela de nuevo.' },
  error: { ok: false, text: 'Mercado Pago no completó la conexión. Intente de nuevo en unos minutos.' },
};

/**
 * Pagos en línea con Mercado Pago: conectar o desconectar la cuenta propia.
 * Se enciende desde el servidor; mientras tanto dice «Próximamente».
 */
@Component({
  selector: 'mg-online-payments',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, FechaPipe, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Pagos en línea</h1>
      </div>
      <mg-error [message]="error()" />
      @if (st(); as s) {
        @if (result(); as r) {
          <div class="mg-alert" [class.mg-alert-ok]="r.ok" [class.mg-alert-warn]="!r.ok" role="status">
            <i class="bi" [class.bi-check-circle]="r.ok" [class.bi-exclamation-triangle]="!r.ok" aria-hidden="true"></i><span>{{ r.text }}</span></div>
        }
        @if (!s.available) {
          <p style="margin-top:0"><span class="mg-badge mg-badge-alerta"><i class="bi bi-hourglass-split" aria-hidden="true"></i>Próximamente</span></p>
        } @else if (s.connected) {
          <p style="margin-top:0"><span class="mg-badge mg-badge-ok"><i class="bi bi-check-circle" aria-hidden="true"></i>Cuenta conectada el {{ s.connectedAt | fecha }}</span></p>
        } @else if (s.needsReconnect) {
          <div class="mg-alert mg-alert-warn"><i class="bi bi-exclamation-triangle" aria-hidden="true"></i>
            <span>Mercado Pago ya no reconoce la conexión. Conecte de nuevo su cuenta para seguir cobrando en línea.</span></div>
        }
        <p class="mg-muted">{{ s.available ? 'Cóbrele' : 'Muy pronto podrá cobrarle' }} a su cliente con Mercado Pago: tarjeta, PSE o efectivo, desde un enlace o un código QR.</p>

        <div class="mg-card">
          <h2 style="margin-top:0">{{ s.available ? '¿Cómo funciona?' : '¿Cómo funcionará?' }}</h2>
          <ul style="padding-left:1.2rem;margin:0;display:grid;gap:.5rem">
            <li>Usted conecta <strong>su propia cuenta</strong> de Mercado Pago, una sola vez.</li>
            <li>Al terminar una orden, le muestra al cliente un código QR o le envía un enlace de pago.</li>
            <li><strong>El dinero llega directo a su cuenta</strong> de Mercado Pago. Magenta no lo recibe ni lo guarda.</li>
            <li>Mercado Pago cobra su tarifa por cada pago. La consulta en su cuenta de Mercado Pago.</li>
            <li>La comisión de Magenta@if (s.ratePercent !== null) { ({{ s.ratePercent }} % del valor@if (s.monthlyCap) {, hasta {{ s.monthlyCap | cop }} al mes por técnico})} es la misma de siempre. Se descuenta del pago y ya no se le factura.</li>
            <li>Cuando el cliente paga, la orden queda marcada como pagada sola, sin revisar comprobantes.</li>
            <li>Puede desconectar la cuenta cuando quiera.</li>
          </ul>
        </div>

        @if (s.available && !s.connected) {
          <label class="mg-check" style="margin-bottom:.75rem">
            <input type="checkbox" name="accept" [(ngModel)]="accept" />
            <span>Acepto que de cada pago en línea se descuenten la tarifa de Mercado Pago y la comisión de Magenta.</span>
          </label>
        }
        @if (!s.connected) {
          <button type="button" class="mg-btn mg-btn-block" [disabled]="!s.available || !accept || busy()" (click)="connect()">
            <i class="bi bi-link-45deg" aria-hidden="true"></i>{{ busy() ? 'Abriendo Mercado Pago…' : 'Conectar Mercado Pago' }}</button>
          <p class="mg-small mg-muted" style="text-align:center">{{ s.available ? 'Se abre la página de Mercado Pago. Magenta nunca ve su contraseña.' : 'Le avisaremos cuando esté disponible.' }}</p>
        } @else {
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" [disabled]="busy()" (click)="disconnect()">Desconectar la cuenta</button>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class OnlinePaymentsPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);

  /** Resultado que trae la vuelta de Mercado Pago (?mp=...). */
  @Input() set mp(v: string | undefined) {
    this.result.set(RESULT[v ?? ''] ?? null);
  }
  readonly result = signal<{ ok: boolean; text: string } | null>(null);
  readonly st = signal<OnlinePaymentsStatus | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  accept = false;

  async ngOnInit() {
    try {
      this.st.set(await firstValueFrom(this.api.onlinePayments()));
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar los pagos en línea. Revise su conexión.'));
    } finally {
      this.loading.set(false);
    }
  }

  async connect() {
    this.busy.set(true);
    this.error.set(null);
    try {
      location.href = (await firstValueFrom(this.api.connectOnlinePayments())).url;
    } catch (err) {
      this.error.set(errorMessage(err));
      this.busy.set(false);
    }
  }

  async disconnect() {
    const yes = await this.notice.confirm({
      title: '¿Desconectar Mercado Pago?',
      text: 'No podrá cobrar en línea hasta que la conecte de nuevo. El dinero que ya recibió sigue en su cuenta.',
      ok: 'Desconectar', danger: true,
    });
    if (!yes) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      this.st.set(await firstValueFrom(this.api.disconnectOnlinePayments()));
      this.result.set(null);
      this.accept = false;
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
