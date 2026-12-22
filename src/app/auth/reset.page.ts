import { Component, Input, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../core/auth.service';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent } from '../shared/ui';

/**
 * Enlace del correo de "¿Olvidó su contraseña?". Authoriza lo arma como
 * /reset-password?token=… para todas las apps; esa ruta redirige aquí.
 */
@Component({
  selector: 'mg-reset',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LogoComponent, ErrorComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand"><mg-logo [height]="52" /></div>
        @if (!validToken() || expired()) {
          <h1>Este enlace ya no sirve</h1>
          <p class="mg-muted">Los enlaces vencen en 1 hora y sirven una sola vez. Pida uno nuevo.</p>
          <a class="mg-btn mg-btn-block" routerLink="/recuperar">Pedir otro enlace</a>
        } @else {
          <h1>Cree su contraseña nueva</h1>
          <p class="mg-muted">Servirá para Magenta y para todas las apps de CycloNet.</p>
          <form class="mg-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mg-field">
              <label for="password">Contraseña nueva</label>
              <div class="mg-pass">
                <input id="password" class="mg-input" [type]="show() ? 'text' : 'password'" formControlName="password"
                       autocomplete="new-password" aria-describedby="password-hint" />
                <button type="button" class="mg-icon-btn"
                        [attr.aria-label]="show() ? 'Ocultar contraseña' : 'Mostrar contraseña'" (click)="show.set(!show())">
                  <i class="bi" [class.bi-eye]="!show()" [class.bi-eye-slash]="show()" aria-hidden="true"></i>
                </button>
              </div>
              <span class="mg-hint" id="password-hint">Mínimo 8 caracteres, con letras y números.</span>
            </div>
            <div class="mg-field">
              <label for="confirm">Confirme la contraseña</label>
              <input id="confirm" class="mg-input" [type]="show() ? 'text' : 'password'" formControlName="confirm"
                     autocomplete="new-password" />
            </div>
            <mg-error [message]="error()" />
            <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
              {{ busy() ? 'Guardando…' : 'Guardar contraseña' }}
            </button>
          </form>
        }
        <div class="mg-auth-foot"><p><a routerLink="/ingresar">Volver a ingresar</a></p></div>
      </div>
    </div>
  `,
})
export class ResetPage {
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  /** ?token= del correo. */
  @Input() token?: string;

  readonly form = this.fb.nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(8), Validators.pattern(/^(?=.*[A-Za-z])(?=.*\d).+$/)]],
    confirm: ['', Validators.required],
  });
  readonly busy = signal(false);
  readonly show = signal(false);
  readonly expired = signal(false);
  readonly error = signal<string | null>(null);

  validToken() {
    return /^[a-f0-9]{64}$/i.test(this.token ?? '');
  }

  async submit() {
    const { password, confirm } = this.form.getRawValue();
    if (this.form.controls.password.invalid) {
      this.form.markAllAsTouched();
      this.error.set('La contraseña debe tener mínimo 8 caracteres, con letras y números.');
      return;
    }
    if (password !== confirm) {
      this.error.set('Las contraseñas no coinciden.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.resetPassword(this.token!, password);
    } catch (err) {
      this.busy.set(false);
      if (err instanceof AuthError && err.code === 'LINK_EXPIRED') this.expired.set(true);
      else this.error.set(err instanceof AuthError ? err.message : 'No pudimos guardar la contraseña. Intente de nuevo.');
      return;
    }
    // Si había una sesión abierta en este teléfono, se entra de nuevo con la contraseña nueva.
    this.auth.endSession();
    await this.router.navigate(['/ingresar'], { state: { aviso: 'clave' }, replaceUrl: true });
  }
}
