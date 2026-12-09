import { lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight, ArrowUpRight, Box, CalendarDays, ChevronDown,
  ChevronRight, CircleAlert, Clock3, CookingPot, Dessert, Factory, Fuel, Hourglass,
  LayoutGrid, Layers3, ListFilter, ListOrdered, MapPin, Milk, Navigation2, Package, Pause, Route, Salad, Search, ShoppingCart,
  Soup, Truck, Warehouse, X,
} from 'lucide-react';
import {
  currencyLabel, dateLabel, lots, orders, scenarioDate,
  type Lot, type Order, type TruckId,
} from './data/demo';
import { deliveries, navigationLink } from './data/deliveries';
import { trips, type Stop, type Trip } from './data/trips';
import { RouteMap } from './map/RouteMap';
import { RoutePicker } from './map/RoutePicker';

const tabs = [
  { key: 'resumen', name: 'Resumen', icon: LayoutGrid },
  { key: 'productos', name: 'Productos', icon: Box },
  { key: 'pedidos', name: 'Pedidos', icon: ShoppingCart },
  { key: 'rutas', name: 'Rutas', icon: Route },
] as const;
type Detail = { kind: 'lot'; value: Lot } | { kind: 'order'; value: Order };
const productFilters = new Map<string, Lot['status']>([
  ['caducidad', 'Caduca pronto'], ['fabricacion', 'En fabricación'],
]);
const DrivingView = lazy(() => import('./DrivingView'));

const lotIcons = { salad: Salad, milk: Milk, bowl: CookingPot, soup: Soup, juice: Milk, cheese: Dessert, pasta: CookingPot };
const tone: Record<Lot['status'] | Order['status'] | Trip['status'], string> = {
  Disponible: 'green', 'Caduca pronto': 'orange', 'En fabricación': 'amber', Programado: 'neutral',
  'En reparto': 'blue', Entregado: 'green', Preparado: 'green', 'En preparación': 'amber',
  'Sin asignar': 'neutral', 'En ruta': 'green', Programada: 'neutral',
};
const totalUnits = (order: Order) => order.lines.reduce((sum, line) => sum + line.units, 0);
const truckLink = (truck: TruckId) => `#rutas/${truck}`;
const summaryLink = (truck: TruckId) => `#resumen/${truck}`;
const truckOptions = trips.map(({ truck, name, driver }) => ({ href: truckLink(truck), name, detail: `${truck} · ${driver}` }));
const summaryOptions = trips.map(({ truck, name, driver }) => ({ href: summaryLink(truck), name, detail: `${truck} · ${driver}` }));
const searchKey = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function currentLocation() {
  const [segment, parameter] = window.location.hash.slice(1).split('/');
  const navigation = segment === 'navegacion';
  const page = navigation ? 'rutas' : tabs.find((tab) => tab.key === segment)?.key ?? 'resumen';
  return { page, parameter, navigation };
}

export function App() {
  const [location, setLocation] = useState(currentLocation);
  const [detail, setDetail] = useState<Detail | null>(null);
  const main = useRef<HTMLElement>(null);
  const { page, parameter, navigation } = location;
  const screen = navigation ? 'navegacion' : page;
  const previousScreen = useRef(screen);

  useEffect(() => {
    const navigate = () => {
      setDetail(null);
      setLocation(currentLocation());
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useLayoutEffect(() => {
    if (previousScreen.current === screen) return;
    previousScreen.current = screen;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [screen]);
  const openLot = (value: Lot) => setDetail({ kind: 'lot', value });
  const openOrder = (value: Order) => setDetail({ kind: 'order', value });
  const trip = trips.find(({ truck }) => truck === parameter) ?? trips[0];
  const delivery = navigation && (deliveries.find(({ order }) => order.id === parameter) ?? deliveries[0]);

  return (
    <>
      <button type="button" className="skip-link" onClick={() => main.current?.focus()}>Saltar al contenido</button>
      <div className={page === 'rutas' ? 'shell shell--map' : 'shell'}>
        <aside className="sidebar">
          <a className="brand" href="#resumen" aria-label="IA Delivery · Resumen">
            <span className="brand-icon"><Box size={25} strokeWidth={1.85} /></span>
            <span><strong>IA DELIVERY</strong><small>Centro logístico</small></span>
          </a>
          <nav className="navigation" aria-label="Navegación principal">
            {tabs.map(({ key, name, icon: Icon }) => (
              <a key={key} href={`#${key}`} title={name} aria-current={page === key ? 'page' : undefined}>
                <Icon size={19} strokeWidth={1.8} /><span>{name}</span>
              </a>
            ))}
          </nav>
          <div className="sidebar-base">
            <Warehouse size={22} strokeWidth={1.65} />
            <span><strong>Base de Mataró</strong><small>Barcelona, España</small></span>
          </div>
        </aside>
        <div className="workspace">
          {page !== 'rutas' && <header className="topbar">
            <span className="demo-tag"><i /> Modo demo</span>
            <span className="topbar-date"><CalendarDays size={16} /> <time dateTime={scenarioDate}>{dateLabel(scenarioDate)}</time></span>
          </header>}
          <main key={screen} ref={main} tabIndex={-1} className={page === 'rutas' ? 'page page--map' : 'page'}>
            {page === 'resumen' && <Dashboard trip={trip} onLot={openLot} onOrder={openOrder} />}
            {page === 'productos' && <Products key={parameter} initialStatus={productFilters.get(parameter ?? '') ?? ''} onLot={openLot} />}
            {page === 'pedidos' && <Orders onOrder={openOrder} />}
            {page === 'rutas' && (delivery
              ? <Suspense fallback={<p className="map-loading" role="status">Preparando navegación…</p>}><DrivingView delivery={delivery} /></Suspense>
              : <Routes trip={trip} onOrder={openOrder} />)}
          </main>
        </div>
      </div>
      <DetailDialog detail={detail} onClose={() => setDetail(null)} />
    </>
  );
}

function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <header className="page-title">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </header>
  );
}

function PanelHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="panel-heading">
      <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
      {action}
    </div>
  );
}

function DateCell({ date }: { date: string }) {
  return <time dateTime={date}>{dateLabel(date)}</time>;
}

function Status({ label }: { label: keyof typeof tone }) {
  return <span className={`status status--${tone[label]}`}><i />{label}</span>;
}

function ItemName({ lot }: { lot: Lot }) {
  const Icon = lotIcons[lot.symbol];
  return <span className="item-name"><span className="item-icon"><Icon size={19} strokeWidth={1.75} /></span><span><strong>{lot.name}</strong><small>{lot.category}</small></span></span>;
}

function RecordLink({ label, onClick }: { label: string; onClick: () => void }) {
  return <button type="button" className="row-action" aria-label={label} onClick={onClick}><ChevronRight size={17} /></button>;
}

function DataTable({ label, headers, rows }: { label: string; headers: string[]; rows: { id: string; cells: ReactNode[] }[] }) {
  return (
    <div className="table-region" role="region" aria-label={label} tabIndex={0}>
      <table role="table">
        <thead role="rowgroup"><tr role="row">{headers.map((header) => <th key={header} scope="col" role="columnheader">{header}</th>)}
          <th scope="col" role="columnheader" className="actions-column"><span className="sr-only">Detalles</span></th>
        </tr></thead>
        <tbody role="rowgroup">
          {rows.map(({ id, cells }) => (
            <tr key={id} role="row">
              <th scope="row" role="rowheader">{cells[0]}</th>
              {cells.slice(1).map((cell, index) => <td role="cell" data-label={headers[index + 1]} key={headers[index + 1] ?? 'action'}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderTable({ list, onOrder, summary = false }: {
  list: Order[]; onOrder: (order: Order) => void; summary?: boolean;
}) {
  const headers = summary
    ? ['Pedido', 'Cliente', 'Destino', 'Unidades', 'Estado', 'Camión']
    : ['Pedido', 'Cliente', 'Destino', 'Entrega prevista', 'Caducidad', 'Estado', 'Camión'];
  return <DataTable label="Lista de pedidos" headers={headers} rows={list.map((order) => ({
    id: order.id,
    cells: [
      <span className="record-id">{order.id}</span>,
      <span className="cell-stack"><strong>{order.customer}</strong>{!summary && <small>{order.customerId}</small>}</span>,
      order.destination,
      ...(summary ? [`${totalUnits(order)} u.`] : [order.window, <DateCell date={order.expiry} />]),
      <Status label={order.status} />,
      order.truck ? <a className="inline-link" href={truckLink(order.truck)}>{order.truck}</a> : <span className="empty-value">—</span>,
      <RecordLink label={`Ver pedido ${order.id}`} onClick={() => onOrder(order)} />,
    ],
  }))} />;
}

function Dashboard({ trip, onLot, onOrder }: { trip: Trip; onLot: (lot: Lot) => void; onOrder: (order: Order) => void }) {
  const [selection, setSelection] = useState({ truck: trip.truck, stop: trip.nextStop });
  const selected = selection.truck === trip.truck ? selection.stop : trip.nextStop;
  const setSelected = (stop: string) => setSelection({ truck: trip.truck, stop });
  const selectedStop = trip.stops.find(({ id }) => id === selected) ?? trip.stops[0];
  const soon = lots.filter(({ status }) => status === 'Caduca pronto');
  const next = [...lots].sort((a, b) => a.expiry.localeCompare(b.expiry)).slice(0, 3);
  const stats = [
    { name: 'Lotes del catálogo', number: lots.length, icon: Layers3, link: '#productos' },
    { name: 'En fabricación', number: lots.filter(({ status }) => status === 'En fabricación').length, icon: Factory, link: '#productos/fabricacion' },
    { name: 'Caducan pronto', number: soon.length, icon: Hourglass, link: '#productos/caducidad', warning: true },
    { name: 'Camiones en ruta', number: trips.filter(({ status }) => status === 'En ruta').length, icon: Truck, link: '#rutas' },
  ];

  return (
    <>
      <PageTitle title="Panel de operaciones" description="Fabricación, caducidad y reparto desde Mataró."
        action={<a className="button button--primary" href="#rutas">Ver rutas <ArrowRight size={17} /></a>} />
      <div className="stats" aria-label="Resumen de operaciones">
        {stats.map(({ name, number, icon: Icon, link, warning }) => (
          <a key={name} className="stat panel" href={link}>
            <span className={`stat-icon${warning ? ' stat-icon--warning' : ''}`}><Icon size={21} strokeWidth={1.85} /></span>
            <span className="stat-info"><span>{name}</span><strong>{String(number).padStart(2, '0')}</strong></span>
            <ArrowUpRight size={15} className="stat-arrow" />
          </a>
        ))}
      </div>
      <div className="focus-grid dashboard-grid">
        <section className="panel map-panel" aria-label="Mapa de rutas de reparto">
          <PanelHeading title="Rutas de reparto" description={trip.corridor}
            action={<a href={truckLink(trip.truck)} className="summary-route-link">Abrir en Rutas <ArrowUpRight size={15} aria-hidden="true" /></a>} />
          <RouteMap trip={trip} selected={selected} onSelect={setSelected}>
            <div className="summary-route-picker">
              <RoutePicker label="Cambiar camión" icon={Truck} options={summaryOptions} value={summaryLink(trip.truck)} />
            </div>
          </RouteMap>
          <div className="summary-route-context" aria-live="polite">
            <StopBadge stop={selectedStop} />
            <div className="summary-route-stop"><strong>{selectedStop.title}</strong><small>{selectedStop.detail}</small></div>
            <div className="summary-route-arrival"><small>{selectedStop.id === 'start' ? 'Salida' : 'Llegada'}</small><time>{selectedStop.eta}</time></div>
          </div>
        </section>
        <section className="panel expiry-panel">
          <PanelHeading title="Caducidad próxima" />
          <ul className="expiry-list">
            {next.map((lot) => (
              <li key={lot.id}>
                <button type="button" onClick={() => onLot(lot)}>
                  <ItemName lot={lot} />
                  <span className={`expiry-date${lot.status === 'Caduca pronto' ? ' expiry-date--urgent' : ''}`}><DateCell date={lot.expiry} /></span>
                </button>
              </li>
            ))}
          </ul>
          <div className="expiry-bottom"><a className="button button--outline" href="#productos">Ver productos <ArrowRight size={16} /></a></div>
        </section>
      </div>
      <section className="panel recent-panel">
        <PanelHeading title="Pedidos recientes" action={<a className="text-action" href="#pedidos">Ver todos <ArrowRight size={16} /></a>} />
        <OrderTable list={orders.slice(0, 4)} onOrder={onOrder} summary />
      </section>
    </>
  );
}

function FilterBar({ query, onQuery, placeholder, status, onStatus, statuses }: {
  query: string; onQuery: (value: string) => void; placeholder: string;
  status: string; onStatus: (value: string) => void; statuses: string[];
}) {
  const search = useRef<HTMLInputElement>(null);
  return (
    <div className="filters">
      <div className="search-control">
        <Search size={18} aria-hidden="true" />
        <input ref={search} type="search" aria-label={placeholder} value={query} placeholder={placeholder}
          onChange={(event) => onQuery(event.target.value)} />
        {query && <button type="button" className="clear-search" aria-label="Borrar búsqueda" onClick={() => {
          onQuery('');
          search.current?.focus();
        }}><X size={16} aria-hidden="true" /></button>}
      </div>
      <label className="select-control">
        <ListFilter size={18} aria-hidden="true" />
        <span className="sr-only">Filtrar por estado</span>
        <select name="estado" value={status} onChange={(event) => onStatus(event.target.value)}>
          <option value="">Todos los estados</option>
          {statuses.map((value) => <option key={value}>{value}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </label>
    </div>
  );
}

function ResultFooter({ count, total, noun }: { count: number; total: number; noun: string }) {
  return <div className="result-footer" aria-live="polite">{count} de {total} {noun}</div>;
}

function EmptyResults({ reset }: { reset: () => void }) {
  return <div className="empty-results"><Search size={25} /><h2>Sin resultados</h2><p>Prueba otra búsqueda o cambia el filtro de estado.</p><button className="button button--outline" onClick={reset}>Limpiar filtros</button></div>;
}

const lotStatuses: Lot['status'][] = ['Disponible', 'Caduca pronto', 'En fabricación', 'Programado'];
const orderStatuses: Order['status'][] = ['En reparto', 'Entregado', 'Preparado', 'En preparación', 'Sin asignar'];

function Products({ onLot, initialStatus }: { onLot: (lot: Lot) => void; initialStatus: string }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState(initialStatus);
  const needle = searchKey(query.trim());
  const filtered = lots.filter((lot) =>
    (!status || lot.status === status) && searchKey(`${lot.name} ${lot.id} ${lot.sku} ${lot.category}`).includes(needle));
  return (
    <>
      <PageTitle title="Productos" description="Consulta los lotes, su calendario de fabricación y su caducidad." />
      <section className="panel records-panel" aria-label="Catálogo de lotes">
        <FilterBar query={query} onQuery={setQuery} placeholder="Buscar producto o lote" status={status} onStatus={setStatus} statuses={lotStatuses} />
        {filtered.length ? <DataTable label="Lotes de productos"
          headers={['Producto', 'Lote', 'Fabricación', 'Disponible desde', 'Caducidad', 'Estado']}
          rows={filtered.map((lot) => ({
            id: lot.id, cells: [
              <ItemName lot={lot} />, <span className="record-id">{lot.id}</span>, <DateCell date={lot.start} />,
              <DateCell date={lot.ready} />, <span className={lot.status === 'Caduca pronto' ? 'text-warning' : undefined}><DateCell date={lot.expiry} /></span>,
              <Status label={lot.status} />, <RecordLink label={`Ver lote ${lot.id}`} onClick={() => onLot(lot)} />,
            ],
          }))} /> : <EmptyResults reset={() => { setQuery(''); setStatus(''); }} />}
        <ResultFooter count={filtered.length} total={lots.length} noun="lotes" />
      </section>
    </>
  );
}

function Orders({ onOrder }: { onOrder: (order: Order) => void }) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const needle = searchKey(query.trim());
  const filtered = orders.filter((order) => (!status || order.status === status) &&
    searchKey(`${order.id} ${order.customer} ${order.destination} ${order.truck ?? ''}`).includes(needle));
  return (
    <>
      <PageTitle title="Pedidos" description="Revisa las entregas, su caducidad y el camión asignado." />
      <section className="panel records-panel" aria-label="Pedidos de reparto">
        <FilterBar query={query} onQuery={setQuery} placeholder="Buscar pedido, cliente o destino" status={status} onStatus={setStatus} statuses={orderStatuses} />
        {filtered.length ? <OrderTable list={filtered} onOrder={onOrder} /> : <EmptyResults reset={() => { setQuery(''); setStatus(''); }} />}
        <ResultFooter count={filtered.length} total={orders.length} noun="pedidos" />
      </section>
    </>
  );
}

function StopBadge({ stop }: { stop: Stop }) {
  const Icon = stop.kind === 'base' ? Warehouse : stop.kind === 'break' ? Pause : Fuel;
  return <span className={`stop-badge stop-badge--${stop.kind}`}>{stop.kind === 'delivery' ? stop.number : <Icon size={15} />}</span>;
}

function Routes({ trip, onOrder }: { trip: Trip; onOrder: (order: Order) => void }) {
  const [selection, setSelection] = useState({ truck: trip.truck, stop: trip.nextStop });
  const selected = selection.truck === trip.truck ? selection.stop : trip.nextStop;
  const setSelected = useCallback((stop: string) => setSelection({ truck: trip.truck, stop }), [trip.truck]);
  const stop = trip.stops.find(({ id }) => id === selected) ?? trip.stops[0];
  const linkedOrder = orders.find(({ id }) => id === stop.orderId);
  const tripDeliveries = deliveries.filter((entry) => entry.trip === trip);
  const selectedDelivery = tripDeliveries.find((entry) => entry.stop === stop);
  const target = selectedDelivery ?? tripDeliveries[0];
  const metrics = [
    { label: 'Distancia', value: trip.distance, icon: Route },
    { label: 'Duración', value: trip.duration, icon: Clock3 },
    { label: 'Combustible', value: trip.fuel, icon: Fuel },
    { label: 'Peajes', value: trip.tolls, icon: MapPin },
  ];
  return (
    <div className="map-experience fleet-map" aria-label="Vista de rutas">
      <header className="map-glass map-fleet-header">
        <h1>Rutas de reparto</h1>
        <div className="map-fleet-actions">
          <RoutePicker label="Cambiar camión" icon={Truck} options={truckOptions} value={truckLink(trip.truck)} />
          {target && <a href={navigationLink(target.order)} className="button drive-primary"><Navigation2 size={18} /> Navegar</a>}
        </div>
        <p key={trip.truck} className="map-fleet-meta" data-route-enter>{trip.driver} <span>·</span> {dateLabel(trip.date)} <span>·</span> {trip.status}</p>
      </header>
      <RouteMap immersive trip={trip} selected={selected} onSelect={setSelected} />
      <aside className="map-inspector fleet-inspector" aria-label="Itinerario del camión">
        <details className="map-glass map-disclosure" open={window.matchMedia('(min-width: 900px)').matches || undefined}>
          <summary><ListOrdered size={18} /><strong>Paradas del recorrido</strong><ChevronDown size={17} /></summary>
          <div className="map-disclosure-body">
            <ol key={trip.truck} className="map-stop-list" data-route-enter>
              {trip.stops.map((entry) => (
                <li key={entry.id}>
                  <button type="button" aria-pressed={entry.id === selected} onClick={() => setSelected(entry.id)}>
                    <StopBadge stop={entry} />
                    <span className="map-stop-title"><strong>{entry.title}</strong><small>{entry.detail}</small></span>
                    <time>{entry.eta}</time>
                  </button>
                </li>
              ))}
            </ol>
            <section className="map-stop-detail" aria-label="Información de la parada seleccionada" aria-live="polite">
              <h2>{stop.title}</h2>
              <dl>
                <Fact label="Parada" value={`${stop.minutes} min`} />
                <Fact label="Combustible" value={`${stop.remainingFuel} L`} />
                <Fact label="Conducción" value={stop.drivingLeft} />
              </dl>
              {linkedOrder && <button className="map-text-button" type="button" onClick={() => onOrder(linkedOrder)}>
                Ver pedido {linkedOrder.id} <ChevronRight size={15} />
              </button>}
            </section>
            {trip.alert && <p className="map-route-alert"><CircleAlert size={16} /><span>{trip.alert}</span></p>}
          </div>
        </details>
      </aside>
      <dl key={trip.truck} className="map-glass map-trip-strip" aria-label="Resumen del itinerario" data-route-enter>
        {metrics.map(({ label, value, icon: Icon }) => <div key={label}><Icon size={20} /><span><dt>{label}</dt><dd>{value}</dd></span></div>)}
      </dl>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function DetailDialog({ detail, onClose }: { detail: Detail | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (detail && !dialog.open) dialog.showModal();
    if (!detail && dialog.open) dialog.close();
  }, [detail]);

  return (
    <dialog className="detail-dialog" ref={ref} aria-labelledby={titleId} onClose={onClose}>
      {detail && <>
        <header className="dialog-heading">
          <span className="dialog-icon">{detail.kind === 'lot' ? <Package size={24} /> : <ShoppingCart size={24} />}</span>
          <div><h2 id={titleId}>{detail.kind === 'lot' ? detail.value.name : `Pedido ${detail.value.id}`}</h2>
            <p>{detail.kind === 'lot' ? `${detail.value.id} · ${detail.value.sku}` : detail.value.customer}</p></div>
          <form method="dialog"><button autoFocus className="row-action" aria-label="Cerrar detalles" type="submit"><X size={21} /></button></form>
        </header>
        <div className="dialog-body">
          <Status label={detail.value.status} />
          {detail.kind === 'lot' ? <LotFacts lot={detail.value} /> : <OrderFacts order={detail.value} />}
        </div>
      </>}
    </dialog>
  );
}

function LotFacts({ lot }: { lot: Lot }) {
  return <dl className="details-grid">
    <Fact label="Inicio de fabricación" value={<DateCell date={lot.start} />} />
    <Fact label="Disponible desde" value={<DateCell date={lot.ready} />} />
    <Fact label="Caducidad" value={<DateCell date={lot.expiry} />} />
    <Fact label="Tiempo de fabricación" value={`${lot.productionDays} d`} />
    <Fact label="Vida útil desde fabricación" value={`${lot.shelfLifeDays} d`} />
    <Fact label="Unidades del lote" value={`${lot.units} u.`} />
    <Fact label="Precio de venta unitario" value={currencyLabel(lot.price)} />
  </dl>;
}

function OrderFacts({ order }: { order: Order }) {
  return <>
    <dl className="details-grid">
      <Fact label="Fecha del pedido" value={<DateCell date={order.placed} />} />
      <Fact label="Destino" value={order.destination} />
      <Fact label="Disponible desde" value={<DateCell date={order.ready} />} />
      <Fact label="Primera caducidad" value={<DateCell date={order.expiry} />} />
      <Fact label="Ventana de entrega" value={order.window} />
      <Fact label="Camión" value={order.truck ? <a className="inline-link" href={truckLink(order.truck)}>{order.truck} <ArrowUpRight size={13} /></a> : 'Sin asignar'} />
    </dl>
    <div className="order-lines">
      <h3>Productos del pedido <span>{totalUnits(order)} u.</span></h3>
      <ul>{order.lines.map(({ lot, units }) => <li key={lot.id}><span>{lot.name}<small>{lot.id} · Caduca el {dateLabel(lot.expiry)}</small></span><strong>{units} u.</strong></li>)}</ul>
    </div>
    {deliveries.some((entry) => entry.order === order) && (
      <a href={navigationLink(order)} className="button button--primary order-navigation-link"><Navigation2 size={17} /> Navegar al pedido</a>
    )}
  </>;
}
