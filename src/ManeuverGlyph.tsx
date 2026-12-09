import type { ManeuverIcon } from './data/driving';

type Glyph = Exclude<ManeuverIcon, 'left' | `${string}-left` | 'roundabout'>;

const paths: Record<Glyph, { route: string; branch?: string }> = {
  right: { route: 'M10 31V18a6 6 0 0 1 6-6h15m-7-7 7 7-7 7' },
  straight: { route: 'M18 31V5m-7 7 7-7 7 7' },
  'bear-right': { route: 'M11 31v-8a9 9 0 0 1 2.6-6.4L26 4m-8 0h8v8' },
  'sharp-right': { route: 'M9 31V10a3 3 0 0 1 5.2-2L28 23m-9-.4 9 .4.4-9' },
  'merge-right': { route: 'M8 31c0-10 13-12 13-21V5m-6 6 6-6 6 6', branch: 'M21 31V12' },
  'exit-right': { route: 'M9 31v-7c0-6 3.5-9.3 9-13l10-7m-8 0 8 0-1.5 8', branch: 'M9 24V5' },
  'fork-right': { route: 'M18 31v-7c0-5 5-11 11-17m-8 0h8v8', branch: 'M18 24c0-5-5-11-11-17' },
  arrive: { route: 'M18 31S8 24 8 14a10 10 0 1 1 20 0c0 10-10 17-10 17Zm0-21a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z' },
  depart: { route: 'M18 4 30 29l-12-6-12 6L18 4Z' },
  uturn: { route: 'M27 31V12a8 8 0 0 0-16 0v12m-6-6 6 6 6-6' },
};

const roundaboutCenter = [18, 17] as const;
const roundaboutRadius = 8.5;

function roundaboutPoint(bearing: number, radius: number) {
  const radians = bearing * Math.PI / 180;
  return [roundaboutCenter[0] + Math.sin(radians) * radius, roundaboutCenter[1] - Math.cos(radians) * radius];
}

function roundaboutPath(exitBearing?: number) {
  // Travel counterclockwise from the bottom of the circle, as on these routes in Spain.
  const entry = 'M14.5 32V30Q14.5 25.5 18 25.5';
  if (exitBearing === undefined) {
    // A circulation arrow keeps the symbol informative when the exit bearing is unavailable.
    return `${entry}A8.5 8.5 0 1 0 9.5 17v4m-4-3 4 4 4-4`;
  }

  const arcEndBearing = exitBearing + 18;
  const arcEnd = roundaboutPoint(arcEndBearing, roundaboutRadius);
  const exit = roundaboutPoint(exitBearing, roundaboutRadius);
  const stem = roundaboutPoint(exitBearing, 11.5);
  const tip = roundaboutPoint(exitBearing, 15);
  const arcDegrees = (180 - arcEndBearing + 360) % 360;
  const largeArc = Number(arcDegrees > 180);

  return `${entry}A${roundaboutRadius} ${roundaboutRadius} 0 ${largeArc} 0 ${arcEnd.join(' ')}Q${exit.join(' ')} ${stem.join(' ')}L${tip.join(' ')}`;
}

export function ManeuverGlyph({ icon, roundaboutBearing }: { icon: ManeuverIcon; roundaboutBearing?: number }) {
  const roundabout = icon === 'roundabout';
  const mirrored = icon === 'left' || icon.endsWith('-left');
  const glyph = roundabout ? undefined : paths[icon.replace(/left$/, 'right') as Glyph];
  const sector = roundaboutBearing === undefined ? undefined : Math.round(roundaboutBearing / 45) * 45 % 360;
  // Separate the exit stroke from the approach when they share the same compass sector.
  const exitBearing = sector === 180 ? 220 : sector;

  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" focusable="false" data-maneuver={icon}>
      <g transform={mirrored ? 'translate(36) scale(-1 1)' : undefined}
        stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round">
        {roundabout && <circle cx={roundaboutCenter[0]} cy={roundaboutCenter[1]} r={roundaboutRadius} strokeWidth={1.8} opacity={.45} />}
        {glyph?.branch && <path d={glyph.branch} opacity={.42} />}
        <path d={glyph?.route ?? roundaboutPath(exitBearing)} />
        {roundabout && exitBearing !== undefined && (
          <path d="M14.5 5.5 18 2l3.5 3.5" transform={`rotate(${exitBearing} ${roundaboutCenter.join(' ')})`} />
        )}
      </g>
    </svg>
  );
}
