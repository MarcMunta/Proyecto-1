import mapboxgl, { type ModelSource } from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Trip } from '../data/trips';
import {
  comparisonBadge, markerButton, markSelected, vehicleElement,
  type ComparisonOverlay, type MapControls, type MapPresentation, type NavigationFix,
} from './markers';
import { idiomaActual, textos } from '../i18n';
import { addComparisonLayers, addRouteLayers, setComparisonLines, setRouteProgress, updateRouteGeometry } from './route-layers';
import { addVehicleModel, vehicleModelAt, vehicleModelMinZoom, vehicleModelSource } from './vehicle-model';

const T = textos({
  es: {
    needsWebGl: 'Mapbox requiere WebGL2',
    locale: {
      'AttributionControl.ToggleAttribution': 'Mostrar u ocultar la atribución',
      'LogoControl.Title': 'Página de Mapbox',
      'Map.Title': 'Mapa',
      'NavigationControl.ResetBearing': 'Orientar al norte',
      'NavigationControl.ZoomIn': 'Acercar',
      'NavigationControl.ZoomOut': 'Alejar',
      'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + rueda para hacer zoom en el mapa',
      'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + rueda para hacer zoom en el mapa',
      'TouchPanBlocker.Message': 'Usa dos dedos para mover el mapa',
    },
  },
  en: {
    needsWebGl: 'Mapbox requires WebGL2',
    locale: {
      'AttributionControl.ToggleAttribution': 'Show or hide attribution',
      'LogoControl.Title': 'Mapbox homepage',
      'Map.Title': 'Map',
      'NavigationControl.ResetBearing': 'Reset bearing to north',
      'NavigationControl.ZoomIn': 'Zoom in',
      'NavigationControl.ZoomOut': 'Zoom out',
      'ScrollZoomBlocker.CmdMessage': 'Use ⌘ + scroll to zoom the map',
      'ScrollZoomBlocker.CtrlMessage': 'Use Ctrl + scroll to zoom the map',
      'TouchPanBlocker.Message': 'Use two fingers to move the map',
    },
  },
  ca: {
    needsWebGl: 'Mapbox requereix WebGL2',
    locale: {
      'AttributionControl.ToggleAttribution': 'Mostra o amaga l’atribució',
      'LogoControl.Title': 'Pàgina de Mapbox',
      'Map.Title': 'Mapa',
      'NavigationControl.ResetBearing': 'Orienta al nord',
      'NavigationControl.ZoomIn': 'Apropa',
      'NavigationControl.ZoomOut': 'Allunya',
      'ScrollZoomBlocker.CmdMessage': 'Usa ⌘ + roda per fer zoom al mapa',
      'ScrollZoomBlocker.CtrlMessage': 'Usa Ctrl + roda per fer zoom al mapa',
      'TouchPanBlocker.Message': 'Usa dos dits per moure el mapa',
    },
  },
});

// Below this zoom the camera shows the globe: markers and the route ribbon hide.
// Spain-wide routes on a phone frame at about zoom 4, so the threshold stays under that.
const worldViewZoom = 3.6;

function tripBounds(trip: Trip) {
  const bounds = new mapboxgl.LngLatBounds();
  for (const [lng, lat] of [...trip.path, ...trip.returnPath]) bounds.extend([lng, lat]);
  return bounds;
}

export function createMapboxMap(
  container: HTMLElement, token: string, trip: Trip,
  select: (id: string) => void, ready: () => void, fallback: () => void,
  presentation: MapPresentation,
): MapControls {
  const { driving, immersive, explore } = presentation;
  if (!mapboxgl.supported()) throw new Error(T[idiomaActual()].needsWebGl);
  let activeTrip = trip;
  let bounds = tripBounds(trip);

  const globeMinZoom = () => {
    const diameter = Math.min(container.clientWidth * .68, container.clientHeight * .49, 460);
    // Near the routes, the globe spans about 210 pixels at zoom zero and grows slightly slower than 2× per level.
    return Math.max(-2, Math.log2(diameter / 210) / .88);
  };
  // The app bar floats over the immersive map; framing starts below it.
  const chrome = () => immersive ? parseFloat(getComputedStyle(container).getPropertyValue('--chassis-space')) || 0 : 0;
  // Panels float over the immersive map: the route is framed in the part none of them covers.
  const coveredEdges = () => {
    const box = container.getBoundingClientRect();
    const edges = { top: chrome(), right: 0, bottom: 0, left: 0 };
    const scope = container.closest('.map-experience');
    if (!scope || !box.width || !box.height) return edges;
    // Glass surfaces, not their wrappers: a closed stops list is a pill inside a wider column.
    const panels = [...scope.querySelectorAll('.map-glass, .map-tools')].filter((panel) => !panel.parentElement?.closest('.map-glass'));
    for (const panel of panels) {
      const rect = panel.getBoundingClientRect();
      const left = Math.max(rect.left, box.left);
      const right = Math.min(rect.right, box.right);
      const top = Math.max(rect.top, box.top);
      const bottom = Math.min(rect.bottom, box.bottom);
      // Skips hidden panels and screen-reader-only text.
      if (right - left < 8 || bottom - top < 8) continue;
      // Each panel pushes the frame in from the edge where it takes the least room.
      const [edge, depth] = ([
        ['top', bottom - box.top, box.height],
        ['bottom', box.bottom - top, box.height],
        ['left', right - box.left, box.width],
        ['right', box.right - left, box.width],
      ] as const).reduce((best, side) => side[1] / side[2] < best[1] / best[2] ? side : best);
      edges[edge] = Math.max(edges[edge], depth);
    }
    return edges;
  };
  const overview = () => {
    if (!immersive) return { padding: { top: 68, right: 60, bottom: 28, left: 26 }, maxZoom: 12, retainPadding: false };
    const edges = coveredEdges();
    // Room for the stop badges and the label of the selected stop.
    const room = 30;
    const padding = { top: edges.top + room, right: edges.right + room, bottom: edges.bottom + room, left: edges.left + room };
    // The route always keeps at least a third of each dimension, even on the smallest screens.
    const keep = (start: 'top' | 'left', end: 'bottom' | 'right', size: number) => {
      const scale = Math.min(1, size * .67 / (padding[start] + padding[end]));
      padding[start] *= scale;
      padding[end] *= scale;
    };
    keep('top', 'bottom', container.clientHeight);
    keep('left', 'right', container.clientWidth);
    return { padding, maxZoom: 12, retainPadding: false };
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = (ms: number) => reducedMotion.matches ? 0 : ms;
  const map = new mapboxgl.Map({
    container, accessToken: token, style: 'mapbox://styles/mapbox/standard',
    config: {
      basemap: {
        lightPreset: 'day',
        theme: 'faded',
        showPointOfInterestLabels: false,
        showTransitLabels: false,
        show3dObjects: immersive,
        show3dTrees: immersive && !driving,
      },
    },
    bounds, fitBoundsOptions: { ...overview(), pitch: immersive ? 24 : 0, duration: 0 },
    projection: 'globe', renderWorldCopies: false,
    minZoom: globeMinZoom(),
    scrollZoom: true, dragRotate: immersive,
    cooperativeGestures: !immersive && window.matchMedia('(pointer: coarse) and (not (any-pointer: fine))').matches,
    pitchWithRotate: immersive, touchPitch: immersive, language: idiomaActual(), maxPitch: 70,
    // Mapbox's own controls and messages, in the app's language.
    locale: T[idiomaActual()].locale,
  });
  if (!immersive) map.touchZoomRotate.disableRotation();
  map.scrollZoom.setWheelZoomRate(1 / 340);

  let perspective = immersive;
  let vehicle: mapboxgl.Marker | undefined;
  // Mapbox replaces its placeholder with the model source when the layer first becomes visible.
  const vehicleModel = () => map.getSource<ModelSource>(vehicleModelSource);
  let latest: NavigationFix | undefined;
  let heading = 0;
  let previousTime = 0;
  let finishApproach: ((settled: boolean) => void) | undefined;
  let tracking = false;
  let lastProgress = 0;
  const followOffset = () => Math.min(128, container.clientHeight * .165);

  function updateVehicleVisibility() {
    if (!vehicle) return;
    const element = vehicle.getElement();
    const hidden = map.getZoom() >= vehicleModelMinZoom && !!vehicleModel()?.getModels().length;
    if (element.hidden && !hidden && latest) vehicle.setLngLat(latest.at).setRotation(heading);
    element.hidden = hidden;
  }

  function stopFollowing() {
    tracking = false;
    finishApproach?.(false);
  }

  function onManualMovement() {
    stopFollowing();
    explore();
  }

  const gestureCanvas = map.getCanvasContainer();
  const onWheel = () => {
    if (tracking) onManualMovement();
  };
  const onPinch = (event: TouchEvent) => {
    if (tracking && event.touches.length > 1) onManualMovement();
  };
  if (immersive) {
    gestureCanvas.addEventListener('wheel', onWheel, { passive: true });
    gestureCanvas.addEventListener('touchstart', onPinch, { passive: true });
  }
  const updateWorldView = () => container.toggleAttribute('data-world-view', map.getZoom() < worldViewZoom);
  updateWorldView();
  map.on('zoom', updateWorldView);
  if (driving) {
    map.on('zoom', updateVehicleVisibility);
    map.on('sourcedata', ({ sourceId }) => {
      if (sourceId === vehicleModelSource) updateVehicleVisibility();
    });
  }
  map.on('zoomend', () => {
    if (map.getZoom() < worldViewZoom && (map.getPitch() > 0 || Object.values(map.getPadding()).some(Boolean))) {
      map.easeTo({ pitch: 0, bearing: 0, padding: 0, duration: duration(420) });
    }
  });
  map.on('dragstart', onManualMovement);
  map.on('zoomstart', (event) => { if (event.originalEvent) onManualMovement(); });
  map.on('rotatestart', (event) => { if (event.originalEvent) onManualMovement(); });
  map.on('pitchstart', (event) => { if (event.originalEvent) onManualMovement(); });
  const buttons = new Map<string, HTMLButtonElement>();
  // Leaflet only takes over when Mapbox cannot work at all: a rejected token or a style
  // that never arrives. Slow tiles (3D, terrain) keep loading on the Mapbox map.
  const timer = window.setTimeout(fallback, 30_000);
  const handoffOnAuthError = (event: { error?: Error & { status?: number } }) => {
    if (event.error?.status === 401 || event.error?.status === 403) {
      window.clearTimeout(timer);
      fallback();
    }
  };
  map.on('error', handoffOnAuthError);
  map.once('load', () => map.off('error', handoffOnAuthError));

  // The Standard style accepts slotted layers as soon as it is parsed; tiles stream in after.
  map.once('style.load', () => {
    window.clearTimeout(timer);
    map.setFog({
      color: ['interpolate', ['linear'], ['zoom'], 3, '#f2f0eb', 9, '#e9eef1'],
      'high-color': ['interpolate', ['linear'], ['zoom'], 3, '#bcdcf2', 9, '#d6e8f4'],
      'space-color': '#e4edf2',
      'horizon-blend': ['interpolate', ['linear'], ['zoom'], 3, .05, 9, .2],
      'star-intensity': 0,
    });
    map.addSource('delivery-terrain', {
      type: 'raster-dem',
      url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
      tileSize: 512,
      maxzoom: 14,
    });
    if (perspective) map.setTerrain({ source: 'delivery-terrain', exaggeration: 1.18 });
    addRouteLayers(map, activeTrip, driving, worldViewZoom);
    if (!driving) {
      addComparisonLayers(map, worldViewZoom);
      styled = true;
      paintComparison();
    }
    if (driving) addVehicleModel(map, latest?.at ?? activeTrip.stops[0].at, heading);
    paintProgress(latest?.progress);
    ready();
  });

  // Another way to run the same route, on top of Rutia's ribbon (lines wait for the style).
  let comparison: ComparisonOverlay | null = null;
  let comparisonMarkers: mapboxgl.Marker[] = [];
  let styled = false;
  function paintComparison() {
    comparisonMarkers.forEach((marker) => marker.remove());
    comparisonMarkers = (comparison?.stops ?? []).map(({ at, label }) =>
      new mapboxgl.Marker({ element: comparisonBadge(comparison!, label), offset: [17, -17] }).setLngLat(at).addTo(map));
    if (styled) setComparisonLines(map, comparison);
  }

  let stopMarkers: mapboxgl.Marker[] = [];
  function addStopMarkers(trip: Trip) {
    stopMarkers.forEach((marker) => marker.remove());
    buttons.clear();
    stopMarkers = trip.stops.filter(({ id }) => id !== 'end').map((stop) => {
      const button = markerButton(stop, select);
      buttons.set(stop.id, button);
      return new mapboxgl.Marker({ element: button }).setLngLat(stop.at).addTo(map);
    });
  }
  addStopMarkers(trip);

  // While the whole route is on screen, a resized map frames it again.
  let framed = !driving;
  map.on('movestart', (event) => { framed = 'overview' in event; });
  const fit = (ms: number) => {
    stopFollowing();
    const pitch = perspective ? (immersive ? 24 : 16) : 0;
    map.fitBounds(bounds, { ...overview(), retainPadding: immersive, bearing: 0, pitch, duration: duration(ms) }, { overview: true });
  };

  const followPadding = () => ({ top: 2 * followOffset() + chrome(), bottom: 0, left: 0, right: 0 });

  function followCamera(position: NavigationFix) {
    // A retained camera inset keeps the vehicle's road position stable on screen.
    map.jumpTo({ center: position.at, bearing: heading, padding: followPadding() });
  }

  function approachCamera(position: NavigationFix) {
    finishApproach?.(false);
    map.stop();
    const options = {
      center: position.at, zoom: Math.max(map.getZoom(), 16.1), pitch: perspective ? 59 : 0,
      bearing: heading, padding: followPadding(), duration: duration(580),
    };
    if (!options.duration) {
      map.jumpTo(options);
      return;
    }
    return new Promise<void>((resolve) => {
      const onEnd = () => finish(true);
      const finish = (settled: boolean) => {
        map.off('moveend', onEnd);
        finishApproach = undefined;
        if (settled && tracking && latest) followCamera(latest);
        resolve();
      };
      finishApproach = finish;
      map.once('moveend', onEnd);
      map.easeTo(options);
    });
  }

  function paintProgress(progress: number | undefined) {
    if (progress !== undefined && progress !== lastProgress && setRouteProgress(map, progress)) lastProgress = progress;
  }

  function setNavigation(fix: NavigationFix, animate = false) {
    paintProgress(fix.progress);
    const moved = latest?.at[0] !== fix.at[0] || latest.at[1] !== fix.at[1];
    const now = performance.now();
    const rotation = ((fix.bearing - heading + 540) % 360) - 180;
    const blend = !latest || animate ? 1 : 1 - Math.exp(-(now - previousTime) / 95);
    heading = ((heading + rotation * blend + 540) % 360) - 180;
    previousTime = now;
    latest = fix;

    if (!vehicle) {
      vehicle = new mapboxgl.Marker({ element: vehicleElement(), rotationAlignment: 'map', pitchAlignment: 'viewport' })
        .setLngLat(fix.at).addTo(map);
    }
    vehicleModel()?.setModels(vehicleModelAt(fix.at, heading));
    updateVehicleVisibility();
    if (!vehicle.getElement().hidden) vehicle.setLngLat(fix.at).setRotation(heading);
    if (!fix.follow) {
      if (tracking) stopFollowing();
      return;
    }

    if (!tracking || (animate && (moved || finishApproach))) {
      tracking = true;
      return approachCamera(fix);
    }
    if (!finishApproach) followCamera(fix);
  }

  const observer = new ResizeObserver(() => {
    map.resize();
    const previousMin = map.getMinZoom();
    const nextMin = globeMinZoom();
    if (nextMin !== previousMin) {
      const atMin = map.getZoom() <= previousMin + .01;
      map.setMinZoom(nextMin);
      if (atMin && nextMin < previousMin) map.jumpTo({ zoom: nextMin });
    }
    if (tracking && latest && !finishApproach) followCamera(latest);
    else if (framed && !tracking && !finishApproach) fit(0);
  });
  observer.observe(container);
  return {
    setTrip: (next, selected) => {
      activeTrip = next;
      bounds = tripBounds(next);
      latest = undefined;
      vehicle?.remove();
      vehicle = undefined;
      lastProgress = 0;
      updateRouteGeometry(map, next);
      if (driving) setRouteProgress(map, 0);
      addStopMarkers(next);
      markSelected(buttons, selected === 'end' ? 'start' : selected);
      fit(immersive ? 980 : 740);
    },
    setComparison: (overlay) => {
      comparison = overlay;
      paintComparison();
    },
    fit: () => fit(860),
    zoom: (step) => {
      stopFollowing();
      const zoom = map.getZoom() + step * .9;
      const entersWorldView = map.getZoom() >= worldViewZoom && zoom < worldViewZoom;
      map.easeTo({ zoom, ...(entersWorldView ? { pitch: 0, bearing: 0, padding: 0 } : {}), duration: duration(360) });
    },
    setPerspective: (enabled) => {
      perspective = enabled;
      map.setConfigProperty('basemap', 'show3dObjects', enabled);
      map.setTerrain(enabled ? { source: 'delivery-terrain', exaggeration: 1.18 } : null);
      if (tracking && latest) void approachCamera(latest);
      else map.easeTo({ pitch: enabled && map.getZoom() >= worldViewZoom ? (immersive ? 55 : 42) : 0, duration: duration(670) });
    },
    setNavigation,
    select: (id) => {
      markSelected(buttons, id === 'end' ? 'start' : id);
      if (driving) return;
      const stop = activeTrip.stops.find((entry) => entry.id === id);
      if (stop && !map.getBounds()?.contains(stop.at)) map.easeTo({ center: stop.at, duration: duration(560) });
    },
    remove: () => {
      window.clearTimeout(timer);
      stopFollowing();
      observer.disconnect();
      gestureCanvas.removeEventListener('wheel', onWheel);
      gestureCanvas.removeEventListener('touchstart', onPinch);
      container.removeAttribute('data-world-view');
      comparisonMarkers.forEach((marker) => marker.remove());
      vehicle?.remove();
      map.remove();
    },
  };
}
