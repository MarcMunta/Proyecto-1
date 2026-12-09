import { useCallback, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import {
  ArrowLeft, ArrowRight, ChevronDown, ListOrdered, MapPin, Pause, Play, RotateCcw, Truck,
} from 'lucide-react';
import { ApiError, useApi, type PedidoDetalle, type RutaDetalle } from './api';
import { buildDrive, formatDistance, legStops, type DrivingStep } from './data/driving';
import { buildSimulation, type DriveFrame } from './data/simulation';
import { tripFromRoute, type Stop, type Trip } from './data/trips';
import { RoutePicker } from './map/RoutePicker';
import { RouteMap, type RouteMapHandle } from './map/RouteMap';
import { ManeuverGlyph } from './ManeuverGlyph';
import { navigationLink, routeLink } from './Routes';
import { Failure, Loading } from './ui';
import { textos, useTextos } from './i18n';
import './driving.css';

const T = textos({
  es: {
    missingOrder: 'Falta el pedido. Abre la navegación desde una ruta o desde la ficha de un pedido.',
    loading: (code: string) => `Cargando la ruta del pedido ${code}…`,
    noStop: (code: string, route: string) => `El pedido ${code} no tiene parada en la ruta ${route}.`,
    navMap: 'Mapa de navegación',
    navToOrder: (order: string) => `Navegación al pedido ${order}`,
    backToRoute: (route: string) => `Volver a la ruta ${route}`,
    backTip: 'Volver a la ruta',
    changeDestination: 'Cambiar destino',
    driver: (name: string) => `Conductor: ${name}`,
    exit: 'Salida',
    destination: 'Destino', now: 'Ahora', start: 'Salida',
    inDistance: (distance: string) => `En ${distance}`,
    speedLabel: 'Velocidad del camión',
    progress: 'Avance del trayecto',
    tripData: 'Datos del trayecto',
    expectedArrival: 'Llegada prevista',
    drivingLeft: 'Conducción restante',
    distance: 'Distancia',
    loadingMap: 'Cargando mapa…', preparing: 'Preparando salida…', pause: 'Pausar',
    repeat: 'Repetir simulación', startSim: 'Iniciar simulación', resume: 'Reanudar',
    rate: 'Ritmo de la simulación',
    directionsAndRoute: 'Indicaciones y recorrido',
    nextDirections: 'Próximas indicaciones',
    endOfSim: 'Fin de la simulación.',
    atWheel: 'Al volante',
    changeDirection: 'Cambiar indicación',
    previous: 'Indicación anterior', next: 'Siguiente indicación',
  },
  en: {
    missingOrder: 'The order is missing. Open navigation from a route or from an order’s page.',
    loading: (code: string) => `Loading the route for order ${code}…`,
    noStop: (code: string, route: string) => `Order ${code} has no stop on route ${route}.`,
    navMap: 'Navigation map',
    navToOrder: (order: string) => `Navigation to order ${order}`,
    backToRoute: (route: string) => `Back to route ${route}`,
    backTip: 'Back to the route',
    changeDestination: 'Change destination',
    driver: (name: string) => `Driver: ${name}`,
    exit: 'Exit',
    destination: 'Destination', now: 'Now', start: 'Departure',
    inDistance: (distance: string) => `In ${distance}`,
    speedLabel: 'Truck speed',
    progress: 'Journey progress',
    tripData: 'Journey details',
    expectedArrival: 'Estimated arrival',
    drivingLeft: 'Driving time left',
    distance: 'Distance',
    loadingMap: 'Loading map…', preparing: 'Getting ready to set off…', pause: 'Pause',
    repeat: 'Replay simulation', startSim: 'Start simulation', resume: 'Resume',
    rate: 'Simulation speed',
    directionsAndRoute: 'Directions and route',
    nextDirections: 'Upcoming directions',
    endOfSim: 'End of the simulation.',
    atWheel: 'At the wheel',
    changeDirection: 'Change direction',
    previous: 'Previous direction', next: 'Next direction',
  },
  ca: {
    missingOrder: 'Falta la comanda. Obre la navegació des d’una ruta o des de la fitxa d’una comanda.',
    loading: (code: string) => `Carregant la ruta de la comanda ${code}…`,
    noStop: (code: string, route: string) => `La comanda ${code} no té cap parada a la ruta ${route}.`,
    navMap: 'Mapa de navegació',
    navToOrder: (order: string) => `Navegació a la comanda ${order}`,
    backToRoute: (route: string) => `Torna a la ruta ${route}`,
    backTip: 'Torna a la ruta',
    changeDestination: 'Canvia de destinació',
    driver: (name: string) => `Conductor: ${name}`,
    exit: 'Sortida',
    destination: 'Destinació', now: 'Ara', start: 'Sortida',
    inDistance: (distance: string) => `D’aquí a ${distance}`,
    speedLabel: 'Velocitat del camió',
    progress: 'Avenç del trajecte',
    tripData: 'Dades del trajecte',
    expectedArrival: 'Arribada prevista',
    drivingLeft: 'Conducció restant',
    distance: 'Distància',
    loadingMap: 'Carregant el mapa…', preparing: 'Preparant la sortida…', pause: 'Atura',
    repeat: 'Repeteix la simulació', startSim: 'Inicia la simulació', resume: 'Reprèn',
    rate: 'Ritme de la simulació',
    directionsAndRoute: 'Indicacions i recorregut',
    nextDirections: 'Properes indicacions',
    endOfSim: 'Fi de la simulació.',
    atWheel: 'Al volant',
    changeDirection: 'Canvia d’indicació',
    previous: 'Indicació anterior', next: 'Indicació següent',
  },
});

const rates = [1, 60, 600];
/** Real seconds a planned break or rest takes on screen; its clock still counts the full stop. */
const stopPlayback = 6;

/** Duración de la simulación como h:mm:ss. */
function crono(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60) % 60;
  return `${Math.floor(total / 3600)}:${String(minutes).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function secondsLeft(seconds: number) {
  return Math.ceil(Math.max(0, seconds - 0.000001));
}

function stopTime(seconds: number) {
  const time = secondsLeft(seconds);
  if (time >= 3600) return `${Math.floor(time / 3600)} h ${String(Math.floor(time / 60) % 60).padStart(2, '0')} min`;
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

function MapState({ children }: { children: ReactNode }) {
  return <div className="map-experience map-experience--state">{children}</div>;
}

/** Carga el pedido, su ruta del plan y abre la navegación hasta su parada. */
export default function DrivingView({ pedido }: { pedido?: string }) {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const code = pedido?.toUpperCase();
  const orden = useApi<PedidoDetalle>(code ? `/pedidos/${code}` : null, intento);
  const entrega = orden.estado === 'listo'
    ? orden.datos.entregas.find((item) => item.estado !== 'Entregado' && item.ruta) ?? orden.datos.entregas.find((item) => item.ruta)
    : undefined;
  const rutaId = entrega?.ruta ?? (orden.estado === 'listo' ? orden.datos.ruta : undefined);
  const ruta = useApi<RutaDetalle>(rutaId ? `/rutas/${rutaId}` : null, intento);
  const trip = useMemo(() => (ruta.estado === 'listo' ? tripFromRoute(ruta.datos) : null), [ruta]);
  const retry = () => setIntento((value) => value + 1);

  if (!code) {
    return <MapState><Failure error={new ApiError(t.missingOrder, 404)} /></MapState>;
  }
  const failure = orden.estado === 'error' ? orden.error : ruta.estado === 'error' ? ruta.error : null;
  if (failure) return <MapState><Failure error={failure} onRetry={retry} /></MapState>;
  if (!trip) return <MapState><Loading label={t.loading(code)} /></MapState>;

  const deliveries = trip.stops.filter((stop) => stop.kind === 'delivery' && stop.orderId === code);
  const stop = deliveries.find((item) => item.number === entrega?.numero) ?? deliveries[0];
  if (!stop) {
    return <MapState><Failure error={new ApiError(t.noStop(code, trip.id), 404)} /></MapState>;
  }
  return <Navigation trip={trip} stop={stop} pedido={code} />;
}

function Navigation({ trip, stop, pedido }: { trip: Trip; stop: Stop; pedido: string }) {
  const t = useTextos(T);
  const { route, steps } = useMemo(() => buildDrive(trip, stop), [trip, stop]);
  const simulation = useMemo(() => buildSimulation(steps), [steps]);
  const initial = useMemo(() => simulation.sample(0), [simulation]);
  const map = useRef<RouteMapHandle>(null);
  const [mapReady, setMapReady] = useState(false);
  const run = useRef<{ selectStop: (id: string) => void }>(null);
  const selectStop = useCallback((id: string) => run.current?.selectStop(id), []);
  const options = useMemo(() => {
    const seen = new Set<string>();
    return legStops(trip).flatMap((entry) => {
      if (entry.kind !== 'delivery' || !entry.orderId || seen.has(entry.orderId)) return [];
      seen.add(entry.orderId);
      return [{ href: navigationLink(entry.orderId), name: entry.title, detail: `${entry.orderId} · ${entry.eta}` }];
    });
  }, [trip]);

  return (
    <div className="map-experience driving-map" aria-label={t.navMap}>
      <header className="map-glass drive-header">
        <h1 className="sr-only">{t.navToOrder(pedido)}</h1>
        <a href={routeLink(trip.id)} className="driving-back" aria-label={t.backToRoute(trip.id)} data-tip={t.backTip} data-tip-side="bottom">
          <ArrowLeft size={21} aria-hidden="true" />
        </a>
        <RoutePicker label={t.changeDestination} icon={MapPin} options={options} value={navigationLink(pedido)} selectedDetail={`${pedido} · ${trip.id}`} />
        <span className="drive-vehicle" data-tip={t.driver(trip.driver)} data-tip-side="bottom"><Truck size={16} aria-hidden="true" /> {trip.truck}</span>
      </header>
      <RouteMap immersive ref={map} trip={route} selected={stop.id} onSelect={selectStop} navigation={initial} onReady={setMapReady} />
      <DrivingRun ref={run} map={map} steps={steps} simulation={simulation}
        initial={initial} arrival={stop.eta} mapReady={mapReady} />
    </div>
  );
}

function DrivingRun({ steps, simulation, initial, arrival, mapReady, map, ref }: {
  steps: DrivingStep[];
  simulation: ReturnType<typeof buildSimulation>;
  initial: DriveFrame;
  arrival: string;
  mapReady: boolean;
  map: RefObject<RouteMapHandle | null>;
  ref: Ref<{ selectStop: (id: string) => void }>;
}) {
  const t = useTextos(T);
  const [frame, setFrame] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [preview, setPreview] = useState(true);
  const [rate, setRate] = useState(60);
  const elapsed = useRef(0);
  const startRequest = useRef(0);
  const remaining = secondsLeft(simulation.drivingSeconds - frame.drivingSeconds);
  const finished = frame.arrived;
  const inStop = frame.secondsInStop > 0;
  const nextInstruction = !preview && !inStop && !finished;
  const index = nextInstruction ? Math.min(frame.stepIndex + 1, steps.length - 1) : frame.stepIndex;
  const instruction = steps[index];
  const metresTravelled = simulation.totalMetres - frame.metresLeft;
  const distanceLabel = finished ? t.destination
    : inStop ? stopTime(frame.secondsInStop)
    : nextInstruction ? t.inDistance(formatDistance(frame.metresToInstruction))
    : frame.elapsedSeconds > 0 ? t.now : t.start;

  useLayoutEffect(() => () => { startRequest.current++; }, []);

  useLayoutEffect(() => {
    if (!playing) return;
    let previous: number | undefined;
    let raf = 0;
    let lastPosition = simulation.sample(elapsed.current);
    let lastReadout = lastPosition;

    const tick = (timestamp: number) => {
      const delta = previous === undefined ? 0 : Math.max(0, timestamp - previous) / 1000;
      previous = timestamp;
      const current = simulation.sample(elapsed.current);
      elapsed.current = current.secondsInStop > 1e-6
        // A 45 min break or an 11 h rest plays back in a few seconds, never slower than the chosen rate.
        ? Math.min(elapsed.current + current.secondsInStop, elapsed.current + delta * Math.max(rate, current.stopSeconds / stopPlayback))
        : Math.min(simulation.totalSeconds, elapsed.current + delta * rate);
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
      <div className="map-glass maneuver" data-maneuver={finished || inStop ? 'stop' : 'moving'}>
        <div className="maneuver-symbol" data-exit={instruction.exit ? '' : undefined}>
          <ManeuverGlyph icon={instruction.icon} roundaboutBearing={instruction.roundaboutBearing} />
          {instruction.exit && (
            <span className="maneuver-exit" aria-hidden="true">{t.exit} <strong>{instruction.exit}</strong></span>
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
      <div className="map-glass speedometer" aria-label={t.speedLabel}>
        <strong>{playing ? Math.round(frame.speedKph) : 0}</strong><span>km/h</span>
      </div>
      <div className="map-glass drive-dock">
        <progress className="drive-progress" aria-label={t.progress} value={metresTravelled} max={Math.max(1, simulation.totalMetres)} />
        <dl className="drive-metrics" aria-label={t.tripData}>
          <div><dt>{t.expectedArrival}</dt><dd>{arrival}</dd></div>
          <div><dt>{t.drivingLeft}</dt><dd>{crono(remaining)}</dd></div>
          <div><dt>{t.distance}</dt><dd>{formatDistance(frame.metresLeft)}</dd></div>
        </dl>
        <div className="drive-dock-actions">
          <button type="button" className="button button--ink driving-play" onClick={togglePlayback} disabled={!mapReady || preparing}>
            {playing ? <Pause size={18} aria-hidden="true" /> : finished ? <RotateCcw size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
            {!mapReady ? t.loadingMap : preparing ? t.preparing : playing ? t.pause
              : finished ? t.repeat : frame.elapsedSeconds === 0 ? t.startSim : t.resume}
          </button>
          <fieldset className="simulation-rate">
            <legend className="sr-only">{t.rate}</legend>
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
      <aside className="map-inspector drive-inspector" aria-label={t.directionsAndRoute}>
        <details className="map-glass map-disclosure" open={window.matchMedia('(min-width: 900px)').matches || undefined}>
          <summary><ListOrdered size={18} aria-hidden="true" /><strong>{t.nextDirections}</strong><ChevronDown size={17} aria-hidden="true" /></summary>
          <div className="map-disclosure-body">
            {finished ? <p className="driving-end">{t.endOfSim}</p> : (
              <ol className="drive-step-list" start={index + 2}>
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
              <div className="drive-clock"><span>{t.atWheel}</span><time>{crono(frame.drivingSeconds)}</time></div>
              <div className="drive-step-buttons" aria-label={t.changeDirection} role="group">
                <button type="button" onClick={() => jumpTo(index - 1)} disabled={index === 0} aria-label={t.previous}><ArrowLeft size={17} aria-hidden="true" /></button>
                <button type="button" onClick={() => jumpTo(index + 1)} disabled={finished} aria-label={t.next}><ArrowRight size={17} aria-hidden="true" /></button>
              </div>
            </div>
          </div>
        </details>
      </aside>
    </>
  );
}
