import { Injectable, NgZone, inject, signal } from '@angular/core';

/** Cada cuánto se vuelven a leer las listas con la app abierta y a la vista. */
const EVERY_MS = 60_000;

/**
 * Pulso para refrescar las listas (Agenda, Inicio, Órdenes) sin recargar la
 * página: las órdenes que llegan de Shotra o se crean en otro equipo
 * aparecen solas. Late cada minuto mientras la app está a la vista y al
 * volver a ella (otra pestaña, otra app del teléfono) o al recuperar la señal.
 */
@Injectable({ providedIn: 'root' })
export class RefreshService {
  private zone = inject(NgZone);
  readonly tick = signal(0);

  constructor() {
    if (typeof document === 'undefined') return;
    const beat = () => {
      if (document.visibilityState === 'visible') this.zone.run(() => this.tick.update((n) => n + 1));
    };
    // Fuera de la zona: el intervalo no frena la estabilidad de la app (service worker).
    this.zone.runOutsideAngular(() => {
      setInterval(beat, EVERY_MS);
      document.addEventListener('visibilitychange', beat);
      addEventListener('online', beat);
    });
  }
}
