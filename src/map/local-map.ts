import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { FeatureCollection } from 'geojson';
import type { Trip } from '../data/trips';
import land from '../data/land.json';
import {
  comparisonBadge, comparisonColors, markerButton, markSelected, vehicleElement,
  type MapControls, type MapPresentation, type MapProvider,
} from './markers';
import { idiomaActual, textos } from '../i18n';

const T = textos({
  es: { fixMap: 'Corregir mapa' },
  en: { fixMap: 'Fix the map' },
  ca: { fixMap: 'Corregeix el mapa' },
});

const osmCredit = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const osmFixLink = `<a href="https://www.openstreetmap.org/fixthemap">${T[idiomaActual()].fixMap}</a>`;
// Nombre en cada idioma de las ciudades que rotulan el mapa de apoyo.
const cities: Array<[number, number, Record<'es' | 'en' | 'ca', string>]> = [
  [41.387, 2.17, { es: 'Barcelona', en: 'Barcelona', ca: 'Barcelona' }],
  [40.417, -3.704, { es: 'Madrid', en: 'Madrid', ca: 'Madrid' }],
  [39.47, -0.376, { es: 'Valencia', en: 'Valencia', ca: 'València' }],
  [37.389, -5.984, { es: 'Sevilla', en: 'Seville', ca: 'Sevilla' }],
  [41.649, -0.889, { es: 'Zaragoza', en: 'Zaragoza', ca: 'Saragossa' }],
  [43.263, -2.935, { es: 'Bilbao', en: 'Bilbao', ca: 'Bilbao' }],
  [42.88, -8.545, { es: 'Santiago', en: 'Santiago', ca: 'Santiago' }],
  [41.652, -4.724, { es: 'Valladolid', en: 'Valladolid', ca: 'Valladolid' }],
  [37.177, -3.599, { es: 'Granada', en: 'Granada', ca: 'Granada' }],
  [38.345, -0.481, { es: 'Alicante', en: 'Alicante', ca: 'Alacant' }],
  [36.721, -4.421, { es: 'Málaga', en: 'Malaga', ca: 'Màlaga' }],
  [39.57, 2.65, { es: 'Palma', en: 'Palma', ca: 'Palma' }],
];

export function createLocalMap(
  element: HTMLElement,
  trip: Trip,
  select: (id: string) => void,
  setProvider: (provider: MapProvider) => void,
  { driving: isDriving, immersive, explore }: MapPresentation,
): MapControls {
  const map = L.map(element, {
    zoomControl: false, scrollWheelZoom: true, zoomSnap: 0.25, zoomDelta: 0.75, fadeAnimation: false,
    dragging: immersive || !window.matchMedia('(pointer: coarse) and (not (any-pointer: fine))').matches,
    attributionControl: false, minZoom: 5, maxZoom: 18,
    maxBounds: [[34.5, -12], [49, 7]],
  });
  map.on('dragstart', explore);
  L.control.attribution({ prefix: false }).addTo(map).addAttribution(`${osmCredit} · ${osmFixLink} · Natural Earth`);

  const contextPane = map.createPane('localContext');
  contextPane.style.zIndex = '190';
  contextPane.style.pointerEvents = 'none';
  L.geoJSON(land as FeatureCollection, {
    pane: 'localContext',
    style: { color: '#cfc8b9', weight: 1, fillColor: '#f2f0eb', fillOpacity: 1, interactive: false },
  }).addTo(map);

  for (const [lat, lng, name] of cities) {
    const label = document.createElement('span');
    label.className = 'local-map-label';
    label.textContent = name[idiomaActual()];
    L.marker([lat, lng], {
      icon: L.divIcon({ html: label, className: 'local-map-city', iconSize: [0, 0] }),
      pane: 'localContext', interactive: false, keyboard: false,
    }).addTo(map);
  }

  setProvider('local');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18, className: 'muted-tiles', keepBuffer: 1,
  })
    .once('tileload', () => setProvider('osm'))
    .addTo(map);

  const points = (trip: Trip) => trip.path.map(([lng, lat]) => L.latLng(lat, lng));
  const returnPoints = (trip: Trip) => trip.returnPath.map(([lng, lat]) => L.latLng(lat, lng));
  const route = points(trip);
  // The empty run home, dashed and under the outbound line.
  const returnLine = L.polyline(returnPoints(trip), { color: '#8a78b4', weight: 3, opacity: .9, dashArray: '7 7', interactive: false, smoothFactor: 0.6 }).addTo(map);
  const outline = L.polyline(route, { color: '#ffffff', weight: 8, opacity: 0.97, interactive: false, smoothFactor: 0.6 }).addTo(map);
  const line = L.polyline(route, { color: '#4a2a86', weight: isDriving ? 5.6 : 4.4, opacity: 1, interactive: false, smoothFactor: 0.6 }).addTo(map);

  // Another way to run the same route: dashed over Rutia's line, with its own delivery order.
  const comparisonLayer = L.layerGroup().addTo(map);

  const buttons = new Map<string, HTMLButtonElement>();
  const stopMarkers = L.layerGroup().addTo(map);
  let activeTrip = trip;
  function addStopMarkers(trip: Trip) {
    stopMarkers.clearLayers();
    buttons.clear();
    for (const stop of trip.stops) {
      if (stop.id === 'end') continue;
      const marker = markerButton(stop, select);
      buttons.set(stop.id, marker);
      const [lng, lat] = stop.at;
      L.marker([lat, lng], {
        icon: L.divIcon({ html: marker, className: 'route-map-pin', iconSize: [32, 32], iconAnchor: [16, 16] }),
        keyboard: false, riseOnHover: true,
      }).addTo(stopMarkers);
    }
  }
  addStopMarkers(trip);

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fit = (animate = false) => {
    map.stop();
    const compact = element.clientWidth < 760;
    const chrome = immersive ? parseFloat(getComputedStyle(element).getPropertyValue('--chassis-space')) || 0 : 0;
    const options = immersive
      ? { paddingTopLeft: L.point(compact ? 20 : 40, chrome + (compact ? 190 : 160)), paddingBottomRight: L.point(compact ? 20 : 370, compact ? 130 : 110), maxZoom: 11 }
      : { paddingTopLeft: L.point(26, 68), paddingBottomRight: L.point(60, 28), maxZoom: 11 };
    if (animate && !reducedMotion.matches) map.flyToBounds(line.getBounds(), { ...options, duration: .85 });
    else map.fitBounds(line.getBounds(), { ...options, animate: false });
  };
  fit();
  const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
  observer.observe(element);
  let vehicle: L.Marker | undefined;
  const vehicleNode = isDriving ? vehicleElement() : undefined;

  return {
    setTrip: (trip, selected) => {
      activeTrip = trip;
      const path = points(trip);
      outline.setLatLngs(path);
      line.setLatLngs(path);
      returnLine.setLatLngs(returnPoints(trip));
      addStopMarkers(trip);
      markSelected(buttons, selected === 'end' ? 'start' : selected);
      fit(true);
    },
    setComparison: (overlay) => {
      comparisonLayer.clearLayers();
      if (!overlay) return;
      const lines = overlay.lines.map((coords) => coords.map(([lng, lat]) => L.latLng(lat, lng)));
      L.polyline(lines, { color: '#ffffff', weight: 6, opacity: .85, interactive: false, smoothFactor: 0.6 }).addTo(comparisonLayer);
      L.polyline(lines, { color: comparisonColors[overlay.kind], weight: 3, dashArray: '8 6', interactive: false, smoothFactor: 0.6 }).addTo(comparisonLayer);
      for (const { at: [lng, lat], label } of overlay.stops) {
        L.marker([lat, lng], {
          icon: L.divIcon({ html: comparisonBadge(overlay, label), className: 'route-map-pin', iconSize: [22, 22], iconAnchor: [-6, 28] }),
          interactive: false, keyboard: false, zIndexOffset: 600,
        }).addTo(comparisonLayer);
      }
    },
    fit: () => { fit(); },
    zoom: (step) => { map.setZoom(map.getZoom() + step * 0.75, { animate: !reducedMotion.matches }); },
    setNavigation: ({ at: [lng, lat], bearing, follow }) => {
      if (!vehicleNode) return;
      const point = L.latLng(lat, lng);
      vehicleNode.style.setProperty('--heading', `${bearing}deg`);
      if (!vehicle) {
        vehicle = L.marker(point, {
          icon: L.divIcon({ html: vehicleNode, className: 'vehicle-pin', iconSize: [48, 48], iconAnchor: [24, 24] }),
          interactive: false, keyboard: false, zIndexOffset: 1200,
        }).addTo(map);
      } else {
        vehicle.setLatLng(point);
      }
      if (follow) map.setView(point, Math.max(map.getZoom(), 14.5), { animate: false });
    },
    select: (id) => {
      markSelected(buttons, id === 'end' ? 'start' : id);
      if (isDriving) return;
      const stop = activeTrip.stops.find((entry) => entry.id === id);
      if (stop) {
        const position = L.latLng(stop.at[1], stop.at[0]);
        if (!map.getBounds().pad(-0.12).contains(position)) map.panTo(position, { animate: false });
      }
    },
    remove: () => {
      observer.disconnect();
      map.remove();
    },
  };
}
