import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, catchError, defer, from, of, switchMap, tap, throwError, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { OfflineService, isNetworkError } from './offline.service';

/** Con señal débil, una lectura que no responde en este tiempo se toma de lo guardado. */
const GET_TIMEOUT_MS = 15_000;
/** Detalle de una orden, cliente o equipo: con cambios en cola se lee lo guardado. */
const DETAIL = /\/(?:work-orders|clients|equipment)\/([0-9a-f-]{36})$/i;

/**
 * Lecturas del backend de Magenta: cada respuesta se guarda en el teléfono y,
 * sin señal, se responde con lo guardado. Una orden con cambios sin enviar se
 * lee de lo guardado (ya trae esos cambios) mientras la cola se envía.
 */
export const offlineInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);
  // Lo público, los repuestos y el cobro en línea: un precio o un pago guardado engaña.
  if (req.url.startsWith(`${environment.apiUrl}/public/`) || /\/(parts(\/\w+)?|part-orders|online-charge|online-payments(\/\w+)?)$/.test(req.url)) return next(req);
  const off = inject(OfflineService);

  if (req.method !== 'GET') {
    return next(req).pipe(
      tap({ next: (ev) => ev instanceof HttpResponse && off.markOnline() }),
    );
  }

  const url = req.urlWithParams;
  const cached = (): Observable<HttpEvent<unknown> | null> =>
    from(off.readCache(url)).pipe(
      switchMap((body) => of(body === undefined ? null : new HttpResponse({ status: 200, body, url, statusText: 'OFFLINE' }))),
    );

  // Agenda de un periodo nunca abierto con señal: lo que haya guardado en ese rango.
  const agenda = (): Observable<HttpEvent<unknown> | null> =>
    req.url === `${environment.apiUrl}/work-orders`
      ? from(off.agendaFromCache(url)).pipe(switchMap((body) => of(body ? new HttpResponse({ status: 200, body, url, statusText: 'OFFLINE' }) : null)))
      : of(null);

  const network = next(req).pipe(
    timeout({ first: GET_TIMEOUT_MS }),
    tap((ev) => {
      if (ev instanceof HttpResponse) {
        off.markOnline();
        void off.writeCache(url, ev.body);
      }
    }),
    catchError((err) => {
      // Ya no existe o ya no le toca (se la reasignaron): no se deja copia en el teléfono.
      if (err instanceof HttpErrorResponse && err.status === 404 && DETAIL.test(req.url)) void off.forget(url);
      if (!isNetworkError(err)) return throwError(() => err);
      off.markOffline();
      const fail = err instanceof HttpErrorResponse ? err : new HttpErrorResponse({ status: 0, url });
      return cached().pipe(
        switchMap((res) => (res ? of(res) : agenda())),
        switchMap((res) => (res ? of(res) : throwError(() => fail))),
      );
    }),
  );

  const woId = DETAIL.exec(req.url)?.[1];
  return defer(() => (woId && off.hasPending(woId) ? cached() : of(null))).pipe(
    switchMap((res) => {
      if (!res) return network;
      off.scheduleDrain(0);
      return of(res);
    }),
  );
};
