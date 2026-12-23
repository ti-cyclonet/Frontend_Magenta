import { Component, Input } from '@angular/core';

const RESULTS = {
  recibido: { icon: 'bi-check-circle', title: '¡Gracias por su pago!', text: 'Mercado Pago lo recibió y le enviará el comprobante a su correo. El técnico ya puede verlo.' },
  'en-proceso': { icon: 'bi-hourglass-split', title: 'Su pago está en proceso', text: 'Mercado Pago lo está confirmando. Si eligió pagar en efectivo, use el recibo que le entregó Mercado Pago. No pague dos veces.' },
  'no-aprobado': { icon: 'bi-x-circle', title: 'El pago no se completó', text: 'No se le cobró nada. Puede intentar de nuevo con el mismo código o enlace que le dio el técnico.' },
};

/** A dónde vuelve el cliente después de pagar en Mercado Pago. No confirma nada: el pago se verifica en el servidor. */
@Component({
  selector: 'mg-payment-result',
  standalone: true,
  template: `
    <div class="mg-page mg-report">
      <div class="mg-card mg-report-empty">
        <i class="bi {{ r.icon }}" aria-hidden="true"></i>
        <h1>{{ r.title }}</h1>
        <p>{{ r.text }}</p>
        <p class="mg-small mg-muted">Ya puede cerrar esta ventana.</p>
      </div>
      <p class="mg-small mg-muted mg-report-foot">Magenta, la app de mantenimiento de CycloNet.</p>
    </div>
  `,
})
export class PaymentResultPage {
  r = RESULTS['en-proceso'];
  @Input() set resultado(v: string) {
    this.r = RESULTS[v as keyof typeof RESULTS] ?? RESULTS['en-proceso'];
  }
}
