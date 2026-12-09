import type { ExpressionSpecification, GeoJSONSource, Map } from 'mapbox-gl';
import { routeGeometry, type Trip } from '../data/trips';

const sourceId = 'demo-route';
const lineId = 'demo-line';
const activeColor = '#429fff';
const completedColor = '#557291';
const routeData = (trip: Trip) => ({ type: 'Feature' as const, properties: {}, geometry: routeGeometry(trip) });

function ribbonWidth(region: number, town: number, street: number): ExpressionSpecification {
  return ['interpolate', ['linear'], ['zoom'], 7, region, 12, town, 17, street, 20, street + 3];
}

export function addRouteLayers(map: Map, trip: Trip, driving: boolean, minzoom: number) {
  map.addSource(sourceId, {
    type: 'geojson',
    data: routeData(trip),
    lineMetrics: driving,
    tolerance: .06,
    maxzoom: 19,
  });
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
  const slot = 'top';
  map.addLayer({
    id: 'demo-route-halo', type: 'line', source: sourceId, slot, layout, minzoom,
    paint: {
      'line-color': '#217cfe', 'line-width': ribbonWidth(10, 14, 26),
      'line-opacity': .47, 'line-blur': 8, 'line-emissive-strength': 1,
    },
  });
  map.addLayer({
    id: 'demo-casing', type: 'line', source: sourceId, slot, layout, minzoom,
    paint: { 'line-color': '#102748', 'line-width': ribbonWidth(7, 10, 16), 'line-emissive-strength': 1 },
  });
  map.addLayer({
    id: lineId, type: 'line', source: sourceId, slot, layout, minzoom,
    paint: {
      'line-color': activeColor,
      'line-width': ribbonWidth(4, 6.5, 12),
      'line-emissive-strength': 1,
      'line-occlusion-opacity': driving ? 0 : .72,
      ...(driving ? { 'line-trim-color': completedColor } : {}),
    },
  });

  if (!driving) return;
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  const context = canvas.getContext('2d');
  if (!context) return;
  context.beginPath();
  context.moveTo(9, 6);
  context.lineTo(15, 12);
  context.lineTo(9, 18);
  context.strokeStyle = '#eff9ff';
  context.lineWidth = 3.5;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
  map.addImage('delivery-forward', context.getImageData(0, 0, 24, 24), { pixelRatio: 2 });
  map.addLayer({
    id: 'delivery-directions', type: 'symbol', source: sourceId, slot, minzoom: 14.5,
    layout: { 'symbol-placement': 'line', 'symbol-spacing': 116, 'icon-image': 'delivery-forward', 'icon-rotation-alignment': 'map', 'icon-keep-upright': false },
    paint: { 'icon-opacity': .86, 'icon-emissive-strength': 1 },
  });
}

export function updateRouteGeometry(map: Map, trip: Trip) {
  map.getSource<GeoJSONSource>(sourceId)?.setData(routeData(trip));
}

export function setRouteProgress(map: Map, progress: number) {
  if (!map.getLayer(lineId)) return false;
  // Use the shader's trim uniform instead of rebuilding gradient textures.
  map.setPaintProperty(lineId, 'line-trim-offset', [0, Math.min(1, Math.max(0, progress))]);
  return true;
}
