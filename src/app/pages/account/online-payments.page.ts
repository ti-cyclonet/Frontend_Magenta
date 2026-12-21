import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PAGOS_EN_LINEA_DISPONIBLE } from '../../core/features';

/**
 * Pagos en línea con Mercado Pago: por ahora solo «Próximamente», con la
 * explicación de cómo funcionará. El botón de conectar está deshabilitado
 * hasta que exista la cuenta de la empresa (ver core/features.ts).
 */
@Component({
  selector: 'mg-online-payments',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Pagos en línea</h1>
      </div>
      <p style="margin-top:0"><span class="mg-badge mg-badge-alerta"><i class="bi bi-hourglass-split" aria-hidden="true"></i>Próximamente</span></p>
      <p class="mg-muted">Muy pronto podrá cobrarle a su cliente con Mercado Pago: tarjeta, PSE o efectivo, desde un enlace o un código QR.</p>

      <div class="mg-card">
        <h2 style="margin-top:0">¿Cómo funcionará?</h2>
        <ul style="padding-left:1.2rem;margin:0;display:grid;gap:.5rem">
          <li>Usted conecta <strong>su propia cuenta</strong> de Mercado Pago con un toque.</li>
          <li>Al terminar una orden, le envía al cliente un enlace de pago o le muestra un QR.</li>
          <li><strong>El dinero llega directo a su cuenta</strong> de Mercado Pago. Magenta no lo recibe ni lo guarda.</li>
          <li>Mercado Pago cobra su tarifa por cada pago. Antes de activarlo verá las tarifas y la comisión de Magenta, y deberá aceptarlas.</li>
          <li>Cuando el cliente paga, la orden queda marcada como pagada sola, sin revisar comprobantes.</li>
          <li>Puede desconectar la cuenta cuando quiera.</li>
        </ul>
      </div>

      <button type="button" class="mg-btn mg-btn-block" [disabled]="!disponible">
        <i class="bi bi-link-45deg" aria-hidden="true"></i>Conectar Mercado Pago</button>
      <p class="mg-small mg-muted" style="text-align:center">Le avisaremos cuando esté disponible.</p>
    </div>
  `,
})
export class OnlinePaymentsPage {
  readonly disponible = PAGOS_EN_LINEA_DISPONIBLE;
}
