import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/errors';
import { CopPipe, FechaPipe, whatsappLink } from '../core/format';
import { PublicCollectionAccount } from '../core/models';
import { LoadingComponent } from '../shared/ui';

/**
 * Cuenta de cobro para el cliente del técnico: pública, por enlace. Siempre en
 * tema claro; "Descargar PDF" usa la impresión del navegador, como el informe.
 */
@Component({
  selector: 'mg-public-collection',
  standalone: true,
  imports: [CopPipe, FechaPipe, LoadingComponent],
  template: `
    <div class="mg-page mg-report">
      @if (loading()) { <mg-loading text="Cargando la cuenta de cobro…" /> }
      @if (failure(); as f) {
        <div class="mg-card mg-report-empty">
          <i class="bi bi-file-earmark-x" aria-hidden="true"></i>
          <h1>No pudimos abrir la cuenta de cobro</h1>
          <p>{{ f }}</p>
        </div>
      }
      @if (data(); as a) {
        <div class="mg-actions mg-no-print" style="margin:0 0 1rem">
          <button type="button" class="mg-btn" (click)="print()"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>Descargar PDF</button>
          @if (whatsapp(); as wa) {
            <a class="mg-btn mg-btn-sec" [href]="wa" target="_blank" rel="noopener noreferrer"><i class="bi bi-whatsapp" aria-hidden="true"></i>Escribirle</a>
          }
        </div>
        <article class="mg-card doc">
          <p class="right">{{ a.issuer.city ? a.issuer.city + ', ' : '' }}{{ a.issuedAt | fecha }}</p>
          <h1>Cuenta de cobro N.º {{ a.number }}</h1>
          @if (a.status === 'PAID') {
            <p class="center"><span class="mg-badge mg-badge-ok"><i class="bi bi-check-circle" aria-hidden="true"></i>Pagada el {{ a.paidAt | fecha }}</span></p>
          }
          <p class="center"><strong>{{ a.client.name }}</strong>
            @if (a.client.document) { <br />C.C. / NIT {{ a.client.document }} }
            @if (a.client.address) { <br />{{ a.client.address }} }</p>
          <p class="center label">Debe a</p>
          <p class="center"><strong>{{ a.issuer.name }}</strong><br />{{ a.issuer.documentType }} {{ a.issuer.document }}</p>
          <p class="center label">La suma de</p>
          <p class="center amount">{{ a.amount | cop }}</p>
          <p class="center">{{ a.amountInWords }}</p>
          <h2>Por concepto de</h2>
          <p class="mg-pre">{{ a.concept }}</p>
          @if (a.dueAt) { <p><strong>Pagar antes de:</strong> {{ a.dueAt | fecha }}</p> }
          @if (a.paymentInfo) { <h2>Datos para el pago</h2><p class="mg-pre">{{ a.paymentInfo }}</p> }
          @if (a.notVatResponsible) { <p class="mg-small">No soy responsable de IVA ni estoy obligado a expedir factura de venta.</p> }
          <div class="sign" [class.signed]="a.issuer.signatureUrl">
            @if (a.issuer.signatureUrl; as firma) { <img [src]="firma" [alt]="'Firma de ' + a.issuer.name" /> }
            <div class="line"></div>
            <strong>{{ a.issuer.name }}</strong><br />{{ a.issuer.documentType }} {{ a.issuer.document }}
            @if (a.issuer.phone) { <br />{{ a.issuer.phone }} }
            @if (a.issuer.email) { <br />{{ a.issuer.email }} }
            @if (a.issuer.address) { <br />{{ a.issuer.address }} }
          </div>
        </article>
        <p class="mg-small mg-muted mg-no-print">Para el PDF, elija <strong>Guardar como PDF</strong> en la ventana de impresión. Este enlace funciona hasta el {{ a.expiresAt | fecha }}.
          Antes de pagar, confirme los datos con el técnico.</p>
        <p class="mg-small mg-muted mg-report-foot">Hecha con Magenta, la app de mantenimiento de CycloNet. Este documento no es una factura electrónica.</p>
      }
    </div>
  `,
  styles: [`
    .doc { padding: 1.5rem; }
    .doc h1 { text-align: center; font-size: 1.4rem; margin: 1rem 0; }
    .doc h2 { font-size: 1rem; margin: 1.25rem 0 .25rem; }
    .doc p { margin: .5rem 0; overflow-wrap: anywhere; }
    .right { text-align: right; }
    .center { text-align: center; }
    .label { margin-top: 1rem !important; text-transform: uppercase; font-size: .85rem; letter-spacing: .06em; color: var(--mg-gris); }
    .amount { font: 700 1.75rem var(--mg-font-ui); }
    .sign { margin-top: 3.5rem; max-width: 20rem; overflow-wrap: anywhere; break-inside: avoid; }
    .signed { margin-top: 1.5rem; }
    .sign img { display: block; max-width: 100%; max-height: 7rem; }
    .line { border-top: 1px solid currentColor; margin-bottom: .5rem; }
  `],
})
export class PublicCollectionPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private meta = inject(Meta);

  @Input() token = '';

  readonly data = signal<PublicCollectionAccount | null>(null);
  readonly loading = signal(true);
  readonly failure = signal<string | null>(null);
  readonly whatsapp = computed(() => whatsappLink(this.data()?.issuer.phone));
  private themeBefore: string | null = null;

  async ngOnInit() {
    // Enlace privado: que no lo indexen ni viaje en el Referer.
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    this.meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    this.themeBefore = document.documentElement.getAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme');
    try {
      this.data.set(await firstValueFrom(this.api.publicCollection(this.token)));
    } catch (err) {
      this.failure.set(
        err instanceof HttpErrorResponse && err.status === 404
          ? 'Esta cuenta de cobro no existe. Pídale al técnico el enlace de nuevo.'
          : errorMessage(err, 'Revise su conexión e intente de nuevo.'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy() {
    if (this.themeBefore) document.documentElement.setAttribute('data-theme', this.themeBefore);
    this.meta.removeTag('name="robots"');
    this.meta.removeTag('name="referrer"');
  }

  print() {
    print();
  }
}
