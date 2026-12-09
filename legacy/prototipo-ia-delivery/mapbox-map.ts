import mapboxgl, { type ModelSource } from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Trip } from '../data/trips';
import {
  markerButton, markSelected, vehicleElement,
  type MapControls, type MapPresentation, type NavigationFix,
} from './markers';
import { addRouteLayers, setRouteProgress, updateRouteGeometry } from './route-layers';
import { addVehicleModel, vehicleModelAt, vehicleModelMinZoom, vehicleModelSource } from './vehicle-model';

const worldViewZoom = 5;

function tripBounds(trip: Trip) {
  const bounds = new mapboxgl.LngLatBounds();
  for (const [lng, lat] of trip.path) bounds.extend([lng, lat]);
  return bounds;
}

export function createMapboxMap(
  container: HTMLElement, token: string, trip: Trip,
  select: (id: string) => void, ready: () => void, fallback: () => void,
  presentation: MapPresentation,
): MapControls {
  const { driving, immersive, explore } = presentation;
  if (!mapboxgl.supported()) throw new Error('Mapbox requiere WebGL2');
  let activeTrip = trip;
  let bounds = tripBounds(trip);

  const globeMinZoom = () => {
    const diameter = Math.min(container.clientWidth * .68, container.clientHeight * .49, 460);
    // Near the routes, the globe spans about 210 pixels at zoom zero and grows slightly slower than 2× per level.
    return Math.max(-2, Math.log2(diameter / 210) / .88);
  };
  const overview = () => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    const compact = width < 760;
    return {
      padding: immersive ? {
        top: compact ? Math.min(192, height * .34) : 106,
        bottom: compact ? Math.min(164, height * .25) : 134,
        left: compact ? 30 : 68,
        right: compact ? 63 : Math.min(344, width * .31),
      } : { top: 68, right: 60, bottom: 28, left: 26 },
      maxZoom: 12,
      retainPadding: false,
    };
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const duration = (ms: number) => reducedMotion.matches ? 0 : ms;
  const map = new mapboxgl.Map({
    container, accessToken: token, style: 'mapbox://styles/mapbox/standard',
    config: {
      basemap: {
        lightPreset: 'dusk',
        showPointOfInterestLabels: false,
        showTransitLabels: false,
        show3dObjects: immersive,
        show3dTrees: immersive && !driving,
        colorWater: '#17324d',
      },
    },
    bounds, fitBoundsOptions: { ...overview(), pitch: immersive ? 24 : 0, duration: 0 },
    projection: 'globe', renderWorldCopies: false,
    minZoom: globeMinZoom(),
    scrollZoom: true, dragRotate: immersive,
    cooperativeGestures: !immersive && window.matchMedia('(pointer: coarse) and (not (any-pointer: fine))').matches,
    pitchWithRotate: immersive, touchPitch: immersive, language: 'es', maxPitch: 70,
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
  const timer = window.setTimeout(fallback, 10_000);
  const handoffOnAuthError = (event: { error?: Error & { status?: number } }) => {
    if (event.error?.status === 401 || event.error?.status === 403) {
      window.clearTimeout(timer);
      fallback();
    }
  };
  map.on('error', handoffOnAuthError);

  map.once('load', () => {
    window.clearTimeout(timer);
    map.off('error', handoffOnAuthError);
    map.setFog({
      color: ['interpolate', ['linear'], ['zoom'], 3, '#86b6ec', 9, '#455773'],
      'high-color': ['interpolate', ['linear'], ['zoom'], 3, '#326fc3', 9, '#192b47'],
      'space-color': '#070d1b',
      'horizon-blend': ['interpolate', ['linear'], ['zoom'], 3, .045, 9, .24],
      'star-intensity': ['interpolate', ['linear'], ['zoom'], 3, .2, 6, 0],
    });
    map.addSource('delivery-terrain', {
      type: 'raster-dem',
      url: 'mapbox://mapbox.mapbox-terrain-dem-v1',
      tileSize: 512,
      maxzoom: 14,
    });
    if (perspective) map.setTerrain({ source: 'delivery-terrain', exaggeration: 1.18 });
    addRouteLayers(map, activeTrip, driving, worldViewZoom);
    if (driving) addVehicleModel(map, latest?.at ?? activeTrip.stops[0].at, heading);
    paintProgress(latest?.progress);
    ready();
  });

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

  const fit = (ms: number) => {
    stopFollowing();
    const pitch = perspective ? (immersive ? 24 : 16) : 0;
    map.fitBounds(bounds, { ...overview(), retainPadding: immersive, bearing: 0, pitch, duration: duration(ms) });
  };

  const followPadding = () => ({ top: 2 * followOffset(), bottom: 0, left: 0, right: 0 });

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
      vehicle?.remove();
      map.remove();
    },
  };
}
