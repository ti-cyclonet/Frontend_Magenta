import { ApplicationConfig, LOCALE_ID, isDevMode, provideZoneChangeDetection } from '@angular/core';
import { provideServiceWorker } from '@angular/service-worker';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling, withNavigationErrorHandler } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeEsCo from '@angular/common/locales/es-CO';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth.interceptor';
import { offlineInterceptor } from './core/offline/offline.interceptor';
import { isStaleBuildError, reloadForNewVersion } from './core/stale-build';

registerLocaleData(localeEsCo);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      withComponentInputBinding(),
      withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      // Tras un despliegue, una pestaña vieja no encuentra sus archivos: se recarga en el destino.
      withNavigationErrorHandler((e) => {
        if (isStaleBuildError(e.error)) reloadForNewVersion(e.url);
      }),
    ),
    // Primero el de sin conexión: guarda las lecturas y responde con ellas si no hay señal.
    provideHttpClient(withFetch(), withInterceptors([offlineInterceptor, authInterceptor])),
    { provide: LOCALE_ID, useValue: 'es-CO' },
    // PWA: instalable y con la app guardada en el teléfono. Solo en producción
    // (en `ng serve` el service worker estorba la recarga en caliente).
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
};
