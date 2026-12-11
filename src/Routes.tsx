import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, CircleAlert, Clock3, Euro, Fuel, ListOrdered, Moon, Navigation2, Pause, Route, Thermometer, Truck, Warehouse } from 'lucide-react';
import { useApi, type ComparacionRuta, type MetodoComparado, type RutaDetalle, type RutaResumen } from './api';
import { tripFromRoute, type Stop, type Trip } from './data/trips';
import { dia, duracion, euros, fechaHora, km, num, pct } from './format';
import { RouteMap } from './map/RouteMap';
import { RoutePicker } from './map/RoutePicker';
import { comparisonOverlay, RouteCompare } from './RouteCompare';
import { Failure, Fact, Frescura, Loading, Status } from './ui';
import { idiomaActual, textos, useTextos } from './i18n';

const T = textos({
  es: {
    departs: (when: string) => `sale ${when}`,
    loading: 'Cargando la ruta y su trazado de carretera…',
    view: 'Vista de rutas',
    heading: 'Rutas',
    changeRoute: 'Cambiar ruta',
    navigate: 'Navegar',
    loadingRoute: 'Cargando ruta…',
    summary: (when: string, deliveries: number, pallets: string, load: string) => `sale ${when} · ${deliveries} entregas · ${pallets} palets (${load} de carga)`,
    pause: 'pausa', pauses: 'pausas', night: 'noche', nights: 'noches', refuel: 'repostaje', refuels: 'repostajes',
    awayNights: 'fuera',
    diesel: (litres: string, reefer: string) => `${litres} L de gasóleo (${reefer} del frío)`,
    emptyReturn: (distance: string) => `vuelta ${distance} en vacío`,
    extendedDay: 'última jornada de 10 h para dormir en casa',
    itinerary: 'Itinerario del camión',
    stops: 'Paradas',
    selectedStop: 'Parada seleccionada',
    departure: 'Salida', arrival: 'Llegada',
    stopped: 'parado',
    fuelLeft: 'Gasóleo en el depósito',
    drivingToday: 'Conducción hoy',
    free: 'libres',
    freshness: 'Frescura',
    viewOrder: (id: string) => `Ver pedido ${id}`,
    routeSummary: 'Resumen de la ruta',
    distance: 'Distancia', duration: 'Duración', atWheel: 'Al volante', cost: 'Coste', minFreshness: 'Frescura mín.',
  },
  en: {
    departs: (when: string) => `departs ${when}`,
    loading: 'Loading the route and its road alignment…',
    view: 'Routes view',
    heading: 'Routes',
    changeRoute: 'Change route',
    navigate: 'Navigate',
    loadingRoute: 'Loading route…',
    summary: (when: string, deliveries: number, pallets: string, load: string) => `departs ${when} · ${deliveries} deliveries · ${pallets} pallets (${load} load)`,
    pause: 'break', pauses: 'breaks', night: 'night', nights: 'nights', refuel: 'refuel', refuels: 'refuels',
    awayNights: 'away',
    diesel: (litres: string, reefer: string) => `${litres} L of diesel (${reefer} for the reefer unit)`,
    emptyReturn: (distance: string) => `${distance} empty return`,
    extendedDay: 'final 10 h shift to sleep at home',
    itinerary: 'Truck itinerary',
    stops: 'Stops',
    selectedStop: 'Selected stop',
    departure: 'Departure', arrival: 'Arrival',
    stopped: 'stopped',
    fuelLeft: 'Diesel in the tank',
    drivingToday: 'Driving today',
    free: 'left',
    freshness: 'Freshness',
    viewOrder: (id: string) => `View order ${id}`,
    routeSummary: 'Route summary',
    distance: 'Distance', duration: 'Duration', atWheel: 'At the wheel', cost: 'Cost', minFreshness: 'Min. freshness',
  },
  ca: {
    departs: (when: string) => `surt ${when}`,
    loading: 'Carregant la ruta i el seu traçat de carretera…',
    view: 'Vista de rutes',
    heading: 'Rutes',
    changeRoute: 'Canvia de ruta',
    navigate: 'Navega',
    loadingRoute: 'Carregant la ruta…',
    summary: (when: string, deliveries: number, pallets: string, load: string) => `surt ${when} · ${deliveries} lliuraments · ${pallets} palets (${load} de càrrega)`,
    pause: 'pausa', pauses: 'pauses', night: 'nit', nights: 'nits', refuel: 'repostatge', refuels: 'repostatges',
    awayNights: 'fora',
    diesel: (litres: string, reefer: string) => `${litres} L de gasoil (${reefer} del fred)`,
    emptyReturn: (distance: string) => `tornada de ${distance} en buit`,
    extendedDay: 'última jornada de 10 h per dormir a casa',
    itinerary: 'Itinerari del camió',
    stops: 'Parades',
    selectedStop: 'Parada seleccionada',
    departure: 'Sortida', arrival: 'Arribada',
    stopped: 'aturat',
    fuelLeft: 'Gasoil al dipòsit',
    drivingToday: 'Conducció avui',
    free: 'lliures',
    freshness: 'Frescor',
    viewOrder: (id: string) => `Veure la comanda ${id}`,
    routeSummary: 'Resum de la ruta',
    distance: 'Distància', duration: 'Durada', atWheel: 'Al volant', cost: 'Cost', minFreshness: 'Frescor mín.',
  },
});

export const routeLink = (id: string) => `#rutas/${id}`;
export const navigationLink = (pedido: string) => `#navegacion/${pedido}`;

export function routeOptions(rutas: RutaResumen[]) {
  return rutas.map(({ id, nombre, camion, salida }) => ({ href: routeLink(id), name: `${id} · ${nombre}`, detail: `${camion} · ${T[idiomaActual()].departs(dia(salida))}` }));
}

export function StopBadge({ stop }: { stop: Pick<Stop, 'kind' | 'number'> }) {
  const Icon = stop.kind === 'base' ? Warehouse : stop.kind === 'break' ? Pause : stop.kind === 'rest' ? Moon : Fuel;
  return <span className={`stop-badge stop-badge--${stop.kind}`}>{stop.kind === 'delivery' ? stop.number : <Icon size={14} aria-hidden="true" />}</span>;
}

export function RoutesPage({ id }: { id?: string }) {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const lista = useApi<RutaResumen[]>('/rutas', intento);
  const fallback = lista.estado === 'listo' ? (lista.datos.find((r) => r.estado === 'En ruta') ?? lista.datos[0])?.id : undefined;
  const rid = id?.toUpperCase() ?? fallback;
  const detalle = useApi<RutaDetalle>(rid ? `/rutas/${rid}` : null, intento);
  const [shown, setShown] = useState<{ trip: Trip; ruta: RutaDetalle } | null>(null);
  useEffect(() => {
    // Mantiene la ruta anterior en el mapa mientras llega la nueva.
    if (detalle.estado === 'listo') setShown({ trip: tripFromRoute(detalle.datos), ruta: detalle.datos });
  }, [detalle]);
  const retry = () => setIntento((value) => value + 1);

  const failure = lista.estado === 'error' ? lista.error : detalle.estado === 'error' ? detalle.error : null;
  if (failure) return <div className="map-experience map-experience--state"><Failure error={failure} onRetry={retry} /></div>;
  if (!shown || lista.estado !== 'listo') {
    return <div className="map-experience map-experience--state"><Loading label={t.loading} /></div>;
  }
  return <RouteView trip={shown.trip} ruta={shown.ruta} rutas={lista.datos} loading={shown.trip.id !== rid} />;
}

function RouteView({ trip, ruta, rutas, loading }: { trip: Trip; ruta: RutaDetalle; rutas: RutaResumen[]; loading: boolean }) {
  const t = useTextos(T);
  const [selection, setSelection] = useState({ trip: trip.id, stop: trip.nextStop });
  const selected = selection.trip === trip.id ? selection.stop : trip.nextStop;
  const setSelected = useCallback((stop: string) => setSelection({ trip: trip.id, stop }), [trip.id]);
  const select = setSelected;
  const options = useMemo(() => routeOptions(rutas), [rutas]);
  // Comparación con un navegador y sin planificar: se pide la primera vez que se abre el panel y la
  // alternativa elegida sigue dibujada al cerrarlo (en el móvil el panel tapa el mapa).
  const [compareUsed, setCompareUsed] = useState(false);
  const [metodo, setMetodo] = useState<MetodoComparado>('rutia');
  const [intentoComparar, setIntentoComparar] = useState(0);
  const comparacion = useApi<ComparacionRuta>(compareUsed ? `/rutas/${trip.id}/comparar` : null, intentoComparar);
  const lista = comparacion.estado === 'listo' && comparacion.datos.ruta === trip.id ? comparacion.datos : null;
  const overlay = useMemo(() => comparisonOverlay(lista, metodo), [lista, metodo]);
  const stop = trip.stops.find(({ id }) => id === selected) ?? trip.stops[0];
  const target = ruta.entregas.find((entrega) => entrega.estado !== 'Entregado') ?? ruta.entregas[ruta.entregas.length - 1];
  const metrics = [
    { label: t.distance, value: trip.distance, icon: Route },
    { label: t.duration, value: trip.duration, icon: Clock3 },
    { label: t.atWheel, value: duracion(ruta.horasConduccion), icon: Truck },
    { label: t.cost, value: euros(ruta.coste), icon: Euro },
    { label: t.minFreshness, value: pct(ruta.frescuraMin), icon: Thermometer },
  ];

  return (
    <div className="map-experience fleet-map" aria-label={t.view}>
      <header className="map-glass map-fleet-header">
        <h1>{t.heading}</h1>
        <div className="map-fleet-actions">
          <RoutePicker label={t.changeRoute} icon={Truck} options={options} value={routeLink(trip.id)} />
          {target && <a href={navigationLink(target.pedido)} className="button button--ink drive-primary"><Navigation2 size={18} aria-hidden="true" /> {t.navigate}</a>}
        </div>
        <p className="map-fleet-meta" aria-live="polite">
          {loading ? <span className="map-fleet-loading">{t.loadingRoute}</span> : <Status label={trip.status} />}
          {trip.truck} · {trip.driver} · {t.summary(fechaHora(trip.date), ruta.entregas.length, String(ruta.palets), pct(ruta.ocupacion))}
        </p>
        <p className="map-fleet-rules">
          {ruta.pausas} {ruta.pausas === 1 ? t.pause : t.pauses} · {ruta.noches} {ruta.noches === 1 ? t.night : t.nights} {t.awayNights}
          · {ruta.repostajes} {ruta.repostajes === 1 ? t.refuel : t.refuels} · {t.diesel(num(ruta.litros), num(ruta.litrosFrio))}
          · <i className="legend-return" aria-hidden="true" /> {t.emptyReturn(km(ruta.kmVacio))}
          {ruta.jornadaAmpliada && ` · ${t.extendedDay}`}
        </p>
      </header>
      <RouteMap immersive trip={trip} selected={selected} onSelect={select} comparison={overlay} />
      <aside className="map-inspector fleet-inspector" aria-label={t.itinerary}>
        <details name="route-inspector" className="map-glass map-disclosure" open={window.matchMedia('(min-width: 900px)').matches || undefined}>
          <summary><ListOrdered size={18} aria-hidden="true" /><strong>{t.stops} · {trip.stops.length}</strong><ChevronDown size={17} aria-hidden="true" /></summary>
          <div className="map-disclosure-body">
            <ol className="map-stop-list">
              {trip.stops.map((entry) => (
                <li key={entry.id}>
                  <button type="button" aria-pressed={entry.id === selected} data-done={entry.done || undefined} onClick={() => setSelected(entry.id)}>
                    <StopBadge stop={entry} />
                    <span className="map-stop-title"><strong>{entry.title}</strong><small>{entry.detail}</small></span>
                    <time>{entry.eta.split(' · ').map((part) => <span key={part}>{part}</span>)}</time>
                  </button>
                </li>
              ))}
            </ol>
          </div>
          <section className="map-stop-detail" aria-label={t.selectedStop} aria-live="polite">
            <h2>{stop.title}</h2>
            <p className="map-stop-when">{stop.kind === 'base' && stop.id === 'start' ? t.departure : t.arrival} {stop.eta}{stop.minutes > 0 && ` · ${duracion(stop.minutes / 60)} ${t.stopped}`}</p>
            <dl>
              <Fact label={t.fuelLeft} value={`${num(stop.remainingFuel)} L`} />
              <Fact label={t.drivingToday} value={`${stop.drivingLeft} ${t.free}`} />
              {stop.freshness !== undefined && <Fact label={t.freshness} value={<Frescura value={stop.freshness} compact />} />}
            </dl>
            {stop.orderId && <a className="map-text-button" href={`#pedidos/${stop.orderId}`}>{t.viewOrder(stop.orderId)} <ChevronRight size={15} aria-hidden="true" /></a>}
          </section>
          {trip.alert && <p className="map-route-alert"><CircleAlert size={16} aria-hidden="true" /><span>{trip.alert}</span></p>}
        </details>
        <RouteCompare carga={compareUsed ? comparacion : null} metodo={metodo} onMetodo={setMetodo} onOpen={(open) => { if (open) setCompareUsed(true); }}
          onRetry={() => setIntentoComparar((value) => value + 1)} />
      </aside>
      <dl className="map-glass map-trip-strip" aria-label={t.routeSummary}>
        {metrics.map(({ label, value, icon: Icon }) => <div key={label}><Icon size={18} aria-hidden="true" /><span><dt>{label}</dt><dd>{value}</dd></span></div>)}
      </dl>
    </div>
  );
}
