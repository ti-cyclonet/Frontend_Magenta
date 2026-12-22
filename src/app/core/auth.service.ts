import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, finalize, firstValueFrom, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { LEGAL_VERSIONS } from './legal';

const TOKEN_KEY = 'mg.token';
/** Nombre que dio el técnico al registrarse: se copia a su perfil en el primer ingreso. */
const PENDING_NAME_KEY = 'mg.pendingName';

interface JwtPayload {
  sub: string;
  email?: string;
  rol?: string;
  tenantId?: string;
  image?: string;
  exp?: number;
}

export interface ContractChoice {
  contractId: string;
  clientName: string;
  packageName: string;
  targetApplication?: string;
}

export type LoginResult =
  | { kind: 'ok' }
  | { kind: 'choose'; contracts: ContractChoice[]; selectionToken: string };

/** Error de acceso con un mensaje para la persona y, si aplica, un código. */
export class AuthError extends Error {
  constructor(message: string, readonly code?: 'NO_MAGENTA' | 'ACCOUNT_EXISTS' | 'UNVERIFIED' | 'LINK_EXPIRED') {
    super(message);
  }
}

export interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  secondName?: string;
  firstSurname: string;
  secondSurname?: string;
  phone: string;
  documentType: string;
  documentNumber: string;
  /** AAAA-MM-DD; Authoriza rechaza menores de 18 años. */
  birthdate: string;
  gender: string;
  civilStatus: string;
}

/**
 * Sesión de Magenta. Authoriza emite el JWT (rol tecnicoMagenta) y el backend
 * de Magenta lo valida. El token dura 1 hora; se renueva con /auth/renew
 * (Authoriza aplica la duración máxima de la sesión).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);
  private auth = `${environment.authorizaUrl}/auth`;

  private tokenSig = signal<string | null>(this.read(TOKEN_KEY));
  readonly token = this.tokenSig.asReadonly();
  readonly payload = computed(() => decode(this.tokenSig()));
  readonly isLoggedIn = computed(() => !!this.payload());
  readonly email = computed(() => this.payload()?.email ?? '');

  private renewing$: Observable<string> | null = null;

  /** Segundos que le quedan al token (negativo si venció). */
  secondsLeft(): number {
    const exp = this.payload()?.exp;
    return exp ? exp - Date.now() / 1000 : -1;
  }

  async login(email: string, password: string): Promise<LoginResult> {
    const body = { email: email.trim().toLowerCase(), password, applicationName: environment.applicationName };
    try {
      const res = await firstValueFrom(this.http.post<any>(`${this.auth}/login`, body));
      if (res?.access_token) {
        this.setToken(res.access_token);
        return { kind: 'ok' };
      }
      if (Array.isArray(res?.contracts) && res.selectionToken) {
        return { kind: 'choose', contracts: res.contracts, selectionToken: res.selectionToken };
      }
      throw new AuthError('No pudimos iniciar su sesión. Intente de nuevo.');
    } catch (err) {
      throw toAuthError(err, 'login');
    }
  }

  async completeLogin(email: string, contractId: string, selectionToken: string): Promise<void> {
    try {
      const res = await firstValueFrom(
        this.http.post<any>(`${this.auth}/login/complete`, {
          email: email.trim().toLowerCase(),
          applicationName: environment.applicationName,
          contractId,
          selectionToken,
        }),
      );
      if (!res?.access_token) throw new AuthError('No pudimos iniciar su sesión. Intente de nuevo.');
      this.setToken(res.access_token);
    } catch (err) {
      throw toAuthError(err, 'login');
    }
  }

  async register(data: RegisterData): Promise<{ message: string; verificationRequired: boolean }> {
    try {
      const res = await firstValueFrom(
        this.http.post<any>(`${this.auth}/register-magenta`, {
          ...data,
          email: data.email.trim().toLowerCase(),
          ...consents(),
        }),
      );
      this.write(PENDING_NAME_KEY, `${data.firstName} ${data.firstSurname}`.trim());
      return { message: String(res?.message || ''), verificationRequired: !!res?.verificationRequired };
    } catch (err) {
      throw toAuthError(err, 'register');
    }
  }

  async verify(email: string, code: string): Promise<string> {
    try {
      const res = await firstValueFrom(
        this.http.post<any>(`${this.auth}/verify-magenta`, { email: email.trim().toLowerCase(), code: code.trim() }),
      );
      return String(res?.message || 'Su cuenta quedó verificada.');
    } catch (err) {
      throw toAuthError(err, 'verify');
    }
  }

  /** Activa Magenta en una cuenta CycloNet que ya existe (Shotra, InOut...). */
  async activate(email: string, password: string): Promise<string> {
    try {
      const res = await firstValueFrom(
        this.http.post<any>(`${this.auth}/activate-magenta`, {
          email: email.trim().toLowerCase(),
          password,
          ...consents(),
        }),
      );
      return String(res?.message || 'Magenta quedó activa en su cuenta.');
    } catch (err) {
      throw toAuthError(err, 'activate');
    }
  }

  /** Pide el enlace para una contraseña nueva. Authoriza responde igual exista o no la cuenta. */
  async forgotPassword(email: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post(`${this.auth}/forgot-password`, { email: email.trim().toLowerCase(), app: 'magenta' }),
      );
    } catch (err) {
      throw toAuthError(err, 'forgot');
    }
  }

  /** Fija la contraseña nueva con el token del enlace (un solo uso). */
  async resetPassword(token: string, newPassword: string): Promise<void> {
    try {
      await firstValueFrom(this.http.post(`${this.auth}/reset-password`, { token, newPassword }));
    } catch (err) {
      throw toAuthError(err, 'reset');
    }
  }

  /** Renueva el token. Una sola petición a la vez, aunque varias la pidan. */
  renew(): Observable<string> {
    if (!this.renewing$) {
      const token = this.tokenSig();
      this.renewing$ = this.http
        .post<{ access_token: string }>(`${this.auth}/renew`, {}, {
          headers: new HttpHeaders({ Authorization: `Bearer ${token}` }),
        })
        .pipe(
          map((r) => r.access_token),
          tap((t) => this.setToken(t)),
          finalize(() => (this.renewing$ = null)),
          shareReplay(1),
        );
    }
    return this.renewing$;
  }

  /** Nombre pendiente del registro (se usa una vez y se borra). */
  takePendingName(): string | null {
    const name = this.read(PENDING_NAME_KEY);
    if (name) localStorage.removeItem(PENDING_NAME_KEY);
    return name;
  }

  /** Cierra la sesión sin cambiar de pantalla. */
  endSession(): void {
    this.setToken(null);
  }

  logout(reason?: 'expired'): void {
    this.setToken(null);
    this.router.navigate(['/ingresar'], reason ? { queryParams: { motivo: reason } } : {});
  }

  private setToken(token: string | null) {
    this.tokenSig.set(token);
    if (token) this.write(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  private read(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  private write(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* almacenamiento lleno o bloqueado: la sesión sigue en memoria */
    }
  }
}

function consents() {
  return {
    acceptTerms: true,
    acceptHabeasData: true,
    termsVersion: LEGAL_VERSIONS.terms,
    habeasDataVersion: LEGAL_VERSIONS.habeasData,
  };
}

function decode(token: string | null): JwtPayload | null {
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(
      atob(part.padEnd(part.length + ((4 - (part.length % 4)) % 4), '='))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    );
    const payload = JSON.parse(json) as JwtPayload;
    return payload?.sub ? payload : null;
  } catch {
    return null;
  }
}

/** Mensaje de Nest: string, arreglo (validación) u objeto { message }. */
export function serverMessage(err: unknown): string {
  if (!(err instanceof HttpErrorResponse)) return '';
  const m = err.error?.message;
  if (Array.isArray(m)) return m.join('. ');
  if (typeof m === 'string') return m;
  if (m && typeof m.message === 'string') return m.message;
  return '';
}

/** Traduce las respuestas de Authoriza (algunas vienen en inglés) a mensajes de usted. */
function toAuthError(err: unknown, action: 'login' | 'register' | 'verify' | 'activate' | 'forgot' | 'reset'): AuthError {
  if (err instanceof AuthError) return err;
  if (!(err instanceof HttpErrorResponse)) return new AuthError('Ocurrió un error inesperado. Intente de nuevo.');
  if (err.status === 0) {
    return new AuthError('No hay conexión con el servidor. Revise su señal e intente de nuevo.');
  }
  if (err.status === 429) {
    return new AuthError('Hizo demasiados intentos. Espere unos minutos e intente de nuevo.');
  }
  const msg = serverMessage(err);
  const code = err.error?.message?.code ?? err.error?.code;
  if (action === 'login' && err.status === 401) {
    if (msg === 'UNAUTHORIZED') {
      return new AuthError('Su cuenta CycloNet todavía no tiene Magenta activa.', 'NO_MAGENTA');
    }
    if (msg === 'Incorrect credentials') return new AuthError('Correo o contraseña incorrectos.');
    if (msg.startsWith('Inactive')) {
      return new AuthError(
        'Su cuenta no está activa. Si se acaba de registrar, verifique su correo con el código que le enviamos.',
        'UNVERIFIED',
      );
    }
    if (msg.startsWith('This account type')) {
      return new AuthError('Este tipo de cuenta no puede ingresar a las aplicaciones.');
    }
    return new AuthError(msg && !/^[A-Z_]+$/.test(msg) ? msg : 'No pudimos iniciar su sesión.');
  }
  if (action === 'reset' && err.status === 400 && msg.startsWith('El enlace')) {
    return new AuthError('El enlace no es válido o ya venció. Pida uno nuevo.', 'LINK_EXPIRED');
  }
  if (code === 'ACCOUNT_EXISTS') {
    return new AuthError(msg || 'Ese correo ya tiene una cuenta CycloNet.', 'ACCOUNT_EXISTS');
  }
  if (err.status >= 500) return new AuthError('El servidor tuvo un problema. Intente de nuevo en unos minutos.');
  return new AuthError(msg || 'No se pudo completar la solicitud.');
}
