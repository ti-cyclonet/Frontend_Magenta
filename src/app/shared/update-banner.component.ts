import { Component, DestroyRef, NgZone, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { filter } from 'rxjs';

/** Cada cuánto se busca una versión nueva con la app abierta. */
const CHECK_EVERY_MS = 30 * 60 * 1000;

/**
 * Aviso de versión nueva (PWA). El service worker guarda la versión con la que
 * se abrió la app y descarga la nueva en segundo plano; no se recarga solo para
 * no perder lo que el técnico esté llenando: avisa y él decide cuándo.
 */
@Component({
  selector: 'mg-update-banner',
  standalone: true,
  template: `
    @if (state(); as s) {
      <div class="mg-update" role="status">
        <i class="bi bi-arrow-repeat" aria-hidden="true"></i>
        <span>{{ s === 'broken' ? 'Magenta necesita recargarse para seguir funcionando.' : 'Hay una versión nueva de Magenta.' }}</span>
        <span class="mg-update-btns">
          @if (s === 'ready') {
            <button type="button" class="mg-btn mg-btn-sm mg-btn-ghost" (click)="state.set(null)">Más tarde</button>
          }
          <button type="button" class="mg-btn mg-btn-sm" (click)="reload()">{{ s === 'broken' ? 'Recargar' : 'Actualizar' }}</button>
        </span>
      </div>
    }
  `,
})
export class UpdateBannerComponent implements OnInit {
  private sw = inject(SwUpdate);
  private destroyRef = inject(DestroyRef);
  private zone = inject(NgZone);

  readonly state = signal<'ready' | 'broken' | null>(null);

  ngOnInit() {
    if (!this.sw.isEnabled) return;

    this.sw.versionUpdates
      .pipe(filter((e) => e.type === 'VERSION_READY'), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.state.set('ready'));
    this.sw.unrecoverable
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.state.set('broken'));

    // Los técnicos dejan la app abierta días enteros: se revisa al volver a ella y cada media hora.
    // Fuera de la zona de Angular: un intervalo dentro la deja "ocupada" siempre y
    // el service worker esperaría 30 s para registrarse (registerWhenStable).
    const check = () => void this.sw.checkForUpdate().catch(() => undefined);
    const onVisible = () => document.visibilityState === 'visible' && check();
    const timer = this.zone.runOutsideAngular(() => {
      document.addEventListener('visibilitychange', onVisible);
      return setInterval(check, CHECK_EVERY_MS);
    });
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    });
  }

  reload() {
    location.reload();
  }
}
