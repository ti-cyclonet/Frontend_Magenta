import type * as Leaflet from 'leaflet';

/** Punto en el mapa. */
export interface GeoPoint {
  lat: number;
  lng: number;
}

type Located = { latitude?: number | null; longitude?: number | null } | null | undefined;

export const pointOf = (x: Located): GeoPoint | null =>
  x?.latitude != null && x.longitude != null ? { lat: x.latitude, lng: x.longitude } : null;

/** Cómo llegar en Google Maps: al punto marcado o, si no hay, a la dirección. */
export function directionsUrl(point: GeoPoint | null, address: string | null | undefined): string | null {
  const q = point ? `${point.lat},${point.lng}` : address;
  return q ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}` : null;
}

/** Leaflet se descarga solo al abrir un mapa. */
export async function loadLeaflet(): Promise<typeof Leaflet> {
  const m = await import('leaflet');
  return (m as unknown as { default?: typeof Leaflet }).default ?? m;
}

/** Mapa de OpenStreetMap (la atribución es obligatoria). */
export function createMap(L: typeof Leaflet, el: HTMLElement, center: GeoPoint, zoom: number): Leaflet.Map {
  const map = L.map(el, { center, zoom, zoomControl: false });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}

/** Marcador con un texto corto y, si se quiere, un nombre debajo. Con nodos: los nombres los escribe la gente. */
export function pinIcon(L: typeof Leaflet, o: { text?: string; label?: string | null; tone?: string; selected?: boolean; shift?: number }): Leaflet.DivIcon {
  const root = document.createElement('div');
  root.className = `mg-pin mg-tone-${o.tone ?? 'azul'}${o.selected ? ' is-selected' : ''}`;
  const head = document.createElement('span');
  head.className = 'mg-pin-head';
  if (o.text) head.textContent = o.text;
  else head.innerHTML = '<i class="bi bi-geo-alt-fill"></i>';
  root.append(head);
  if (o.label) {
    const label = document.createElement('span');
    label.className = 'mg-pin-label';
    label.textContent = o.label;
    root.append(label);
  }
  return L.divIcon({ html: root, className: 'mg-pin-box', iconSize: [44, 44], iconAnchor: [22 - (o.shift ?? 0), 40] });
}

/** Colombia completa, mientras no se haya marcado nada. */
const COLOMBIA: GeoPoint = { lat: 4.6, lng: -74.1 };
const CENTER_KEY = 'mg.mapa.centro';

/** Dónde abrir el mapa para marcar: cerca del último punto marcado en este equipo. */
export function startView(): { center: GeoPoint; zoom: number } {
  try {
    const p = JSON.parse(localStorage.getItem(CENTER_KEY) ?? 'null') as GeoPoint | null;
    if (p && Number.isFinite(p.lat) && Number.isFinite(p.lng)) return { center: p, zoom: 13 };
  } catch {
    /* sin almacenamiento */
  }
  return { center: COLOMBIA, zoom: 6 };
}

export function rememberCenter(p: GeoPoint) {
  try {
    localStorage.setItem(CENTER_KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento */
  }
}
