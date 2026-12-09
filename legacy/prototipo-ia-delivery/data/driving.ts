import driveLegs from './drive-legs.json';
import type { Delivery } from './deliveries';
import type { Coordinate, Trip } from './trips';

interface RecordedStep {
  type: string;
  modifier?: string;
  at: number[];
  bearing: number;
  distance: number;
  seconds: number;
  path: number[][];
  exit?: number;
  // Exit heading relative to the approach, in clockwise degrees.
  roundaboutBearing?: number;
  name?: string;
  ref?: string;
  destination?: string;
}

type Side = 'left' | 'right';
export type ManeuverIcon = Side | 'straight' | 'roundabout' | 'arrive' | 'depart' | 'uturn'
  | `bear-${Side}` | `sharp-${Side}` | `merge-${Side}` | `exit-${Side}` | `fork-${Side}`;

export interface DrivingStep {
  at: Coordinate;
  bearing: number;
  distance: number;
  seconds: number;
  path: Coordinate[];
  stopSeconds: number;
  instruction: string;
  road: string;
  icon: ManeuverIcon;
  roadRef?: string;
  exit?: number;
  roundaboutBearing?: number;
  stopId?: string;
}

const distanceFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 1 });

export function formatDistance(metres: number) {
  return metres >= 1000 ? `${distanceFormat.format(metres / 1000)} km` : `${Math.round(metres)} m`;
}

function maneuver(step: RecordedStep): { instruction: string; icon: ManeuverIcon } {
  const direction = step.modifier?.endsWith('left') ? 'left' : step.modifier?.endsWith('right') ? 'right' : 'straight';
  const side = direction === 'left' ? 'la izquierda' : 'la derecha';

  if (step.type === 'depart') return { instruction: 'Inicia la marcha', icon: 'depart' };
  if (step.modifier === 'uturn') return { instruction: 'Haz un cambio de sentido', icon: 'uturn' };

  switch (step.type) {
    case 'roundabout':
    case 'roundabout turn':
    case 'rotary':
      return { instruction: step.exit ? `En la rotonda, toma la salida ${step.exit}` : 'Entra en la rotonda', icon: 'roundabout' };
    case 'exit roundabout':
    case 'exit rotary':
      return { instruction: 'Sal de la rotonda', icon: direction === 'straight' ? direction : `bear-${direction}` };
    case 'off ramp':
      return { instruction: direction === 'straight' ? 'Toma la salida' : `Toma la salida a ${side}`, icon: direction === 'straight' ? direction : `exit-${direction}` };
    case 'merge':
    case 'on ramp':
      return { instruction: direction === 'straight' ? 'Incorpórate a la vía' : `Incorpórate por ${side}`, icon: direction === 'straight' ? direction : `merge-${direction}` };
    case 'fork':
      return { instruction: direction === 'straight' ? 'Sigue recto' : `Mantente a ${side}`, icon: direction === 'straight' ? direction : `fork-${direction}` };
    case 'turn':
    case 'end of road':
      if (direction === 'straight') return { instruction: 'Sigue recto', icon: direction };
      if (step.modifier?.startsWith('slight')) return { instruction: `Desvíate ligeramente a ${side}`, icon: `bear-${direction}` };
      return { instruction: `Gira a ${side}`, icon: step.modifier?.startsWith('sharp') ? `sharp-${direction}` : direction };
    default:
      return { instruction: direction === 'straight' ? 'Continúa por la vía' : `Continúa hacia ${side}`, icon: direction === 'straight' ? direction : `bear-${direction}` };
  }
}

export function buildDrive({ trip, stop: target }: Delivery): { route: Trip; steps: DrivingStep[] } {
  const targetIndex = trip.stops.indexOf(target);
  const legs = driveLegs[trip.truck].slice(0, targetIndex);
  const steps = legs.flatMap((leg, index) => {
    const stop = trip.stops[index + 1];
    return leg.steps.map((step: RecordedStep, stepIndex): DrivingStep => {
      const arrives = step.type === 'arrive';
      const isStart = index === 0 && stepIndex === 0;
      const directions = arrives ? {
        instruction: stop === target ? `Has llegado a ${stop.title}` : `Parada en ${stop.title}`,
        icon: 'arrive' as const,
      } : maneuver(step);
      const road = arrives ? stop.detail
        : step.name || step.destination || (isStart ? 'Base de Mataró' : '');
      return {
        ...directions, at: [step.at[0], step.at[1]], bearing: step.bearing,
        distance: step.distance, seconds: step.seconds, path: step.path.map(([lng, lat]) => [lng, lat]),
        stopSeconds: arrives && stop !== target ? stop.minutes * 60 : 0,
        road, roadRef: arrives || step.ref === road ? undefined : step.ref,
        exit: directions.icon === 'roundabout' ? step.exit : undefined,
        roundaboutBearing: directions.icon === 'roundabout' ? step.roundaboutBearing : undefined,
        stopId: arrives ? stop.id : isStart ? 'start' : undefined,
      };
    });
  });

  return {
    route: { ...trip, path: steps.flatMap((step) => step.path), stops: trip.stops.slice(0, targetIndex + 1) },
    steps,
  };
}
