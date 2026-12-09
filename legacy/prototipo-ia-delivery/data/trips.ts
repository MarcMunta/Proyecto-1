import type { LineString, Position } from 'geojson';
import { type TruckId } from './demo';
import lines from './route-lines.json';

export type StopKind = 'base' | 'delivery' | 'break' | 'fuel';
export type Coordinate = [longitude: number, latitude: number];

export interface Stop {
  id: string;
  kind: StopKind;
  title: string;
  detail: string;
  at: Coordinate;
  eta: string;
  minutes: number;
  remainingFuel: number;
  drivingLeft: string;
  number?: number;
  orderId?: string;
}

export interface Trip {
  truck: TruckId;
  name: string;
  driver: string;
  status: 'En ruta' | 'Programada';
  date: string;
  corridor: string;
  distance: string;
  duration: string;
  fuel: string;
  tolls: string;
  alert?: string;
  path: Position[];
  stops: Stop[];
  nextStop: string;
}

const mataro: Coordinate = [2.4376, 41.5284];
const base = (id: 'start' | 'end', eta: string, remainingFuel: number, drivingLeft: string): Stop => ({
  id, kind: 'base', title: 'Base de Mataró',
  detail: id === 'start' ? 'Salida de la base' : 'Fin de ruta · regreso a base',
  at: mataro, eta, minutes: 0, remainingFuel, drivingLeft,
});

export const trips: Trip[] = [
  {
    truck: 'CAM-01', name: 'Costa Brava', driver: 'Lucía Ferrer', status: 'En ruta', date: '2026-11-19',
    corridor: 'Mataró · Girona · Figueres · Olot', distance: '267,5 km', duration: '6 h 10 min',
    fuel: '64,2 L', tolls: '0,00 €', alert: 'Obras de ejemplo en la N-260. El retraso simulado de 12 min ya está incluido en la ETA de Olot.',
    path: lines['costa-brava'].coordinates, nextStop: 'figueres',
    stops: [
      base('start', '08:00', 118, '9 h'),
      { id: 'girona', kind: 'delivery', number: 1, title: 'Girona', detail: 'Mercat del Gironès', at: [2.8212, 41.974], eta: '09:15', minutes: 15, remainingFuel: 101, drivingLeft: '7 h 45 min', orderId: 'P-10584' },
      { id: 'figueres', kind: 'delivery', number: 2, title: 'Figueres', detail: 'Bio Mercat Empordà', at: [2.9665, 42.258], eta: '10:30', minutes: 15, remainingFuel: 91, drivingLeft: '6 h 45 min', orderId: 'P-10583' },
      { id: 'olot', kind: 'delivery', number: 3, title: 'Olot', detail: 'Comercial Garrotxa', at: [2.4923, 42.181], eta: '11:45', minutes: 15, remainingFuel: 78, drivingLeft: '5 h 57 min', orderId: 'P-10582' },
      { id: 'vic', kind: 'break', title: 'Área de Vic', detail: 'Pausa del conductor', at: [2.2387, 41.9262], eta: '12:35', minutes: 45, remainingFuel: 68, drivingLeft: '5 h 22 min' },
      base('end', '14:10', 54, '4 h 32 min'),
    ],
  },
  {
    truck: 'CAM-02', name: 'Corredor sur', driver: 'Álex Riera', status: 'En ruta', date: '2026-11-19',
    corridor: 'Mataró · Barcelona · Tarragona · Reus', distance: '306,0 km', duration: '6 h 20 min',
    fuel: '73,4 L', tolls: 'Tarifa pendiente', path: lines['corredor-sur'].coordinates, nextStop: 'tarragona',
    stops: [
      base('start', '07:45', 82, '9 h'),
      { id: 'barcelona', kind: 'delivery', number: 1, title: 'Barcelona', detail: 'Distribucions Litoral', at: [2.1264, 41.3313], eta: '08:40', minutes: 20, remainingFuel: 69, drivingLeft: '8 h 05 min', orderId: 'P-10581' },
      { id: 'vilafranca', kind: 'fuel', title: 'Área de Vilafranca', detail: 'Repostaje · 40 L previstos', at: [1.6881, 41.3343], eta: '09:45', minutes: 15, remainingFuel: 98, drivingLeft: '7 h 20 min' },
      { id: 'tarragona', kind: 'delivery', number: 2, title: 'Tarragona', detail: 'Mercat del Francolí', at: [1.2101, 41.1187], eta: '10:50', minutes: 20, remainingFuel: 84, drivingLeft: '6 h 30 min', orderId: 'P-10580' },
      { id: 'reus', kind: 'delivery', number: 3, title: 'Reus', detail: 'Central Baix Camp', at: [1.1094, 41.1498], eta: '11:45', minutes: 20, remainingFuel: 80, drivingLeft: '5 h 55 min', orderId: 'P-10579' },
      base('end', '14:05', 49, '3 h 55 min'),
    ],
  },
  {
    truck: 'CAM-03', name: 'Pirineos', driver: 'Marta Soler', status: 'Programada', date: '2026-11-20',
    corridor: 'Mataró · La Seu d’Urgell · Andorra la Vella', distance: '429,3 km', duration: '7 h 50 min',
    fuel: '103,0 L', tolls: 'Tarifa pendiente', path: lines.pirineos.coordinates, nextStop: 'start',
    stops: [
      base('start', '08:30', 152, '9 h'),
      { id: 'manresa', kind: 'break', title: 'Área de Manresa', detail: 'Pausa del conductor', at: [1.831, 41.741], eta: '09:30', minutes: 30, remainingFuel: 132, drivingLeft: '8 h' },
      { id: 'urgell', kind: 'delivery', number: 1, title: 'La Seu d’Urgell', detail: 'Mercat Alt Urgell', at: [1.4596, 42.3547], eta: '11:10', minutes: 20, remainingFuel: 108, drivingLeft: '6 h 50 min', orderId: 'P-10578' },
      { id: 'andorra', kind: 'delivery', number: 2, title: 'Andorra la Vella', detail: 'Central del Valira', at: [1.5143, 42.5049], eta: '12:00', minutes: 25, remainingFuel: 101, drivingLeft: '6 h 20 min', orderId: 'P-10577' },
      base('end', '16:20', 49, '3 h 04 min'),
    ],
  },
];

export function routeGeometry(trip: Trip): LineString {
  return { type: 'LineString', coordinates: trip.path };
}
