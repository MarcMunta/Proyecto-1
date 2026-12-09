import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { FeatureCollection } from 'geojson';
import type { Trip } from '../data/trips';
import land from '../data/land.json';
import { markerButton, markSelected, vehicleElement, type MapControls, type MapPresentation } from './markers';

const osmCredit = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const osmFixLink = '<a href="https://www.openstreetmap.org/fixthemap">Corregir mapa</a>';
const cities: Array<[number, number, string]> = [
  [41.387, 2.17, 'Barcelona'], [41.618, 0.624, 'Lleida'], [41.124, 1.24, 'Tarragona'],
  [41.974, 2.82, 'Girona'], [42.258, 2.966, 'Figueres'], [42.182, 2.492, 'Olot'],
  [41.929, 2.254, 'Vic'], [41.725, 1.824, 'Manresa'], [42.51, 1.52, 'Andorra la Vella'],
];

export function createLocalMap(
  element: HTMLElement,
  trip: Trip,
  select: (id: string) => void,
  setProvider: (provider: string) => void,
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
    style: { color: '#bdc7b9', weight: 1, fillColor: '#edf0e4', fillOpacity: 1, interactive: false },
  }).addTo(map);

  for (const [lat, lng, name] of cities) {
    const label = document.createElement('span');
    label.className = 'local-map-label';
    label.textContent = name;
    L.marker([lat, lng], {
      icon: L.divIcon({ html: label, className: 'local-map-city', iconSize: [0, 0] }),
      pane: 'localContext', interactive: false, keyboard: false,
    }).addTo(map);
  }

  setProvider('Mapa local');
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18, className: 'muted-tiles', keepBuffer: 1,
  })
    .once('tileload', () => setProvider('OpenStreetMap'))
    .addTo(map);

  const points = (trip: Trip) => trip.path.map(([lng, lat]) => L.latLng(lat, lng));
  const route = points(trip);
  const outline = L.polyline(route, { color: '#fffdf8', weight: 8, opacity: 0.97, interactive: false, smoothFactor: 0.6 }).addTo(map);
  const line = L.polyline(route, { color: '#2f66d7', weight: isDriving ? 5.6 : 4.4, opacity: 1, interactive: false, smoothFactor: 0.6 }).addTo(map);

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
    const options = immersive ? { padding: L.point(47, 43), maxZoom: 11 }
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
      addStopMarkers(trip);
      markSelected(buttons, selected === 'end' ? 'start' : selected);
      fit(true);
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
