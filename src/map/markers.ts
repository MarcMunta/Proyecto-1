import type { Coordinate, Stop, Trip } from '../data/trips';
import vehiclePreview from './assets/delivery-van.png';
import { idiomaActual, textos } from '../i18n';

const T = textos({
  es: { viewStop: (title: string) => `Ver parada ${title}` },
  en: { viewStop: (title: string) => `View stop ${title}` },
  ca: { viewStop: (title: string) => `Veure la parada ${title}` },
});

const shapes = {
  base: 'M3 21V8l9-5 9 5v13H3Zm4 0V11h10v10M7 15h10m-10 3h10',
  break: 'M9 5v14m6-14v14',
  fuel: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M2 21h14M4 11h10m0 3h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0v-7a2 2 0 0 0-.6-1.4L18 6',
  rest: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z',
};

export function markerButton(stop: Stop, select: (id: string) => void) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `map-marker map-marker--${stop.kind}`;
  button.dataset.label = stop.title;
  button.setAttribute('role', 'button');
  button.dataset.tip = `${stop.title} · ${stop.eta}`;
  button.setAttribute('aria-label', T[idiomaActual()].viewStop(stop.title));

  if (stop.kind === 'delivery') {
    button.textContent = String(stop.number);
  } else {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    path.setAttribute('d', shapes[stop.kind]);
    svg.append(path);
    button.append(svg);
  }

  button.addEventListener('click', (event) => {
    event.stopPropagation();
    select(stop.id);
  });
  return button;
}

/** Origen del mapa visible; el texto se traduce al pintarlo. */
export type MapProvider = 'loading' | 'mapbox' | 'local' | 'osm' | 'none';

/** Otra forma de hacer la misma ruta, dibujada sobre la de Rutia para compararlas. */
export interface ComparisonOverlay {
  kind: 'navegador' | 'directo';
  lines: Coordinate[][];
  /** Orden de las entregas en esta alternativa, junto al número de Rutia. */
  stops: { at: Coordinate; label: string }[];
}

export const comparisonColors = { navegador: '#c2410c', directo: '#1c5a90' } as const;

export function comparisonBadge(overlay: ComparisonOverlay, label: string) {
  const badge = document.createElement('span');
  badge.className = `map-compare-badge map-compare-badge--${overlay.kind}`;
  badge.textContent = label;
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

export interface MapControls {
  setTrip: (trip: Trip, selected: string) => void;
  setComparison: (overlay: ComparisonOverlay | null) => void;
  select: (id: string) => void;
  fit: () => void;
  zoom: (step: number) => void;
  setPerspective?: (enabled: boolean) => void;
  setNavigation: (fix: NavigationFix, animate?: boolean) => void | Promise<void>;
  remove: () => void;
}

export interface MapPresentation {
  driving: boolean;
  immersive: boolean;
  explore: () => void;
}

export interface NavigationPosition {
  at: Coordinate;
  bearing: number;
  progress?: number;
}

export interface NavigationFix extends NavigationPosition {
  follow: boolean;
}

export function vehicleElement() {
  const marker = document.createElement('div');
  marker.className = 'vehicle-position';
  marker.setAttribute('aria-hidden', 'true');
  const image = document.createElement('img');
  image.src = vehiclePreview;
  image.alt = '';
  image.draggable = false;
  marker.append(image);
  return marker;
}

export function markSelected(markers: Map<string, HTMLButtonElement>, id: string) {
  for (const [key, marker] of markers) {
    marker.setAttribute('aria-pressed', String(key === id));
  }
}
