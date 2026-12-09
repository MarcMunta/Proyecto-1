import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import {
  ArrowLeft, ArrowRight, ChevronDown, ListOrdered, MapPin, Pause, Play, RotateCcw, Truck,
} from 'lucide-react';
import { deliveries, navigationLink, type Delivery } from './data/deliveries';
import { buildDrive, formatDistance, type DrivingStep } from './data/driving';
import { buildSimulation, type DriveFrame } from './data/simulation';
import { RoutePicker } from './map/RoutePicker';
import { RouteMap, type RouteMapHandle } from './map/RouteMap';
import { ManeuverGlyph } from './ManeuverGlyph';
import './driving.css';

const destinationOptions = deliveries.map(({ order, trip, stop }) => ({
  href: navigationLink(order), name: stop.title, detail: `${order.id} · ${trip.truck}`,
}));
const rates = [1, 10, 60];

function clock(seconds: number, showSeconds = false) {
  const hours = Math.floor(seconds / 3600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  const parts = showSeconds ? [hours, minutes, Math.floor(seconds) % 60] : [hours, minutes];
  const days = Math.floor(seconds / 86_400);
  return parts.map((part) => String(part).padStart(2, '0')).join(':') + (days ? ` (+${days} d)` : '');
}

function secondsLeft(seconds: number) {
  return Math.ceil(Math.max(0, seconds - 0.000001));
}

function stopTime(seconds: number) {
  const time = secondsLeft(seconds);
  return time < 60 ? `${time} s` : `${Math.floor(time / 60)} min ${time % 60} s`;
}

const distanceTick = (metres: number) => Math.round(metres < 1000 ? metres : metres / 100);

function readoutChanged(sample: DriveFrame, previous: DriveFrame, totalSeconds: number) {
  return sample.stepIndex !== previous.stepIndex
    || Math.floor(sample.elapsedSeconds) !== Math.floor(previous.elapsedSeconds)
    || Math.round(sample.speedKph) !== Math.round(previous.speedKph)
    || distanceTick(sample.metresLeft) !== distanceTick(previous.metresLeft)
    || distanceTick(sample.metresToInstruction) !== distanceTick(previous.metresToInstruction)
    || secondsLeft(sample.secondsInStop) !== secondsLeft(previous.secondsInStop)
    || secondsLeft(totalSeconds - sample.elapsedSeconds) !== secondsLeft(totalSeconds - previous.elapsedSeconds);
}

export default function DrivingView({ delivery }: { delivery: Delivery }) {
  const { route, steps } = useMemo(() => buildDrive(delivery), [delivery]);
  const simulation = useMemo(() => buildSimulation(steps), [steps]);
  const initial = useMemo(() => simulation.sample(0), [simulation]);
  const map = useRef<RouteMapHandle>(null);
  const [mapReady, setMapReady] = useState(false);
  const run = useRef<{ selectStop: (id: string) => void }>(null);
  const selectStop = useCallback((id: string) => run.current?.selectStop(id), []);
  return (
    <div className="map-experience driving-map" aria-label="Mapa de navegación">
      <header className="map-glass drive-header">
        <h1 className="sr-only">Navegación</h1>
        <a href={`#rutas/${delivery.trip.truck}`} className="driving-back" aria-label="Volver a rutas" title="Volver a rutas"><ArrowLeft size={21} /></a>
        <RoutePicker label="Cambiar destino" icon={MapPin} options={destinationOptions}
          value={navigationLink(delivery.order)} selectedDetail={delivery.order.id} />
        <span className="drive-vehicle" title={delivery.trip.driver}><Truck size={16} /> {delivery.trip.truck}</span>
      </header>
      <RouteMap immersive ref={map} trip={route} selected={delivery.stop.id} onSelect={selectStop} navigation={initial} onReady={setMapReady} />
      <DrivingRun key={delivery.order.id} ref={run} map={map} steps={steps} simulation={simulation}
        initial={initial} departureTime={route.stops[0].eta} mapReady={mapReady} />
    </div>
  );
}

function DrivingRun({ steps, simulation, initial, departureTime, mapReady, map, ref }: {
  steps: DrivingStep[];
  simulation: ReturnType<typeof buildSimulation>;
  initial: DriveFrame;
  departureTime: string;
  mapReady: boolean;
  map: RefObject<RouteMapHandle | null>;
  ref: Ref<{ selectStop: (id: string) => void }>;
}) {
  const [frame, setFrame] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [preview, setPreview] = useState(true);
  const [rate, setRate] = useState(1);
  const elapsed = useRef(0);
  const startRequest = useRef(0);
  const remaining = secondsLeft(simulation.totalSeconds - frame.elapsedSeconds);
  const [departureHours, departureMinutes] = departureTime.split(':').map(Number);
  const departure = departureHours * 3600 + departureMinutes * 60;
  const finished = frame.arrived;
  const inStop = frame.secondsInStop > 0;
  const nextInstruction = !preview && !inStop && !finished;
  const index = nextInstruction ? Math.min(frame.stepIndex + 1, steps.length - 1) : frame.stepIndex;
  const instruction = steps[index];
  const metresTravelled = simulation.totalMetres - frame.metresLeft;
  const distanceLabel = finished ? 'Destino'
    : inStop ? stopTime(frame.secondsInStop)
    : nextInstruction ? `En ${formatDistance(frame.metresToInstruction)}`
    : frame.elapsedSeconds > 0 ? 'Ahora' : 'Salida';

  useLayoutEffect(() => () => { startRequest.current++; }, []);

  useLayoutEffect(() => {
    if (!playing) return;
    const startTime = elapsed.current;
    let start: number | undefined;
    let raf = 0;
    let lastPosition = simulation.sample(startTime);
    let lastReadout = lastPosition;

    const tick = (timestamp: number) => {
      start ??= timestamp;
      elapsed.current = Math.min(simulation.totalSeconds, startTime + Math.max(0, timestamp - start) * rate / 1000);
      const sample = simulation.sample(elapsed.current);
      if (sample.progress !== lastPosition.progress || sample.bearing !== lastPosition.bearing) {
        map.current?.moveVehicle(sample);
        lastPosition = sample;
      }
      if (sample.arrived || readoutChanged(sample, lastReadout, simulation.totalSeconds)) {
        setFrame(sample);
        lastReadout = sample;
      }
      if (sample.arrived) setPlaying(false);
      else raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [playing, rate, simulation, map]);

  const jumpTo = useCallback((next: number) => {
    startRequest.current++;
    setPreparing(false);
    elapsed.current = simulation.stepTimes[next];
    const sample = simulation.sample(elapsed.current);
    setFrame(sample);
    setPlaying(false);
    setPreview(true);
    map.current?.moveVehicle(sample, true);
  }, [simulation, map]);

  const selectStop = useCallback((id: string) => {
    const next = steps.findIndex(({ stopId }) => id === stopId);
    if (next !== -1) jumpTo(next);
  }, [jumpTo, steps]);
  useImperativeHandle(ref, () => ({ selectStop }), [selectStop]);

  const togglePlayback = async () => {
    if (playing) {
      const sample = simulation.sample(elapsed.current);
      setFrame(sample);
      map.current?.moveVehicle(sample);
      setPlaying(false);
      return;
    }
    if (preparing || !mapReady) return;
    const request = ++startRequest.current;
    if (finished) elapsed.current = 0;
    const sample = simulation.sample(elapsed.current);
    setFrame(sample);
    const approach = map.current?.moveVehicle(sample, true);
    if (approach) {
      setPreparing(true);
      await approach;
      if (request !== startRequest.current) return;
      setPreparing(false);
    }
    setPreview(false);
    setPlaying(true);
  };

  return (
    <>
      <div className="map-glass maneuver" data-route-enter data-maneuver={finished || inStop ? 'stop' : 'moving'}>
        <div className="maneuver-symbol" data-exit={instruction.exit ? '' : undefined}>
          <ManeuverGlyph icon={instruction.icon} roundaboutBearing={instruction.roundaboutBearing} />
          {instruction.exit && (
            <span className="maneuver-exit" aria-hidden="true">Salida <strong>{instruction.exit}</strong></span>
          )}
        </div>
        <div className="maneuver-content">
          <span className="maneuver-distance">{distanceLabel}</span>
          <div className="maneuver-copy" aria-live="polite" aria-atomic="true">
            <h2>{instruction.instruction}</h2>
            {(instruction.road || instruction.roadRef) && (
              <p className="maneuver-road">
                {instruction.roadRef && <span className="maneuver-road-ref">{instruction.roadRef}</span>}
                {instruction.road && <span>{instruction.road}</span>}
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="map-glass speedometer" aria-label="Velocidad del camión">
        <strong>{playing ? Math.round(frame.speedKph) : 0}</strong><span>km/h</span>
      </div>
      <div className="map-glass drive-dock" data-route-enter>
        <progress className="drive-progress" aria-label="Avance del trayecto" value={metresTravelled} max={Math.max(1, simulation.totalMetres)} />
        <dl className="drive-metrics" aria-label="Datos de la simulación">
          <div><dt>Llegada</dt><dd>{clock(departure + simulation.totalSeconds)}</dd></div>
          <div><dt>Restante</dt><dd>{clock(remaining, true)}</dd></div>
          <div><dt>Distancia</dt><dd>{formatDistance(frame.metresLeft)}</dd></div>
        </dl>
        <div className="drive-dock-actions">
          <button type="button" className="button button--primary driving-play" onClick={togglePlayback} disabled={!mapReady || preparing}>
            {playing ? <Pause size={18} /> : finished ? <RotateCcw size={18} /> : <Play size={18} />}
            {!mapReady ? 'Cargando mapa…' : preparing ? 'Preparando salida…' : playing ? 'Pausar'
              : finished ? 'Repetir simulación' : frame.elapsedSeconds === 0 ? 'Iniciar simulación' : 'Reanudar'}
          </button>
          <fieldset className="simulation-rate" title="Ritmo de la simulación">
            <legend className="sr-only">Ritmo de la simulación</legend>
            {rates.map((speed) => (
              <label key={speed}>
                <input className="sr-only" type="radio" name="simulation-rate" value={speed}
                  checked={rate === speed} onChange={() => setRate(speed)} />
                <span>{speed}×</span>
              </label>
            ))}
          </fieldset>
        </div>
      </div>
      <aside className="map-inspector drive-inspector" aria-label="Indicaciones y recorrido">
        <details className="map-glass map-disclosure" open={window.matchMedia('(min-width: 900px)').matches || undefined}>
          <summary><ListOrdered size={18} /><strong>Próximas indicaciones</strong><ChevronDown size={17} /></summary>
          <div className="map-disclosure-body">
            {finished ? <p className="driving-end">Fin de la simulación.</p> : (
            <ol className="drive-step-list" start={index + 2} data-route-enter>
                {steps.slice(index + 1, index + 4).map((entry, offset) => {
                  const target = index + offset + 1;
                  const distance = Math.max(0, simulation.stepMetres[target] - metresTravelled);
                  return (
                    <li key={target}>
                      <button type="button" onClick={() => jumpTo(target)}>
                        <span className="next-symbol"><ManeuverGlyph icon={entry.icon} roundaboutBearing={entry.roundaboutBearing} /></span>
                        <span className="next-copy">
                          <strong>{entry.instruction}</strong>
                          {(entry.roadRef || entry.road) && <small>{[entry.roadRef, entry.road].filter(Boolean).join(' · ')}</small>}
                        </span>
                        <span className="next-distance">{formatDistance(distance)}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            <div className="drive-inspector-footer">
              <div className="drive-clock"><span>Hora simulada</span><time>{clock(departure + frame.elapsedSeconds, true)}</time></div>
              <div className="drive-step-buttons" aria-label="Cambiar indicación" role="group">
                <button type="button" onClick={() => jumpTo(index - 1)} disabled={index === 0} aria-label="Indicación anterior"><ArrowLeft size={17} /></button>
                <button type="button" onClick={() => jumpTo(index + 1)} disabled={finished} aria-label="Siguiente indicación"><ArrowRight size={17} /></button>
              </div>
            </div>
          </div>
        </details>
      </aside>
    </>
  );
}
