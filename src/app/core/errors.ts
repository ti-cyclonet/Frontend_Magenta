import { HttpErrorResponse } from '@angular/common/http';
import { serverMessage } from './auth.service';
import { isNetworkError } from './offline/net';

/**
 * Mensaje para la persona: qué pasó y qué hacer (marca, sección 2). Los
 * mensajes del backend de Magenta ya vienen en español.
 */
export function errorMessage(err: unknown, fallback = 'No se pudo completar la acción. Intente de nuevo.'): string {
  if (!(err instanceof HttpErrorResponse)) return fallback;
  if (isNetworkError(err)) return 'No hay conexión. Revise su señal e intente de nuevo; no se perdió lo que escribió.';
  if (err.status === 401) return 'Su sesión terminó. Ingrese de nuevo.';
  if (err.status === 403) return serverMessage(err) || 'No tiene permiso para esta acción.';
  if (err.status === 404) return serverMessage(err) || 'No encontramos ese registro.';
  if (err.status === 413) return 'El archivo es demasiado grande. Intente con una foto más liviana.';
  if (err.status === 503) return serverMessage(err) || 'El servicio no está disponible. Intente más tarde.';
  if (err.status >= 500) return 'El servidor tuvo un problema. Intente de nuevo en unos minutos.';
  return serverMessage(err) || fallback;
}
