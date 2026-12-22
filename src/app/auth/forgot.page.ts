import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../core/auth.service';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent } from '../shared/ui';
import { readAuthState } from './nav-state';

/** "¿Olvidó su contraseña?": Authoriza envía al correo un enlace a /restablecer. */
@Component({
  selector: 'mg-forgot',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LogoComponent, ErrorComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand"><mg-logo [height]="52" /></div>
        @if (sentTo(); as email) {
          <h1>Revise su correo</h1>
          <p role="status">Si <strong>{{ email }}</strong> tiene una cuenta activa, le llegará un enlace para crear una contraseña nueva.
            Vence en 1 hora y sirve una sola vez.</p>
          <p class="mg-muted">¿No le llegó? Revise la carpeta de correo no deseado. También puede pedir otro después de un minuto.</p>
          <button type="button" class="mg-btn mg-btn-sec mg-btn-block" (click)="sentTo.set(null)">Pedir otro enlace</button>
        } @else {
          <h1>¿Olvidó su contraseña?</h1>
          <p class="mg-muted">Escriba el correo de su cuenta y le enviaremos un enlace para crear una nueva.</p>
          <form class="mg-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mg-field">
              <label for="email">Correo</label>
              <input id="email" class="mg-input" type="email" inputmode="email" autocapitalize="off" spellcheck="false"
                     formControlName="email" autocomplete="username" />
            </div>
            <mg-error [message]="error()" />
            <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
              {{ busy() ? 'Enviando…' : 'Enviar enlace' }}
            </button>
          </form>
        }
        <div class="mg-auth-foot">
          <p><a routerLink="/ingresar">Volver a ingresar</a></p>
          <p class="mg-small mg-muted">La contraseña es la misma en todas las apps de CycloNet.</p>
        </div>
      </div>
    </div>
  `,
})
export class ForgotPage implements OnInit {
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);

  readonly form = this.fb.nonNullable.group({ email: ['', [Validators.required, Validators.email]] });
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly sentTo = signal<string | null>(null);

  ngOnInit() {
    const correo = readAuthState().correo;
    if (correo) this.form.patchValue({ email: correo });
  }

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Escriba un correo válido.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const email = this.form.getRawValue().email.trim();
    try {
      await this.auth.forgotPassword(email);
      this.sentTo.set(email);
    } catch (err) {
      this.error.set(err instanceof AuthError ? err.message : 'No pudimos enviar el enlace. Intente de nuevo.');
    } finally {
      this.busy.set(false);
    }
  }
}
