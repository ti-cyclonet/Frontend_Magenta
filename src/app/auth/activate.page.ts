import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../core/auth.service';
import { ProfileStore } from '../core/profile.store';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent } from '../shared/ui';
import { readAuthState } from './nav-state';

/** Activa Magenta en una cuenta CycloNet existente (Shotra, InOut...) y entra. */
@Component({
  selector: 'mg-activate',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LogoComponent, ErrorComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand"><mg-logo [height]="52" /></div>
        <h1>Active Magenta en su cuenta</h1>
        <p class="mg-muted">Use el correo y la contraseña con los que entra a las otras apps de CycloNet.</p>

        <form class="mg-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <div class="mg-field">
            <label for="email">Correo</label>
            <input id="email" class="mg-input" type="email" inputmode="email" autocapitalize="off" spellcheck="false"
                   formControlName="email" autocomplete="username" />
          </div>
          <div class="mg-field">
            <label for="password">Contraseña</label>
            <input id="password" class="mg-input" type="password" formControlName="password" autocomplete="current-password" />
          </div>
          <label class="mg-check" [class.is-on]="form.value.acceptTerms">
            <input type="checkbox" formControlName="acceptTerms" />
            <span>Acepto los <a routerLink="/legal/terminos" target="_blank">términos de uso de Magenta</a></span>
          </label>
          <label class="mg-check" [class.is-on]="form.value.acceptHabeasData">
            <input type="checkbox" formControlName="acceptHabeasData" />
            <span>Autorizo el <a routerLink="/legal/datos" target="_blank">tratamiento de mis datos personales</a></span>
          </label>

          <mg-error [message]="error()" />
          <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
            {{ busy() ? 'Activando…' : 'Activar y entrar' }}
          </button>
        </form>
        <div class="mg-auth-foot">
          <p><a routerLink="/recuperar" [state]="{ correo: form.value.email }">¿Olvidó su contraseña?</a></p>
          <p>¿No tiene cuenta CycloNet? <a routerLink="/registro">Cree una</a></p>
          <p><a routerLink="/ingresar">Volver a ingresar</a></p>
        </div>
      </div>
    </div>
  `,
})
export class ActivatePage implements OnInit {
  private auth = inject(AuthService);
  private profile = inject(ProfileStore);
  private router = inject(Router);
  private fb = inject(FormBuilder);


  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    acceptTerms: [false, Validators.requiredTrue],
    acceptHabeasData: [false, Validators.requiredTrue],
  });
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit() {
    const correo = readAuthState().correo;
    if (correo) this.form.patchValue({ email: correo });
  }

  async submit() {
    const c = this.form.controls;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        c.email.invalid || c.password.invalid
          ? 'Escriba su correo y su contraseña.'
          : 'Para activar Magenta debe aceptar los términos y autorizar el tratamiento de datos.',
      );
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      await this.auth.activate(email, password);
    } catch (err) {
      this.error.set(err instanceof AuthError ? err.message : 'No se pudo activar Magenta.');
      this.busy.set(false);
      return;
    }

    // Magenta ya quedó activa: lo que falle de aquí en adelante no es la activación.
    let target = '/ingresar';
    try {
      const res = await this.auth.login(email, password);
      if (res.kind === 'ok') {
        await this.profile.load(true);
        target = '/inicio';
      }
    } catch {
      /* si el ingreso automático falla, se ingresa a mano */
    }
    try {
      const ok =
        target === '/inicio'
          ? await this.router.navigateByUrl('/inicio')
          : await this.router.navigate(['/ingresar'], { state: { correo: email, aviso: 'activada' } });
      if (!ok) location.assign(target);
    } catch {
      // Versión vieja de la app tras un despliegue (ver core/stale-build.ts): se recarga en el destino.
      location.assign(target);
    }
  }
}
