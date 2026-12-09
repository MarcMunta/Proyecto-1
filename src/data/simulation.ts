import type { DrivingStep } from './driving';
import type { Coordinate } from './trips';

// Trucks over 3.5 t carry a 90 km/h limiter.
const maxSpeed = 90 / 3.6;
const acceleration = 0.8;
const braking = 1.4;
const degreesToRadians = Math.PI / 180;
const metresPerDegree = 111_195;

type RoadStep = Pick<DrivingStep, 'at' | 'bearing' | 'path' | 'distance' | 'seconds' | 'stopSeconds' | 'icon'>;

interface SpeedProfile {
  entrySpeed: number;
  peakSpeed: number;
  accelerationTime: number;
  accelerationDistance: number;
  cruiseTime: number;
  cruiseDistance: number;
}

interface Interval {
  startTime: number;
  endTime: number;
  startMetres: number;
  endMetres: number;
  profile?: SpeedProfile;
}

export interface DriveFrame {
  at: Coordinate;
  bearing: number;
  stepIndex: number;
  elapsedSeconds: number;
  metresLeft: number;
  progress: number;
  metresToInstruction: number;
  secondsInStop: number;
  /** Length of the stop the truck is in, or 0 while it moves. */
  stopSeconds: number;
  /** Time at the wheel so far: breaks, rests and unloading are not driving. */
  drivingSeconds: number;
  speedKph: number;
  arrived: boolean;
}

function measure([lng1, lat1]: Coordinate, [lng2, lat2]: Coordinate) {
  const longitudeScale = Math.cos((lat1 + lat2) * degreesToRadians / 2);
  return metresPerDegree * Math.hypot((lng2 - lng1) * longitudeScale, lat2 - lat1);
}

function lastAtOrBefore(values: number[], target: number) {
  let lower = 0;
  let upper = values.length - 1;
  while (lower < upper) {
    const middle = Math.ceil((lower + upper) / 2);
    if (values[middle] <= target) lower = middle;
    else upper = middle - 1;
  }
  return lower;
}

function turnSpeed(step: RoadStep) {
  switch (step.icon) {
    case 'depart':
    case 'arrive':
      return 0;
    case 'uturn':
      return 4;
    case 'roundabout':
    case 'sharp-left':
    case 'sharp-right':
      return 6;
    case 'left':
    case 'right':
    case 'bear-left':
    case 'bear-right':
    case 'fork-left':
    case 'fork-right':
    case 'merge-left':
    case 'merge-right':
    case 'exit-left':
    case 'exit-right':
      return 8;
    default:
      return maxSpeed;
  }
}

export function buildSimulation(steps: RoadStep[]) {
  const points: Coordinate[] = [steps[0].path[0] ?? steps[0].at];
  const distances = [0];
  const projected = [0];
  const boundaries = [0];
  for (const step of steps) {
    for (const point of step.path) {
      const previous = points[points.length - 1];
      const length = measure(previous, point);
      if (length === 0) continue;
      points.push(point);
      distances.push(distances[distances.length - 1] + length);
      // Mapbox's line progress is measured in Mercator rather than ground metres.
      const northing = Math.asinh(Math.tan(point[1] * degreesToRadians))
        - Math.asinh(Math.tan(previous[1] * degreesToRadians));
      projected.push(projected[projected.length - 1] + Math.hypot((point[0] - previous[0]) * degreesToRadians, northing));
    }
    boundaries.push(distances[distances.length - 1]);
  }

  const totalMetres = boundaries[steps.length];
  const mapLength = projected[projected.length - 1];
  const lengths = steps.map((_, index) => boundaries[index + 1] - boundaries[index]);
  const cruise = steps.map((step, index) => lengths[index] > 0
    ? Math.min(maxSpeed, Math.max(2.5, step.distance / Math.max(1, step.seconds)))
    : 0);

  // Bound the speed at each maneuver by the neighboring roads, then work in both
  // directions so the truck can reach the next speed over the available distance.
  const speeds = [0, ...steps.slice(1).map((step, index) => Math.min(cruise[index], cruise[index + 1], turnSpeed(step))), 0];
  for (let index = 0; index < lengths.length; index++) {
    speeds[index + 1] = Math.min(speeds[index + 1], Math.sqrt(speeds[index] ** 2 + 2 * acceleration * lengths[index]));
  }
  for (let index = lengths.length - 1; index >= 0; index--) {
    speeds[index] = Math.min(speeds[index], Math.sqrt(speeds[index + 1] ** 2 + 2 * braking * lengths[index]));
  }

  let totalSeconds = 0;
  let stoppedSeconds = 0;
  const stoppedBefore: number[] = [];
  const intervals: Interval[] = steps.map((step, index) => {
    const startTime = totalSeconds;
    const startMetres = boundaries[index];
    const endMetres = boundaries[index + 1];
    const length = lengths[index];
    stoppedBefore.push(stoppedSeconds);
    if (length === 0) {
      totalSeconds += step.stopSeconds;
      stoppedSeconds += step.stopSeconds;
      return { startTime, endTime: totalSeconds, startMetres, endMetres };
    }

    const entrySpeed = speeds[index];
    const exitSpeed = speeds[index + 1];
    const peakSpeed = Math.min(cruise[index], Math.sqrt(
      (2 * acceleration * braking * length + braking * entrySpeed ** 2 + acceleration * exitSpeed ** 2)
      / (acceleration + braking),
    ));
    const accelerationTime = Math.max(0, (peakSpeed - entrySpeed) / acceleration);
    const accelerationDistance = (entrySpeed + peakSpeed) * accelerationTime / 2;
    const brakeTime = Math.max(0, (peakSpeed - exitSpeed) / braking);
    const brakeDistance = (peakSpeed + exitSpeed) * brakeTime / 2;
    const cruiseDistance = Math.max(0, length - accelerationDistance - brakeDistance);
    const cruiseTime = cruiseDistance / peakSpeed;
    totalSeconds += accelerationTime + cruiseTime + brakeTime;

    return {
      startTime, endTime: totalSeconds, startMetres, endMetres,
      profile: { entrySpeed, peakSpeed, accelerationTime, accelerationDistance, cruiseTime, cruiseDistance },
    };
  });
  const stepTimes = intervals.map(({ startTime }) => startTime);

  function pointAt(metres: number): Coordinate {
    const index = lastAtOrBefore(distances, metres);
    if (index === points.length - 1) return points[index];
    const fraction = (metres - distances[index]) / (distances[index + 1] - distances[index]);
    const [lng, lat] = points[index];
    const [nextLng, nextLat] = points[index + 1];
    return [lng + (nextLng - lng) * fraction, lat + (nextLat - lat) * fraction];
  }

  function sample(seconds: number): DriveFrame {
    const elapsedSeconds = Math.max(0, Math.min(totalSeconds, seconds));
    const stepIndex = lastAtOrBefore(stepTimes, elapsedSeconds);
    const interval = intervals[stepIndex];
    const time = elapsedSeconds - interval.startTime;
    const profile = interval.profile;
    let metres = interval.startMetres;
    let speed = 0;
    if (profile) {
      const { entrySpeed, peakSpeed, accelerationTime, accelerationDistance, cruiseTime, cruiseDistance } = profile;
      if (time <= accelerationTime) {
        speed = entrySpeed + acceleration * time;
        metres += (entrySpeed + speed) * time / 2;
      } else if (time <= accelerationTime + cruiseTime) {
        speed = peakSpeed;
        metres += accelerationDistance + peakSpeed * (time - accelerationTime);
      } else {
        const brakingTime = time - accelerationTime - cruiseTime;
        speed = Math.max(0, peakSpeed - braking * brakingTime);
        metres += accelerationDistance + cruiseDistance + (peakSpeed + speed) * brakingTime / 2;
      }
    }
    metres = Math.min(metres, interval.endMetres);

    const at = pointAt(metres);
    const before = pointAt(Math.max(0, metres - 8));
    const after = pointAt(Math.min(totalMetres, metres + 18));
    const east = (after[0] - before[0]) * Math.cos(at[1] * degreesToRadians);
    const north = after[1] - before[1];
    const bearing = east || north ? Math.atan2(east, north) / degreesToRadians : steps[stepIndex].bearing;
    const vertex = lastAtOrBefore(distances, metres);
    const mapPosition = vertex === points.length - 1 ? mapLength : projected[vertex]
      + (projected[vertex + 1] - projected[vertex]) * (metres - distances[vertex]) / (distances[vertex + 1] - distances[vertex]);

    return {
      at, bearing, stepIndex, elapsedSeconds, metresLeft: totalMetres - metres,
      progress: mapLength > 0 ? mapPosition / mapLength : 0,
      metresToInstruction: interval.endMetres - metres,
      secondsInStop: profile ? 0 : Math.max(0, interval.endTime - elapsedSeconds),
      stopSeconds: profile ? 0 : interval.endTime - interval.startTime,
      drivingSeconds: elapsedSeconds - stoppedBefore[stepIndex] - (profile ? 0 : time),
      speedKph: speed * 3.6, arrived: elapsedSeconds >= totalSeconds,
    };
  }

  return { stepTimes, stepMetres: boundaries, totalMetres, totalSeconds, drivingSeconds: totalSeconds - stoppedSeconds, sample };
}
