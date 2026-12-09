import type { Paso as RecordedStep } from '../api';
import { currentLocale, ms } from '../format';
import { idiomaActual, textos } from '../i18n';
import { buildSimulation } from './simulation';
import type { Coordinate, Stop, Trip } from './trips';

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

// Indicaciones giro a giro. Se leen al construir la navegación; al cambiar de idioma la vista se monta de nuevo.
const T = textos({
  es: {
    inicia: 'Inicia la marcha',
    cambioSentido: 'Haz un cambio de sentido',
    rotondaSalida: (n: number) => `En la rotonda, toma la salida ${n}`,
    entraRotonda: 'Entra en la rotonda',
    salRotonda: 'Sal de la rotonda',
    tomaSalida: 'Toma la salida',
    tomaSalidaLado: (lado: Side) => `Toma la salida a ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    incorporate: 'Incorpórate a la vía',
    incorporateLado: (lado: Side) => `Incorpórate por ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    sigueRecto: 'Sigue recto',
    mantente: (lado: Side) => `Mantente a ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    desviate: (lado: Side) => `Desvíate ligeramente a ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    gira: (lado: Side) => `Gira a ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    continua: 'Continúa por la vía',
    continuaHacia: (lado: Side) => `Continúa hacia ${lado === 'left' ? 'la izquierda' : 'la derecha'}`,
    reanuda: 'Reanuda la marcha',
    llegado: (destino: string) => `Has llegado a ${destino}`,
    parada: (destino: string) => `Parada en ${destino}`,
    base: 'Base de Mataró',
  },
  en: {
    inicia: 'Start driving',
    cambioSentido: 'Make a U-turn',
    rotondaSalida: (n: number) => `At the roundabout, take exit ${n}`,
    entraRotonda: 'Enter the roundabout',
    salRotonda: 'Leave the roundabout',
    tomaSalida: 'Take the exit',
    tomaSalidaLado: (lado: Side) => `Take the exit on the ${lado}`,
    incorporate: 'Merge onto the road',
    incorporateLado: (lado: Side) => `Merge ${lado}`,
    sigueRecto: 'Continue straight on',
    mantente: (lado: Side) => `Keep ${lado}`,
    desviate: (lado: Side) => `Bear slightly ${lado}`,
    gira: (lado: Side) => `Turn ${lado}`,
    continua: 'Continue on the road',
    continuaHacia: (lado: Side) => `Continue ${lado}`,
    reanuda: 'Resume driving',
    llegado: (destino: string) => `You have arrived at ${destino}`,
    parada: (destino: string) => `Stop at ${destino}`,
    base: 'Mataró base',
  },
  ca: {
    inicia: 'Inicia la marxa',
    cambioSentido: 'Fes un canvi de sentit',
    rotondaSalida: (n: number) => `A la rotonda, agafa la sortida ${n}`,
    entraRotonda: 'Entra a la rotonda',
    salRotonda: 'Surt de la rotonda',
    tomaSalida: 'Agafa la sortida',
    tomaSalidaLado: (lado: Side) => `Agafa la sortida a ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    incorporate: 'Incorpora’t a la via',
    incorporateLado: (lado: Side) => `Incorpora’t per ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    sigueRecto: 'Continua recte',
    mantente: (lado: Side) => `Mantén-te a ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    desviate: (lado: Side) => `Desvia’t lleugerament a ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    gira: (lado: Side) => `Gira a ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    continua: 'Continua per la via',
    continuaHacia: (lado: Side) => `Continua cap a ${lado === 'left' ? 'l’esquerra' : 'la dreta'}`,
    reanuda: 'Reprèn la marxa',
    llegado: (destino: string) => `Has arribat a ${destino}`,
    parada: (destino: string) => `Parada a ${destino}`,
    base: 'Base de Mataró',
  },
});

export function formatDistance(metres: number) {
  const distance = new Intl.NumberFormat(currentLocale(), { maximumFractionDigits: 1 });
  return metres >= 1000 ? `${distance.format(metres / 1000)} km` : `${Math.round(metres)} m`;
}

function maneuver(step: RecordedStep): { instruction: string; icon: ManeuverIcon } {
  const t = T[idiomaActual()];
  const direction = step.modifier?.endsWith('left') ? 'left' : step.modifier?.endsWith('right') ? 'right' : 'straight';

  if (step.type === 'depart') return { instruction: t.inicia, icon: 'depart' };
  if (step.modifier === 'uturn') return { instruction: t.cambioSentido, icon: 'uturn' };

  switch (step.type) {
    case 'roundabout':
    case 'roundabout turn':
    case 'rotary':
      return { instruction: step.exit ? t.rotondaSalida(step.exit) : t.entraRotonda, icon: 'roundabout' };
    case 'exit roundabout':
    case 'exit rotary':
      return { instruction: t.salRotonda, icon: direction === 'straight' ? direction : `bear-${direction}` };
    case 'off ramp':
      return { instruction: direction === 'straight' ? t.tomaSalida : t.tomaSalidaLado(direction), icon: direction === 'straight' ? direction : `exit-${direction}` };
    case 'merge':
    case 'on ramp':
      return { instruction: direction === 'straight' ? t.incorporate : t.incorporateLado(direction), icon: direction === 'straight' ? direction : `merge-${direction}` };
    case 'fork':
      return { instruction: direction === 'straight' ? t.sigueRecto : t.mantente(direction), icon: direction === 'straight' ? direction : `fork-${direction}` };
    case 'turn':
    case 'end of road':
      if (direction === 'straight') return { instruction: t.sigueRecto, icon: direction };
      if (step.modifier?.startsWith('slight')) return { instruction: t.desviate(direction), icon: `bear-${direction}` };
      return { instruction: t.gira(direction), icon: step.modifier?.startsWith('sharp') ? `sharp-${direction}` : direction };
    default:
      return { instruction: direction === 'straight' ? t.continua : t.continuaHacia(direction), icon: direction === 'straight' ? direction : `bear-${direction}` };
  }
}

/** Paradas que delimitan los tramos de carretera: la salida de la base y cada entrega, en orden. */
export const legStops = (trip: Trip) => trip.stops.filter(({ id, kind }) => id === 'start' || kind === 'delivery');

const roadStops = new Set<Stop['kind']>(['break', 'fuel', 'rest']);
const degreesToRadians = Math.PI / 180;

function metres([lng1, lat1]: Coordinate, [lng2, lat2]: Coordinate) {
  const longitudeScale = Math.cos((lat1 + lat2) * degreesToRadians / 2);
  return 111_195 * Math.hypot((lng2 - lng1) * longitudeScale, lat2 - lat1);
}

const pathMetres = (path: Coordinate[]) => path.slice(1).reduce((sum, point, index) => sum + metres(path[index], point), 0);

/**
 * Splits a leg where the planned break, refuelling or end of day happens: the truck
 * stops on the road at the vertex closest to the stop and then resumes the same road.
 */
function stopOnRoad(steps: DrivingStep[], stop: Stop): { before: DrivingStep[]; pause: DrivingStep; after: DrivingStep[] } {
  let best = { step: steps.length - 1, vertex: 0, distance: Infinity };
  steps.forEach((step, stepIndex) => step.path.forEach((point, vertex) => {
    const distance = metres(point, stop.at);
    if (distance < best.distance) best = { step: stepIndex, vertex, distance };
  }));
  const step = steps[best.step];
  const at = step.path[best.vertex] ?? step.at;
  const pause: DrivingStep = {
    at, bearing: step.bearing, distance: 0, seconds: 0, path: [at],
    stopSeconds: stop.minutes * 60, instruction: stop.title, road: stop.detail, icon: 'arrive', stopId: stop.id,
  };
  // A stop taken right before unloading happens at the delivery itself.
  if (step.icon === 'arrive') return { before: steps.slice(0, best.step), pause, after: steps.slice(best.step) };

  const head = step.path.slice(0, best.vertex + 1);
  const tail = step.path.slice(best.vertex);
  const length = pathMetres(step.path);
  const share = length > 0 ? pathMetres(head) / length : 1;
  const before = steps.slice(0, best.step);
  if (head.length > 1) before.push({ ...step, path: head, distance: step.distance * share, seconds: step.seconds * share });
  const after = steps.slice(best.step + 1);
  if (tail.length > 1) {
    after.unshift({
      ...step, at, path: tail, distance: step.distance * (1 - share), seconds: step.seconds * (1 - share),
      instruction: T[idiomaActual()].reanuda, icon: 'depart', exit: undefined, roundaboutBearing: undefined, stopId: undefined,
    });
  }
  return { before, pause, after };
}

/**
 * OSRM times are for a car. Each stretch between two planned stops is rescaled so the
 * simulated truck takes the time the plan gives it, which already caps a truck's speed.
 * `driven` measures a stretch [first, anchor) in the simulation; by default, the OSRM time.
 */
function fitToPlan(steps: DrivingStep[], trip: Trip, driven?: (first: number, anchor: number) => number) {
  const stops = new Map(trip.stops.map((stop) => [stop.id, stop]));
  let from = stops.get('start');
  let first = 0;
  steps.forEach((step, index) => {
    const anchor = step.stopId && step.stopId !== 'start' ? stops.get(step.stopId) : undefined;
    if (!anchor) return;
    const planned = from ? (ms(anchor.arrival) - ms(from.departure)) / 1000 : 0;
    const stretch = steps.slice(first, index);
    const recorded = driven ? driven(first, index) : stretch.reduce((sum, { seconds }) => sum + seconds, 0);
    if (planned > 0 && recorded > 0) stretch.forEach((entry) => { entry.seconds *= planned / recorded; });
    first = index + 1;
    from = anchor;
  });
}

export function buildDrive(trip: Trip, target: Stop): { route: Trip; steps: DrivingStep[] } {
  const t = T[idiomaActual()];
  const stops = legStops(trip);
  const targetIndex = Math.max(1, stops.indexOf(target));
  const legs = trip.legs.slice(0, targetIndex);
  const steps = legs.flatMap((leg, index) => {
    const stop = stops[index + 1];
    const onTheWay = trip.stops
      .slice(trip.stops.indexOf(stops[index]) + 1, trip.stops.indexOf(stop))
      .filter(({ kind }) => roadStops.has(kind));
    let road = leg.map((step: RecordedStep, stepIndex): DrivingStep => {
      const arrives = step.type === 'arrive';
      const isStart = index === 0 && stepIndex === 0;
      const directions = arrives ? {
        instruction: stop === target ? t.llegado(stop.title) : t.parada(stop.title),
        icon: 'arrive' as const,
      } : maneuver(step);
      const road = arrives ? stop.detail
        : step.name || step.destination || (isStart ? t.base : '');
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
    const driven: DrivingStep[] = [];
    for (const roadStop of onTheWay) {
      const { before, pause, after } = stopOnRoad(road, roadStop);
      driven.push(...before, pause);
      road = after;
    }
    return [...driven, ...road];
  });
  fitToPlan(steps, trip);
  // Starts, turns and braking cost the simulated truck a little time: two more passes
  // bring every stretch within a second of the plan.
  for (let pass = 0; pass < 2; pass++) {
    const { stepTimes } = buildSimulation(steps);
    fitToPlan(steps, trip, (first, anchor) => stepTimes[anchor] - stepTimes[first]);
  }

  return {
    route: {
      ...trip,
      path: steps.flatMap((step) => step.path),
      // Navigation ends at the delivery: the empty run home is not part of it.
      returnPath: [],
      stops: trip.stops.slice(0, trip.stops.indexOf(stops[targetIndex]) + 1),
    },
    steps,
  };
}
