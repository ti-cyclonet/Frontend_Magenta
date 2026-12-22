import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService, ContractChoice } from '../core/auth.service';
import { pendingInvitation } from '../core/pending-invitation';
import { ProfileStore } from '../core/profile.store';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent } from '../shared/ui';
import { AVISOS, readAuthState } from './nav-state';

@Component({
  selector: 'mg-login',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LogoComponent, ErrorComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand">
          <mg-logo [height]="64" />
          <p class="mg-tagline">Maintenance General Tasks</p>
        </div>

        @if (motivo === 'expired') {
          <div class="mg-alert mg-alert-info" role="status"><i class="bi bi-clock-history" aria-hidden="true"></i>
            <span>Su sesión terminó. Ingrese de nuevo para seguir trabajando.</span></div>
        }
        @if (aviso) {
          <div class="mg-alert mg-alert-ok" role="status"><i class="bi bi-check-circle" aria-hidden="true"></i><span>{{ aviso }}</span></div>
        }

        @if (contracts(); as list) {
          <h1>¿Con qué cuenta desea entrar?</h1>
          <p class="mg-muted">Su usuario tiene acceso a Magenta en más de una cuenta.</p>
          <ul class="mg-list">
            @for (c of list; track c.contractId) {
              <li>
                <button type="button" class="mg-item" [disabled]="busy()" (click)="choose(c)">
                  <span class="mg-item-icon"><i class="bi bi-briefcase" aria-hidden="true"></i></span>
                  <span class="mg-item-body"><span class="mg-item-title">{{ c.clientName }}</span>
                    <span class="mg-item-sub">{{ c.packageName }}</span></span>
                  <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
                </button>
              </li>
            }
          </ul>
          <mg-error [message]="error()" />
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" (click)="contracts.set(null)">Volver</button>
        } @else {
          <h1>Ingresar</h1>
          <form class="mg-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mg-field">
              <label for="email">Correo</label>
              <input id="email" class="mg-input" type="email" formControlName="email" autocomplete="username"
                     inputmode="email" autocapitalize="off" spellcheck="false" />
            </div>
            <div class="mg-field">
              <label for="password">Contraseña</label>
              <div class="mg-pass">
                <input id="password" class="mg-input" [type]="show() ? 'text' : 'password'" formControlName="password"
                       autocomplete="current-password" />
                <button type="button" class="mg-icon-btn"
                        [attr.aria-label]="show() ? 'Ocultar contraseña' : 'Mostrar contraseña'" (click)="show.set(!show())">
                  <i class="bi" [class.bi-eye]="!show()" [class.bi-eye-slash]="show()" aria-hidden="true"></i>
                </button>
              </div>
            </div>

            <mg-error [message]="error()" />
            @if (code() === 'NO_MAGENTA') {
              <a class="mg-btn mg-btn-sec" routerLink="/activar" [state]="{ correo: form.value.email }">
                <i class="bi bi-plus-circle" aria-hidden="true"></i>Activar Magenta en mi cuenta</a>
            }
            @if (code() === 'UNVERIFIED') {
              <a class="mg-btn mg-btn-sec" routerLink="/registro" [state]="{ correo: form.value.email, verificar: true }">
                <i class="bi bi-envelope-check" aria-hidden="true"></i>Verificar mi correo</a>
            }

            <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
              {{ busy() ? 'Ingresando…' : 'Ingresar' }}
            </button>
          </form>

          <div class="mg-auth-foot">
            <p><a routerLink="/recuperar" [state]="{ correo: form.value.email }">¿Olvidó su contraseña?</a></p>
            <p>¿Es nuevo en Magenta? <a routerLink="/registro">Cree su cuenta</a></p>
            <p class="mg-small mg-muted">¿Ya usa otra app de CycloNet? Ingrese con el mismo correo y contraseña.</p>
          </div>
        }
      </div>
    </div>
  `,
})
export class LoginPage implements OnInit {
  private auth = inject(AuthService);
  private profile = inject(ProfileStore);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  @Input() motivo?: string;
  @Input() volver?: string;
  aviso: string | null = null;

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]],
  });
  readonly busy = signal(false);
  readonly show = signal(false);
  readonly error = signal<string | null>(null);
  readonly code = signal<string | undefined>(undefined);
  readonly contracts = signal<ContractChoice[] | null>(null);
  private selectionToken = '';

  ngOnInit() {
    const st = readAuthState();
    if (st.correo) this.form.patchValue({ email: st.correo });
    this.aviso = st.aviso ? AVISOS[st.aviso] : null;
  }

  async submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Escriba su correo y su contraseña.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.code.set(undefined);
    try {
      const { email, password } = this.form.getRawValue();
      const res = await this.auth.login(email, password);
      if (res.kind === 'choose') {
        this.selectionToken = res.selectionToken;
        this.contracts.set(res.contracts);
      } else {
        await this.enter();
      }
    } catch (err) {
      this.fail(err);
    } finally {
      this.busy.set(false);
    }
  }

  async choose(c: ContractChoice) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.completeLogin(this.form.getRawValue().email, c.contractId, this.selectionToken);
      await this.enter();
    } catch (err) {
      this.fail(err);
    } finally {
      this.busy.set(false);
    }
  }

  private async enter() {
    this.profile.clear();
    await this.profile.load(true);
    const invitation = pendingInvitation();
    const target = this.volver && this.volver.startsWith('/') && !this.volver.startsWith('//') ? this.volver
      : invitation ? `/invitacion/${invitation}` : '/inicio';
    await this.router.navigateByUrl(target);
  }

  private fail(err: unknown) {
    const e = err instanceof AuthError ? err : new AuthError('No pudimos iniciar su sesión.');
    this.error.set(e.message);
    this.code.set(e.code);
  }
}
