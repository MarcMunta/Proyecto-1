import type { Map, ModelSourceModelsSpecification } from 'mapbox-gl';
import type { Coordinate } from '../data/trips';
import vehicleUrl from './assets/delivery-van.glb?url';

export const vehicleModelSource = 'delivery-vehicle';
export const vehicleModelMinZoom = 13.5;

export function vehicleModelAt(position: Coordinate, bearing: number): ModelSourceModelsSpecification {
  return { van: { uri: vehicleUrl, position, orientation: [0, 0, bearing] } };
}

export function addVehicleModel(map: Map, position: Coordinate, bearing: number) {
  const navigationScale = 8.8;
  const startScale = navigationScale * 2 ** (16.1 - vehicleModelMinZoom);
  const endScale = navigationScale * 2 ** (16.1 - 22);
  map.addSource(vehicleModelSource, { type: 'model', models: vehicleModelAt(position, bearing) });
  map.addLayer({
    id: 'delivery-van', type: 'model', source: vehicleModelSource, slot: 'top', minzoom: vehicleModelMinZoom,
    paint: {
      'model-type': 'location-indicator',
      'model-elevation-reference': 'ground',
      'model-cast-shadows': false,
      'model-receive-shadows': false,
      'model-emissive-strength': .4,
      // Counteract the map zoom so the van remains readable at street scale.
      'model-scale': ['interpolate', ['exponential', .5], ['zoom'],
        vehicleModelMinZoom, ['literal', [startScale, startScale, startScale]],
        22, ['literal', [endScale, endScale, endScale]],
      ],
    },
  });
}
