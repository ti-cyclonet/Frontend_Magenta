import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import type { Map as LMap, Marker } from 'leaflet';
import { GeoPoint, createMap, loadLeaflet, pinIcon, rememberCenter, startView } from '../core/map';
import { ErrorComponent } from './ui';

/** Seis decimales son unos 10 cm. */
const round = (n: number) => Math.round(n * 1e6) / 1e6;

/**
 * Ubicación en el mapa de un cliente o de una orden: se toca el lugar o se usa
 * la ubicación actual del teléfono (solo al pedirlo). La dirección no se le
 * envía a nadie para buscarla.
 */
@Component({
  selector: 'mg-location-field',
  standalone: true,
  imports: [ErrorComponent],
  template: `
    <div class="mg-field">
      <span class="mg-label" id="loc-label">Ubicación en el mapa <span class="mg-muted">(opcional)</span></span>
      @if (!open()) {
        @if (value) {
          <p class="mg-loc-ok"><i class="bi bi-geo-alt-fill" aria-hidden="true"></i>Ubicación marcada</p>
        }
        <div class="mg-actions" style="margin-top:0" role="group" aria-labelledby="loc-label">
          <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" (click)="show()"><i class="bi bi-map" aria-hidden="true"></i>{{ value ? 'Ver o cambiar' : 'Marcar en el mapa' }}</button>
          @if (value) { <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="set(null)">Quitar</button> }
        </div>
        <span class="mg-hint">{{ hint }}</span>
      } @else {
        <span class="mg-hint" id="loc-help">Toque el lugar exacto. Puede acercar el mapa y mover el marcador.</span>
        <div #box class="mg-map" style="height:280px" role="application" aria-label="Mapa para marcar la ubicación" aria-describedby="loc-help"></div>
        <mg-error [message]="error()" />
        <div class="mg-actions" style="margin-top:0">
          <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" [disabled]="locating()" (click)="locate()"><i class="bi bi-crosshair" aria-hidden="true"></i>{{ locating() ? 'Buscando…' : 'Estoy en el lugar' }}</button>
          <button type="button" class="mg-btn mg-btn-sm" (click)="close()">Listo</button>
        </div>
      }
    </div>
  `,
  styles: [`.mg-loc-ok { margin: 0; display: flex; gap: .4rem; align-items: center; color: var(--mg-ok); font-weight: 600; }`],
})
export class LocationFieldComponent implements OnDestroy {
  @Input() value: GeoPoint | null = null;
  @Input() hint = '';
  @Output() valueChange = new EventEmitter<GeoPoint | null>();
  @ViewChild('box') box?: ElementRef<HTMLElement>;

  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly open = signal(false);
  readonly locating = signal(false);
  readonly error = signal<string | null>(null);
  private map?: LMap;
  private marker?: Marker;
  private L?: Awaited<ReturnType<typeof loadLeaflet>>;

  async show() {
    this.error.set(null);
    this.open.set(true);
    try {
      this.L = await loadLeaflet();
    } catch {
      return this.error.set('No se pudo abrir el mapa. Revise su conexión e inténtelo de nuevo.');
    }
    // El recuadro ya está en la página: loadLeaflet siempre espera al menos un turno.
    await new Promise((r) => setTimeout(r));
    if (!this.box || !this.open()) return;
    const at = this.value ? { center: this.value, zoom: 17 } : startView();
    this.map = createMap(this.L, this.box.nativeElement, at.center, at.zoom);
    this.map.on('click', (e) => this.put(e.latlng));
    if (this.value) this.draw(this.value);
    this.host.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  close() {
    this.map?.remove();
    this.map = this.marker = undefined;
    this.open.set(false);
  }

  /** Con el GPS del teléfono, solo cuando lo pide. */
  locate() {
    if (!navigator.geolocation) return this.error.set('Este teléfono no da la ubicación. Toque el lugar en el mapa.');
    this.locating.set(true);
    this.error.set(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        this.locating.set(false);
        if (!this.map) return;
        this.put({ lat: coords.latitude, lng: coords.longitude });
        this.map.setView([coords.latitude, coords.longitude], 17);
      },
      (e) => {
        this.locating.set(false);
        this.error.set(e.code === e.PERMISSION_DENIED
          ? 'Magenta no tiene permiso para ver su ubicación. Dele permiso en el navegador o toque el lugar en el mapa.'
          : 'No pudimos encontrar su ubicación. Toque el lugar en el mapa.');
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  }

  set(p: GeoPoint | null) {
    this.value = p;
    this.valueChange.emit(p);
  }

  private put(at: GeoPoint) {
    const p = { lat: round(at.lat), lng: round(at.lng) };
    this.set(p);
    rememberCenter(p);
    this.draw(p);
  }

  private draw(p: GeoPoint) {
    if (this.marker) return void this.marker.setLatLng(p);
    this.marker = this.L!.marker(p, { icon: pinIcon(this.L!, {}), draggable: true, title: 'Ubicación marcada' }).addTo(this.map!);
    this.marker.on('dragend', () => this.put(this.marker!.getLatLng()));
  }

  ngOnDestroy() {
    this.map?.remove();
  }
}
