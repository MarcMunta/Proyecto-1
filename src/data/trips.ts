import type { LineString, Position } from 'geojson';
import type { EstadoRuta, Paso, RutaDetalle, TipoParada } from '../api';
import { duracion, fechaHora, km, num } from '../format';

export type StopKind = 'base' | 'delivery' | 'break' | 'fuel' | 'rest';
export type Coordinate = [longitude: number, latitude: number];

export interface Stop {
  id: string;
  kind: StopKind;
  title: string;
  detail: string;
  at: Coordinate;
  /** Hora prevista legible, con el día: «vie 11 dic · 06:00». */
  eta: string;
  arrival: string;
  departure: string;
  minutes: number;
  remainingFuel: number;
  drivingLeft: string;
  done: boolean;
  number?: number;
  orderId?: string;
  freshness?: number;
}

export interface Trip {
  id: string;
  truck: string;
  name: string;
  driver: string;
  status: EstadoRuta;
  date: string;
  corridor: string;
  distance: string;
  duration: string;
  fuel: string;
  cost: number;
  alert?: string;
  path: Position[];
  /** Vuelta en vacío a la base, después de la última entrega. */
  returnPath: Position[];
  stops: Stop[];
  nextStop: string;
  /** Tramos de carretera entre base y entregas consecutivas (OSRM). */
  legs: Paso[][];
}

const kinds: Record<TipoParada, StopKind> = {
  base: 'base', entrega: 'delivery', pausa: 'break', repostaje: 'fuel', descanso: 'rest',
};

export function tripFromRoute(route: RutaDetalle): Trip {
  return {
    id: route.id,
    truck: route.camion,
    name: route.nombre,
    driver: route.conductor,
    status: route.estado,
    date: route.salida,
    corridor: route.corredor,
    distance: km(route.km),
    duration: duracion(route.horas),
    fuel: `${num(route.litros)} L`,
    cost: route.coste,
    alert: route.alerta,
    path: route.geometria,
    returnPath: route.geometriaVuelta ?? [],
    nextStop: route.siguienteParada,
    legs: route.tramos.map(({ steps }) => steps),
    stops: route.paradas.map((stop): Stop => ({
      id: stop.id,
      kind: kinds[stop.tipo],
      title: stop.titulo,
      detail: stop.detalle,
      at: stop.at,
      eta: fechaHora(stop.id === 'start' ? stop.salida : stop.llegada),
      arrival: stop.llegada,
      departure: stop.salida,
      minutes: stop.minutos,
      remainingFuel: stop.combustible,
      drivingLeft: duracion(stop.conduccionRestante / 3600),
      done: stop.completada,
      number: stop.numero,
      orderId: stop.pedido,
      freshness: stop.frescura,
    })),
  };
}

export function routeGeometry(trip: Trip): LineString {
  return { type: 'LineString', coordinates: trip.path };
}

export function returnGeometry(trip: Trip): LineString {
  return { type: 'LineString', coordinates: trip.returnPath };
}
