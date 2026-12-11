import type { ExpressionSpecification, GeoJSONSource, Map } from 'mapbox-gl';
import { returnGeometry, routeGeometry, type Trip } from '../data/trips';
import { comparisonColors, type ComparisonOverlay } from './markers';

const sourceId = 'demo-route';
const lineId = 'demo-line';
const activeColor = '#4a2a86';
const completedColor = '#9aa7a3';
const returnColor = '#8a78b4';
const returnSourceId = 'demo-return';
const routeData = (trip: Trip) => ({ type: 'Feature' as const, properties: {}, geometry: routeGeometry(trip) });
const returnData = (trip: Trip) => ({ type: 'Feature' as const, properties: {}, geometry: returnGeometry(trip) });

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
      'line-color': '#ffffff', 'line-width': ribbonWidth(10, 14, 26),
      'line-opacity': .7, 'line-blur': 3, 'line-emissive-strength': 1,
    },
  });
  map.addLayer({
    id: 'demo-casing', type: 'line', source: sourceId, slot, layout, minzoom,
    paint: { 'line-color': '#fbfcfb', 'line-width': ribbonWidth(7, 10, 16), 'line-emissive-strength': 1 },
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

  // The empty run home usually takes the same roads back: it is dashed and runs beside the
  // outbound line, clear of its casing (offsets follow each line's own direction).
  map.addSource(returnSourceId, { type: 'geojson', data: returnData(trip), tolerance: .06, maxzoom: 19 });
  const returnOffset: ExpressionSpecification = ['interpolate', ['linear'], ['zoom'], 4, 6, 7, 7.5, 12, 10, 17, 15];
  map.addLayer({
    id: 'demo-return-casing', type: 'line', source: returnSourceId, slot, layout, minzoom,
    paint: { 'line-color': '#fbfcfb', 'line-width': ribbonWidth(4.5, 6.5, 10), 'line-offset': returnOffset, 'line-opacity': .9, 'line-emissive-strength': 1 },
  }, 'demo-casing');
  map.addLayer({
    id: 'demo-return', type: 'line', source: returnSourceId, slot, layout: { 'line-join': 'round' }, minzoom,
    paint: {
      'line-color': returnColor, 'line-width': ribbonWidth(2.5, 3.5, 6), 'line-offset': returnOffset,
      'line-dasharray': [1.6, 1.4], 'line-emissive-strength': 1,
    },
  }, 'demo-casing');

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

const compareSourceId = 'compare-route';
const comparisonData = (overlay: ComparisonOverlay | null) => ({
  type: 'FeatureCollection' as const,
  features: (overlay?.lines ?? []).map((coordinates) => ({
    type: 'Feature' as const,
    properties: { color: comparisonColors[overlay!.kind] },
    geometry: { type: 'LineString' as const, coordinates },
  })),
});

/** The alternative route runs dashed over Rutia's ribbon, so both stay readable where they share roads. */
export function addComparisonLayers(map: Map, minzoom: number) {
  map.addSource(compareSourceId, { type: 'geojson', data: comparisonData(null), tolerance: .2 });
  const layout = { 'line-cap': 'round', 'line-join': 'round' } as const;
  map.addLayer({
    id: 'compare-casing', type: 'line', source: compareSourceId, slot: 'top', layout, minzoom,
    paint: { 'line-color': '#ffffff', 'line-width': ribbonWidth(4, 5.5, 9), 'line-opacity': .85, 'line-emissive-strength': 1 },
  });
  map.addLayer({
    id: 'compare-line', type: 'line', source: compareSourceId, slot: 'top', layout: { 'line-join': 'round' }, minzoom,
    paint: {
      'line-color': ['get', 'color'], 'line-width': ribbonWidth(2.2, 3.2, 5),
      'line-dasharray': [2, 1.2], 'line-emissive-strength': 1,
    },
  });
}

export function setComparisonLines(map: Map, overlay: ComparisonOverlay | null) {
  map.getSource<GeoJSONSource>(compareSourceId)?.setData(comparisonData(overlay));
}

export function updateRouteGeometry(map: Map, trip: Trip) {
  map.getSource<GeoJSONSource>(sourceId)?.setData(routeData(trip));
  map.getSource<GeoJSONSource>(returnSourceId)?.setData(returnData(trip));
}

export function setRouteProgress(map: Map, progress: number) {
  if (!map.getLayer(lineId)) return false;
  // Use the shader's trim uniform instead of rebuilding gradient textures.
  map.setPaintProperty(lineId, 'line-trim-offset', [0, Math.min(1, Math.max(0, progress))]);
  return true;
}
