import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, switchMap, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { AVATAR_URL } from './avatar.store';
import { isNetworkError } from './offline/offline.service';

/** Antes de que venza (o si ya venció hace poco) se renueva el token. */
const RENEW_BEFORE_S = 120;

/**
 * Solo las peticiones al backend de Magenta (y la foto de perfil) llevan el token. Si está por
 * vencer se renueva antes; si el backend responde 401, se renueva una vez y
 * se reintenta. Si Authoriza no lo renueva (sesión al máximo, cuenta
 * suspendida), se cierra la sesión.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Además del backend, la foto de perfil central de Authoriza (/users/me/avatar).
  if (!req.url.startsWith(environment.apiUrl) && req.url !== AVATAR_URL) return next(req);
  // El informe para el cliente es público: sin token, y sin cerrar la sesión si algo falla.
  if (req.url.startsWith(`${environment.apiUrl}/public/`)) return next(req);
  const auth = inject(AuthService);
  if (!auth.token()) return next(req);

  const withToken = (r: HttpRequest<unknown>) =>
    r.clone({ setHeaders: { Authorization: `Bearer ${auth.token()}` } });

  const renewThen = () =>
    auth.renew().pipe(
      catchError((err) => {
        // Sin señal no se cierra la sesión: se renueva al volver (y la cola espera).
        if (!isNetworkError(err)) auth.logout('expired');
        return throwError(() => err);
      }),
      switchMap(() => next(withToken(req))),
    );

  const first$ = auth.secondsLeft() < RENEW_BEFORE_S ? renewThen() : next(withToken(req));
  let retried = auth.secondsLeft() < RENEW_BEFORE_S;

  return first$.pipe(
    catchError((err) => {
      if (err instanceof HttpErrorResponse && err.status === 401 && !retried) {
        retried = true;
        return renewThen();
      }
      return throwError(() => err);
    }),
  );
};
