import { HttpErrorResponse } from '@angular/common/http';

/**
 * Sin respuesta del backend: sin señal (status 0), el service worker sin red
 * (504) o nginx con el backend caído o reiniciando (502-504). Un 503 del
 * backend trae su propio mensaje y no cuenta.
 */
export function isNetworkError(err: unknown): boolean {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return true;
    return [502, 503, 504].includes(err.status) && !err.error?.message;
  }
  return err instanceof Error && err.name === 'TimeoutError';
}
