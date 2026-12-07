import { Component, OnInit, inject, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthError, AuthService } from '../core/auth.service';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent } from '../shared/ui';
import { readAuthState } from './nav-state';

/** Mismos códigos que guardan Shotra e InOut en Authoriza (document_types, sexo, estado civil). */
const DOC_TYPES = [
  { key: 'CC', label: 'Cédula de ciudadanía' },
  { key: 'CE', label: 'Cédula de extranjería' },
  { key: 'PP', label: 'Pasaporte' },
  { key: 'NIT', label: 'NIT' },
];
const GENDERS = [
  { key: 'M', label: 'Masculino' },
  { key: 'F', label: 'Femenino' },
  { key: 'O', label: 'Otro' },
];
const CIVIL_STATUSES = [
  { key: 'S', label: 'Soltero(a)' },
  { key: 'C', label: 'Casado(a)' },
  { key: 'U', label: 'Unión libre' },
  { key: 'D', label: 'Divorciado(a)' },
  { key: 'V', label: 'Viudo(a)' },
];

/** Edad cumplida hoy para una fecha AAAA-MM-DD (NaN si no es válida). */
function ageFrom(birthdate: string): number {
  const b = new Date(`${birthdate}T00:00:00`);
  if (isNaN(b.getTime())) return NaN;
  const now = new Date();
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
  return age;
}

const adult = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '');
  if (!v) return null;
  const age = ageFrom(v);
  if (isNaN(age) || age > 110) return { date: true };
  return age < 18 ? { underage: true } : null;
};

const passwordsMatch = (g: AbstractControl): ValidationErrors | null =>
  g.get('password')?.value === g.get('confirm')?.value ? null : { mismatch: true };

const strongPassword = (c: AbstractControl): ValidationErrors | null => {
  const v = String(c.value || '');
  return v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v) ? null : { weak: true };
};

/**
 * Registro del técnico en Authoriza (acceso base a Magenta, sin paquete) y
 * verificación del correo con el código de 6 dígitos. Authoriza le crea el
 * contrato de uso y el rol tecnicoMagenta al verificar.
 */
@Component({
  selector: 'mg-register',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, LogoComponent, ErrorComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand"><mg-logo [height]="52" /></div>

        @if (step() === 'form') {
          <h1>Cree su cuenta</h1>
          <p class="mg-muted">Organice sus órdenes de trabajo, clientes y equipos desde el celular.</p>

          <form class="mg-form" [formGroup]="form" (ngSubmit)="submit()" novalidate>
            <div class="mg-row">
              <div class="mg-field">
                <label for="firstName">Primer nombre</label>
                <input id="firstName" class="mg-input" formControlName="firstName" autocomplete="given-name" />
              </div>
              <div class="mg-field">
                <label for="secondName">Segundo nombre <span class="mg-muted">(opcional)</span></label>
                <input id="secondName" class="mg-input" formControlName="secondName" autocomplete="additional-name" />
              </div>
            </div>
            <div class="mg-row">
              <div class="mg-field">
                <label for="firstSurname">Primer apellido</label>
                <input id="firstSurname" class="mg-input" formControlName="firstSurname" autocomplete="family-name" />
              </div>
              <div class="mg-field">
                <label for="secondSurname">Segundo apellido <span class="mg-muted">(opcional)</span></label>
                <input id="secondSurname" class="mg-input" formControlName="secondSurname" />
              </div>
            </div>
            <div class="mg-row">
              <div class="mg-field">
                <label for="documentType">Tipo de documento</label>
                <select id="documentType" class="mg-select" formControlName="documentType">
                  @for (o of docTypes; track o.key) { <option [value]="o.key">{{ o.label }}</option> }
                </select>
              </div>
              <div class="mg-field">
                <label for="documentNumber">Número de documento</label>
                <input id="documentNumber" class="mg-input" formControlName="documentNumber" autocapitalize="characters"
                       [attr.inputmode]="form.value.documentType === 'PP' ? 'text' : 'numeric'" />
              </div>
            </div>
            <div class="mg-row">
              <div class="mg-field">
                <label for="birthdate">Fecha de nacimiento</label>
                <input id="birthdate" class="mg-input" type="date" formControlName="birthdate" autocomplete="bday"
                       [max]="maxBirthdate" aria-describedby="birthdate-hint" />
                <span id="birthdate-hint" class="mg-hint">Debe ser mayor de 18 años.</span>
              </div>
              <div class="mg-field">
                <label for="phone">Celular</label>
                <input id="phone" class="mg-input" type="tel" inputmode="tel" formControlName="phone" autocomplete="tel" />
              </div>
            </div>
            <div class="mg-row">
              <div class="mg-field">
                <label for="gender">Sexo</label>
                <select id="gender" class="mg-select" formControlName="gender">
                  <option value="" disabled>Seleccione…</option>
                  @for (o of genders; track o.key) { <option [value]="o.key">{{ o.label }}</option> }
                </select>
              </div>
              <div class="mg-field">
                <label for="civilStatus">Estado civil</label>
                <select id="civilStatus" class="mg-select" formControlName="civilStatus">
                  <option value="" disabled>Seleccione…</option>
                  @for (o of civilStatuses; track o.key) { <option [value]="o.key">{{ o.label }}</option> }
                </select>
              </div>
            </div>
            <div class="mg-field">
              <label for="email">Correo</label>
              <input id="email" class="mg-input" type="email" inputmode="email" autocapitalize="off" spellcheck="false"
                     formControlName="email" autocomplete="email" />
            </div>
            <div class="mg-field">
              <label for="password">Contraseña</label>
              <div class="mg-pass">
                <input id="password" class="mg-input" [type]="show() ? 'text' : 'password'" formControlName="password"
                       autocomplete="new-password" aria-describedby="password-hint" />
                <button type="button" class="mg-icon-btn" [attr.aria-label]="show() ? 'Ocultar contraseña' : 'Mostrar contraseña'"
                        (click)="show.set(!show())">
                  <i class="bi" [class.bi-eye]="!show()" [class.bi-eye-slash]="show()" aria-hidden="true"></i>
                </button>
              </div>
              <span id="password-hint" class="mg-hint">Mínimo 8 caracteres, con letras y números.</span>
            </div>
            <div class="mg-field">
              <label for="confirm">Confirme la contraseña</label>
              <input id="confirm" class="mg-input" [type]="show() ? 'text' : 'password'" formControlName="confirm"
                     autocomplete="new-password" />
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
            @if (accountExists()) {
              <a class="mg-btn mg-btn-sec" routerLink="/activar" [state]="{ correo: form.value.email }">
                <i class="bi bi-plus-circle" aria-hidden="true"></i>Activar Magenta en mi cuenta</a>
            }

            <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
              {{ busy() ? 'Creando su cuenta…' : 'Crear cuenta' }}
            </button>
          </form>
          <div class="mg-auth-foot"><p>¿Ya tiene cuenta? <a routerLink="/ingresar">Ingrese</a></p></div>
        } @else {
          <h1>Verifique su correo</h1>
          <p>Le enviamos un código de 6 dígitos a <strong>{{ email() }}</strong>. Escríbalo aquí o abra el enlace del correo.</p>
          @if (info()) {
            <div class="mg-alert mg-alert-ok" role="status"><i class="bi bi-envelope-check" aria-hidden="true"></i><span>{{ info() }}</span></div>
          }
          <form class="mg-form" (submit)="$event.preventDefault(); verify()" novalidate>
            <div class="mg-field">
              <label for="code">Código</label>
              <input id="code" name="code" class="mg-input mg-num" inputmode="numeric" autocomplete="one-time-code"
                     maxlength="6" [value]="code()" (input)="code.set($any($event.target).value)" />
            </div>
            <mg-error [message]="error()" />
            <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
              {{ busy() ? 'Verificando…' : 'Verificar' }}
            </button>
          </form>
          <div class="mg-auth-foot">
            @if (canResend()) {
              <p><button type="button" class="mg-btn mg-btn-ghost" [disabled]="busy()" (click)="submit(true)">Enviar otro código</button></p>
            }
            <p class="mg-small mg-muted">¿No le llegó? Revise la carpeta de correo no deseado.</p>
            <p><a routerLink="/ingresar">Volver a ingresar</a></p>
          </div>
        }
      </div>
    </div>
  `,
})
export class RegisterPage implements OnInit {
  private auth = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);


  readonly docTypes = DOC_TYPES;
  readonly genders = GENDERS;
  readonly civilStatuses = CIVIL_STATUSES;
  /** Hoy hace 18 años: tope del calendario de la fecha de nacimiento. */
  readonly maxBirthdate = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();

  readonly form = this.fb.nonNullable.group(
    {
      firstName: ['', [Validators.required, Validators.maxLength(60)]],
      secondName: ['', [Validators.maxLength(60)]],
      firstSurname: ['', [Validators.required, Validators.maxLength(60)]],
      secondSurname: ['', [Validators.maxLength(60)]],
      documentType: ['CC', Validators.required],
      documentNumber: ['', [Validators.required, Validators.pattern(/^[A-Za-z0-9-]{4,20}$/)]],
      birthdate: ['', [Validators.required, adult]],
      phone: ['', [Validators.required, Validators.pattern(/^[\d\s+()-]{7,20}$/)]],
      gender: ['', Validators.required],
      civilStatus: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, strongPassword]],
      confirm: ['', Validators.required],
      acceptTerms: [false, Validators.requiredTrue],
      acceptHabeasData: [false, Validators.requiredTrue],
    },
    { validators: passwordsMatch },
  );
  readonly step = signal<'form' | 'code'>('form');
  readonly busy = signal(false);
  readonly show = signal(false);
  readonly error = signal<string | null>(null);
  readonly info = signal<string | null>(null);
  readonly accountExists = signal(false);
  readonly email = signal('');
  readonly code = signal('');
  /** Reenviar el código vuelve a enviar el registro: solo si se llenó en esta pantalla. */
  readonly canResend = signal(false);

  ngOnInit() {
    // Desde el login, cuando la cuenta aún no está verificada.
    const st = history.state as { verificar?: boolean } | null;
    const correo = readAuthState().correo;
    if (st?.verificar && correo) {
      this.email.set(correo);
      this.step.set('code');
    }
  }

  async submit(resend = false) {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.firstProblem());
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.accountExists.set(false);
    try {
      const v = this.form.getRawValue();
      const res = await this.auth.register({
        email: v.email,
        password: v.password,
        firstName: v.firstName.trim(),
        secondName: v.secondName.trim() || undefined,
        firstSurname: v.firstSurname.trim(),
        secondSurname: v.secondSurname.trim() || undefined,
        documentType: v.documentType,
        documentNumber: v.documentNumber.trim().toUpperCase(),
        birthdate: v.birthdate,
        gender: v.gender,
        civilStatus: v.civilStatus,
        phone: v.phone.trim(),
      });
      if (!res.verificationRequired) {
        // Cuenta CycloNet ya verificada: Authoriza le habilitó Magenta.
        await this.router.navigate(['/ingresar'], { state: { correo: v.email, aviso: 'activada' } });
        return;
      }
      this.email.set(v.email.trim().toLowerCase());
      this.canResend.set(true);
      this.info.set(resend ? 'Le enviamos un código nuevo.' : null);
      this.step.set('code');
    } catch (err) {
      const e = err instanceof AuthError ? err : new AuthError('No se pudo crear la cuenta.');
      this.error.set(e.message);
      this.accountExists.set(e.code === 'ACCOUNT_EXISTS');
    } finally {
      this.busy.set(false);
    }
  }

  async verify() {
    const code = this.code().trim();
    if (!/^\d{6}$/.test(code)) {
      this.error.set('El código tiene 6 dígitos.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.verify(this.email(), code);
      await this.router.navigate(['/ingresar'], { state: { correo: this.email(), aviso: 'verificada' } });
    } catch (err) {
      this.error.set(err instanceof AuthError ? err.message : 'No se pudo verificar el código.');
    } finally {
      this.busy.set(false);
    }
  }

  private firstProblem(): string {
    const c = this.form.controls;
    if (c.firstName.invalid || c.firstSurname.invalid) return 'Escriba su primer nombre y su primer apellido.';
    if (c.documentNumber.invalid) {
      return c.documentNumber.value.trim() ? 'Revise el número de documento: solo letras, números y guion.' : 'Escriba su número de documento.';
    }
    if (c.birthdate.hasError('underage')) return 'Para usar Magenta debe ser mayor de 18 años.';
    if (c.birthdate.invalid) return 'Escriba una fecha de nacimiento válida.';
    if (c.phone.invalid) return 'Escriba un número de celular válido.';
    if (c.gender.invalid || c.civilStatus.invalid) return 'Seleccione su sexo y su estado civil.';
    if (c.email.invalid) return 'Escriba un correo válido.';
    if (c.password.invalid) return 'La contraseña necesita mínimo 8 caracteres, con letras y números.';
    if (c.confirm.invalid || this.form.hasError('mismatch')) return 'Las contraseñas no coinciden.';
    if (c.acceptTerms.invalid || c.acceptHabeasData.invalid) {
      return 'Para crear la cuenta debe aceptar los términos y autorizar el tratamiento de datos.';
    }
    return 'Revise los datos del formulario.';
  }
}
