import { Component, Input, OnInit, ViewChild, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { DOCUMENT_TYPE, entries } from '../../core/labels';
import { SignaturePadComponent } from '../../shared/signature-pad.component';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

/**
 * Datos del técnico para sus cuentas de cobro. Si llega desde una orden
 * (?orden=id), al guardar vuelve a hacer esa cuenta.
 */
@Component({
  selector: 'mg-issuer',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, SignaturePadComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" [routerLink]="back()" aria-label="Volver"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Sus datos para cobrar</h1>
      </div>
      <p class="mg-muted" style="margin-top:0">Van en las cuentas de cobro que envía a sus clientes. Las que ya envió no cambian.</p>

      @if (loading()) { <mg-loading /> } @else {
        <form class="mg-card mg-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="mg-field">
            <label for="legalName">Nombre completo o razón social</label>
            <input id="legalName" class="mg-input" formControlName="legalName" maxlength="160" autocomplete="name" />
            <span class="mg-hint">Como aparece en su cédula o RUT.</span>
          </div>
          <div class="mg-row">
            <div class="mg-field">
              <label for="documentType">Documento</label>
              <select id="documentType" class="mg-select" formControlName="documentType">
                @for (d of types; track d[0]) { <option [value]="d[0]">{{ d[1] }}</option> }
              </select>
            </div>
            <div class="mg-field">
              <label for="documentNumber">Número</label>
              <input id="documentNumber" class="mg-input" formControlName="documentNumber" maxlength="25" />
            </div>
          </div>
          <div class="mg-field">
            <label for="billingAddress">Dirección <span class="mg-muted">(opcional)</span></label>
            <input id="billingAddress" class="mg-input" formControlName="billingAddress" maxlength="240" autocomplete="street-address" />
          </div>
          <div class="mg-field">
            <label for="paymentInfo">¿A dónde le pagan?</label>
            <textarea id="paymentInfo" class="mg-textarea" formControlName="paymentInfo" maxlength="500" placeholder="Nequi 310 456 7890&#10;Bancolombia ahorros 123-456789-00"></textarea>
            <span class="mg-hint">Lo verá quien tenga el enlace de la cuenta de cobro. Nunca escriba claves.</span>
          </div>
          <label class="mg-check">
            <input type="checkbox" formControlName="notVatResponsible" />
            <span>No soy responsable de IVA ni estoy obligado a facturar</span>
          </label>
          <span class="mg-hint mg-small mg-muted">Agrega esa nota a la cuenta. Márquelo solo si es su caso; está en su RUT o se lo confirma su contador.</span>
          <div class="mg-field">
            <span class="mg-label">Su firma <span class="mg-muted">(opcional)</span></span>
            @if (signatureUrl() && !resign()) {
              <img class="mg-signature" [src]="signatureUrl()" alt="Su firma" />
              <div class="mg-actions">
                <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" [disabled]="busy()" (click)="resign.set(true)"><i class="bi bi-pen" aria-hidden="true"></i>Cambiar firma</button>
                <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="removeSignature()"><i class="bi bi-trash" aria-hidden="true"></i>Quitar</button>
              </div>
            } @else {
              <mg-signature-pad label="Recuadro para su firma. Firme con el dedo." hint="Firme una vez: saldrá en las cuentas que haga desde ahora." />
              @if (signatureUrl()) {
                <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="resign.set(false)">Dejar la firma que tengo</button>
              }
            }
            <span class="mg-hint">La verá quien tenga el enlace de la cuenta de cobro.</span>
          </div>
          <div class="mg-field">
            <label for="nextNumber">Próximo número</label>
            <input id="nextNumber" class="mg-input" type="number" inputmode="numeric" min="1" formControlName="nextNumber" />
            <span class="mg-hint">Si ya lleva un consecutivo, escriba el que sigue. Después sube solo.</span>
          </div>
          <mg-error [message]="error()" />
          @if (saved()) {
            <div class="mg-alert mg-alert-ok" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i><span>Guardamos sus datos.</span></div>
          }
          <button type="submit" class="mg-btn" [disabled]="busy()">{{ busy() ? 'Guardando…' : orden ? 'Guardar y seguir' : 'Guardar' }}</button>
        </form>
      }
    </div>
  `,
})
export class IssuerPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  /** Orden desde la que llegó (?orden=…). */
  @Input() orden?: string;

  readonly types = entries(DOCUMENT_TYPE);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly saved = signal(false);
  readonly error = signal<string | null>(null);
  readonly signatureUrl = signal<string | null>(null);
  /** Está haciendo una firma nueva en vez de la guardada. */
  readonly resign = signal(false);
  @ViewChild(SignaturePadComponent) private pad?: SignaturePadComponent;
  private loadedNumber = 1;

  readonly form = this.fb.nonNullable.group({
    legalName: ['', [Validators.required, Validators.minLength(3)]],
    documentType: ['CC'],
    documentNumber: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9][A-Za-z0-9.\- ]{3,24}$/)]],
    billingAddress: [''],
    paymentInfo: [''],
    notVatResponsible: [false],
    nextNumber: [1, [Validators.required, Validators.min(1), Validators.max(9_999_999), Validators.pattern(/^\d+$/)]],
  });

  back() {
    return this.orden ? ['/ordenes', this.orden, 'cobro'] : ['/cuenta'];
  }

  ngOnInit() {
    this.api.issuer().subscribe({
      next: (i) => {
        this.loadedNumber = i.nextNumber;
        this.signatureUrl.set(i.signatureUrl);
        this.form.setValue({
          legalName: i.legalName ?? '', documentType: i.documentType ?? 'CC', documentNumber: i.documentNumber ?? '',
          billingAddress: i.billingAddress ?? '', paymentInfo: i.paymentInfo ?? '', notVatResponsible: i.notVatResponsible, nextNumber: i.nextNumber,
        });
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar sus datos.'));
        this.loading.set(false);
      },
    });
  }

  async save() {
    this.saved.set(false);
    const c = this.form.controls;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        c.legalName.invalid ? 'Escriba su nombre completo o razón social.'
          : c.documentNumber.invalid ? 'Revise el número de su documento.'
            : 'El próximo número debe ser un entero mayor que cero.',
      );
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      // Se toma antes de guardar: si gira el teléfono, el recuadro se borra.
      const signature = (await this.pad?.toPng()) ?? null;
      const { nextNumber, ...data } = this.form.getRawValue();
      // El consecutivo solo se envía si lo cambió: pudo avanzar en otro teléfono.
      const res = await firstValueFrom(
        this.api.saveIssuer({ ...data, ...(Number(nextNumber) !== this.loadedNumber ? { nextNumber: Number(nextNumber) } : {}) }),
      );
      this.loadedNumber = res.nextNumber;
      this.form.patchValue({ nextNumber: res.nextNumber });
      if (signature) {
        try {
          this.signatureUrl.set((await firstValueFrom(this.api.setIssuerSignature(signature))).signatureUrl);
          this.resign.set(false);
        } catch (err) {
          this.error.set(`Guardamos sus datos, pero no la firma. ${errorMessage(err, 'Intente de nuevo.')}`);
          return;
        }
      }
      if (this.orden) {
        await this.router.navigate(['/ordenes', this.orden, 'cobro']);
        return;
      }
      this.saved.set(true);
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo guardar. Intente de nuevo.'));
    } finally {
      this.busy.set(false);
    }
  }

  async removeSignature() {
    if (!confirm('¿Desea quitar su firma? Las cuentas de cobro que ya hizo la conservan.')) return;
    this.busy.set(true);
    this.error.set(null);
    this.saved.set(false);
    try {
      await firstValueFrom(this.api.removeIssuerSignature());
      this.signatureUrl.set(null);
      this.resign.set(false);
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo quitar la firma. Intente de nuevo.'));
    } finally {
      this.busy.set(false);
    }
  }
}
