import { useEffect, useRef, useState } from 'react';
import { ListFilter, Navigation2, Route, Search, X } from 'lucide-react';
import { query, useApi, type Carga, type Pagina, type PedidoDetalle, type PedidoFila } from './api';
import { contar, coordenada, dia, euros, fecha, fechaHora, num } from './format';
import { navigationLink, routeLink } from './Routes';
import { Cargado, Code, DataTable, DetailDialog, EmptyResults, Fact, Frescura, PageTitle, Pager, Select, Status, estadoTexto, type Opcion } from './ui';
import { textos, useIdioma, useTextos } from './i18n';

const TAMANO = 25;
const estados = ['En reparto', 'En fabricación', 'Entregado'];
const ordenes = ['codigo', 'entrega', 'frescura', '-unidades', '-importe', 'provincia'];

const T = textos({
  es: {
    orden: { codigo: 'Código', entrega: 'Entrega más próxima', frescura: 'Menor frescura', '-unidades': 'Más unidades', '-importe': 'Mayor importe', provincia: 'Provincia' } as Record<string, string>,
    borrarBusqueda: 'Borrar búsqueda',
    titulo: 'Pedidos',
    intro: 'Los 133 pedidos de la base de datos, con la ruta, la entrega prevista y la frescura al llegar.',
    buscar: 'Buscar pedido, cliente, municipio o ruta',
    estado: 'Estado',
    todosEstados: 'Todos los estados',
    provincia: 'Provincia',
    todasProvincias: 'Todas las provincias',
    ordenar: 'Ordenar',
    prefijoOrden: 'Orden:',
    listaPedidos: 'Lista de pedidos',
    colPedido: 'Pedido',
    colCliente: 'Cliente',
    colDestino: 'Destino',
    colUnidades: 'Unidades',
    colRuta: 'Ruta',
    colEntrega: 'Entrega prevista',
    colFrescura: 'Frescura',
    colEstado: 'Estado',
    verPedido: (codigo: string) => `Ver pedido ${codigo}`,
    lineas: (n: string) => `${n} líneas`,
    nounPedidos: 'pedidos',
    pedido: (codigo: string) => `Pedido ${codigo}`,
    cargando: 'Cargando el pedido…',
    fechaPedido: 'Fecha del pedido',
    unidades: 'Unidades',
    uds: (n: string) => `${n} u.`,
    importe: 'Importe',
    ruta: 'Ruta',
    salida: 'Salida de Mataró',
    entregaPrevista: 'Entrega prevista',
    fabricacion: 'Fabricación',
    dia: 'día',
    dias: 'días',
    vidaAlLlegar: 'Vida útil al llegar',
    vidaDe: (v: string, d: number) => `${v} de ${d} días`,
    caducidadLiteral: 'Caducidad según el enunciado',
    literalAntes: (f: string, n: string) => `${f} · ${n} antes de estar fabricado`,
    literalDespues: (f: string, n: string) => `${f} · ${n} después de estar fabricado`,
    literalNota: 'Con la caducidad del enunciado (pedido + fabricación + caducidad) este pedido caducaría antes de estar fabricado: por eso Rutia fabrica cada producto para que acabe justo antes de salir.',
    diasN: (n: number) => `${n} días`,
    seEntrega: 'Se entrega',
    alaIda: 'A la ida',
    alaVuelta: 'A la vuelta, camino de Mataró',
    coordenadas: 'Coordenadas',
    corregidas: ' corregidas',
    direccion: (dir: string, ciudad: string) => `Dirección en la BBDD: ${dir}, ${ciudad} (datos ficticios). El municipio real sale de las coordenadas.`,
    envios: 'Envíos',
    camion: 'camión',
    camiones: 'camiones',
    categorias: 'Categorías',
    categoriasPedido: 'Categorías del pedido',
    categoria: 'Categoría',
    lineasCol: 'Líneas',
    vidaUtil: 'Vida útil',
    verLineas: (n: number) => `Ver las ${n} líneas con su calendario de fabricación`,
    lineasPedido: 'Líneas del pedido',
    producto: 'Producto',
    cantidad: 'Cantidad',
    empieza: 'Empieza a fabricarse',
    caduca: 'Caduca',
    navegar: 'Navegar al pedido',
    verRuta: 'Ver la ruta',
  },
  en: {
    orden: { codigo: 'Code', entrega: 'Soonest delivery', frescura: 'Lowest freshness', '-unidades': 'Most units', '-importe': 'Highest amount', provincia: 'Province' } as Record<string, string>,
    borrarBusqueda: 'Clear search',
    titulo: 'Orders',
    intro: 'All 133 orders in the database, with their route, expected delivery and freshness on arrival.',
    buscar: 'Search order, customer, municipality or route',
    estado: 'Status',
    todosEstados: 'All statuses',
    provincia: 'Province',
    todasProvincias: 'All provinces',
    ordenar: 'Sort',
    prefijoOrden: 'Sort:',
    listaPedidos: 'Order list',
    colPedido: 'Order',
    colCliente: 'Customer',
    colDestino: 'Destination',
    colUnidades: 'Units',
    colRuta: 'Route',
    colEntrega: 'Expected delivery',
    colFrescura: 'Freshness',
    colEstado: 'Status',
    verPedido: (codigo: string) => `View order ${codigo}`,
    lineas: (n: string) => `${n} lines`,
    nounPedidos: 'orders',
    pedido: (codigo: string) => `Order ${codigo}`,
    cargando: 'Loading the order…',
    fechaPedido: 'Order date',
    unidades: 'Units',
    uds: (n: string) => `${n} units`,
    importe: 'Amount',
    ruta: 'Route',
    salida: 'Departure from Mataró',
    entregaPrevista: 'Expected delivery',
    fabricacion: 'Manufacturing',
    dia: 'day',
    dias: 'days',
    vidaAlLlegar: 'Shelf life on arrival',
    vidaDe: (v: string, d: number) => `${v} of ${d} days`,
    caducidadLiteral: 'Expiry as in the brief',
    literalAntes: (f: string, n: string) => `${f} · ${n} before it is made`,
    literalDespues: (f: string, n: string) => `${f} · ${n} after it is made`,
    literalNota: 'With the brief’s expiry rule (order + manufacturing + shelf life) this order would expire before it is made: that is why Rutia finishes each product just before departure.',
    diasN: (n: number) => `${n} days`,
    seEntrega: 'Delivered',
    alaIda: 'On the way out',
    alaVuelta: 'On the way back to Mataró',
    coordenadas: 'Coordinates',
    corregidas: ' corrected',
    direccion: (dir: string, ciudad: string) => `Address in the database: ${dir}, ${ciudad} (fictitious data). The real municipality comes from the coordinates.`,
    envios: 'Shipments',
    camion: 'truck',
    camiones: 'trucks',
    categorias: 'Categories',
    categoriasPedido: 'Order categories',
    categoria: 'Category',
    lineasCol: 'Lines',
    vidaUtil: 'Shelf life',
    verLineas: (n: number) => `View the ${n} lines with their manufacturing schedule`,
    lineasPedido: 'Order lines',
    producto: 'Product',
    cantidad: 'Quantity',
    empieza: 'Production starts',
    caduca: 'Expires',
    navegar: 'Navigate to the order',
    verRuta: 'View the route',
  },
  ca: {
    orden: { codigo: 'Codi', entrega: 'Lliurament més proper', frescura: 'Menys frescor', '-unidades': 'Més unitats', '-importe': 'Major import', provincia: 'Província' } as Record<string, string>,
    borrarBusqueda: 'Esborra la cerca',
    titulo: 'Comandes',
    intro: 'Les 133 comandes de la base de dades, amb la ruta, el lliurament previst i la frescor en arribar.',
    buscar: 'Cerca comanda, client, municipi o ruta',
    estado: 'Estat',
    todosEstados: 'Tots els estats',
    provincia: 'Província',
    todasProvincias: 'Totes les províncies',
    ordenar: 'Ordena',
    prefijoOrden: 'Ordre:',
    listaPedidos: 'Llista de comandes',
    colPedido: 'Comanda',
    colCliente: 'Client',
    colDestino: 'Destinació',
    colUnidades: 'Unitats',
    colRuta: 'Ruta',
    colEntrega: 'Lliurament previst',
    colFrescura: 'Frescor',
    colEstado: 'Estat',
    verPedido: (codigo: string) => `Mostra la comanda ${codigo}`,
    lineas: (n: string) => `${n} línies`,
    nounPedidos: 'comandes',
    pedido: (codigo: string) => `Comanda ${codigo}`,
    cargando: 'Carregant la comanda…',
    fechaPedido: 'Data de la comanda',
    unidades: 'Unitats',
    uds: (n: string) => `${n} u.`,
    importe: 'Import',
    ruta: 'Ruta',
    salida: 'Sortida de Mataró',
    entregaPrevista: 'Lliurament previst',
    fabricacion: 'Fabricació',
    dia: 'dia',
    dias: 'dies',
    vidaAlLlegar: 'Vida útil en arribar',
    vidaDe: (v: string, d: number) => `${v} de ${d} dies`,
    caducidadLiteral: 'Caducitat segons l’enunciat',
    literalAntes: (f: string, n: string) => `${f} · ${n} abans d’estar fabricat`,
    literalDespues: (f: string, n: string) => `${f} · ${n} després d’estar fabricat`,
    literalNota: 'Amb la caducitat de l’enunciat (comanda + fabricació + caducitat) aquesta comanda caducaria abans d’estar fabricada: per això Rutia fabrica cada producte perquè acabi just abans de sortir.',
    diasN: (n: number) => `${n} dies`,
    seEntrega: 'Es lliura',
    alaIda: 'A l’anada',
    alaVuelta: 'A la tornada, de camí a Mataró',
    coordenadas: 'Coordenades',
    corregidas: ' corregides',
    direccion: (dir: string, ciudad: string) => `Adreça a la BBDD: ${dir}, ${ciudad} (dades fictícies). El municipi real surt de les coordenades.`,
    envios: 'Enviaments',
    camion: 'camió',
    camiones: 'camions',
    categorias: 'Categories',
    categoriasPedido: 'Categories de la comanda',
    categoria: 'Categoria',
    lineasCol: 'Línies',
    vidaUtil: 'Vida útil',
    verLineas: (n: number) => `Mostra les ${n} línies amb el seu calendari de fabricació`,
    lineasPedido: 'Línies de la comanda',
    producto: 'Producte',
    cantidad: 'Quantitat',
    empieza: 'Comença a fabricar-se',
    caduca: 'Caduca',
    navegar: 'Navega a la comanda',
    verRuta: 'Mostra la ruta',
  },
});

export function useDebounced<T>(value: T, delay = 250) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

/** Conserva los últimos datos mostrados mientras llega la siguiente página. */
export function useLatest<T>(carga: Carga<T>) {
  const [latest, setLatest] = useState<T | null>(null);
  useEffect(() => { if (carga.estado === 'listo') setLatest(carga.datos); }, [carga]);
  return latest;
}

export function SearchField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const t = useTextos(T);
  return (
    <div className="search-control">
      <Search size={18} aria-hidden="true" />
      <input ref={input} type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
      {value && <button type="button" className="clear-search" aria-label={t.borrarBusqueda} onClick={() => { onChange(''); input.current?.focus(); }}><X size={16} aria-hidden="true" /></button>}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, prefix }: {
  label: string; value: string; onChange: (value: string) => void; options: Opcion[]; prefix?: string;
}) {
  return <Select className="select-control" label={label} value={value} onChange={onChange} options={options} prefix={prefix}
    icon={<ListFilter size={17} aria-hidden="true" />} />;
}

type ListaPedidos = Pagina<PedidoFila> & { provincias: string[] };

export function OrdersPage({ open }: { open?: string }) {
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState('');
  const [provincia, setProvincia] = useState('');
  const [orden, setOrden] = useState('codigo');
  const [pagina, setPagina] = useState(1);
  const [intento, setIntento] = useState(0);
  const q = useDebounced(texto.trim());
  const carga = useApi<ListaPedidos>(`/pedidos${query({ q, estado, provincia, orden, pagina, tamano: TAMANO })}`, intento);
  const lista = useLatest(carga);
  const t = useTextos(T);
  const { idioma } = useIdioma();
  const filter = (apply: () => void) => { apply(); setPagina(1); };
  const reset = () => { setTexto(''); setEstado(''); setProvincia(''); setPagina(1); };

  return (
    <>
      <PageTitle title={t.titulo}>{t.intro}</PageTitle>
      <section className="sheet records" aria-label={t.titulo}>
        <div className="filters">
          <SearchField label={t.buscar} value={texto} onChange={(value) => filter(() => setTexto(value))} />
          <SelectField label={t.estado} value={estado} onChange={(value) => filter(() => setEstado(value))}
            options={[{ value: '', label: t.todosEstados }, ...estados.map((value) => ({ value, label: estadoTexto(value, idioma) }))]} />
          <SelectField label={t.provincia} value={provincia} onChange={(value) => filter(() => setProvincia(value))}
            options={[{ value: '', label: t.todasProvincias }, ...(lista?.provincias ?? []).map((value) => ({ value, label: value }))]} />
          <SelectField label={t.ordenar} prefix={t.prefijoOrden} value={orden} onChange={(value) => filter(() => setOrden(value))}
            options={ordenes.map((value) => ({ value, label: t.orden[value] }))} />
        </div>
        {!lista ? <Cargado carga={carga} onRetry={() => setIntento((v) => v + 1)}>{() => null}</Cargado> : lista.items.length ? <>
          <div aria-busy={carga.estado === 'cargando'} className="records-body">
            <DataTable label={t.listaPedidos} action columns={[
              { label: t.colPedido }, { label: t.colCliente }, { label: t.colDestino }, { label: t.colUnidades, numeric: true },
              { label: t.colRuta }, { label: t.colEntrega }, { label: t.colFrescura }, { label: t.colEstado },
            ]} rows={lista.items.map((pedido) => ({
              id: pedido.id_pedido,
              open: () => { window.location.hash = `pedidos/${pedido.codigo}`; },
              openLabel: t.verPedido(pedido.codigo),
              cells: [
                <Code>{pedido.codigo}</Code>,
                <span className="cell-stack"><strong>{pedido.cliente}</strong><small>{t.lineas(String(pedido.lineas))} · {euros(pedido.importe)}</small></span>,
                <span className="cell-stack"><strong>{pedido.municipio ?? '—'}</strong><small>{pedido.provincia}</small></span>,
                num(pedido.unidades),
                <a className="inline-link" href={routeLink(pedido.ruta)}><Code>{pedido.ruta}</Code></a>,
                fechaHora(pedido.entrega),
                <Frescura value={pedido.frescura} compact />,
                <Status label={pedido.estado} />,
              ],
            }))} />
          </div>
          <Pager pagina={lista.pagina} tamano={lista.tamano} total={lista.total} noun={t.nounPedidos} onPage={setPagina} />
        </> : <EmptyResults reset={reset} />}
      </section>
      <OrderDialog codigo={open} onClose={() => { window.location.hash = 'pedidos'; }} />
    </>
  );
}

function OrderDialog({ codigo, onClose }: { codigo?: string; onClose: () => void }) {
  const t = useTextos(T);
  const carga = useApi<PedidoDetalle>(codigo ? `/pedidos/${codigo}` : null);
  return (
    <DetailDialog open={Boolean(codigo)} title={t.pedido(codigo ?? '')} onClose={onClose}
      subtitle={carga.estado === 'listo' ? `${carga.datos.cliente} · ${carga.datos.municipio ?? carga.datos.ciudad}, ${carga.datos.provincia}` : undefined}>
      <Cargado carga={carga} label={t.cargando}>{(pedido) => <OrderBody pedido={pedido} />}</Cargado>
    </DetailDialog>
  );
}

function OrderBody({ pedido }: { pedido: PedidoDetalle }) {
  const t = useTextos(T);
  const pending = pedido.entregas.find((entrega) => entrega.estado !== 'Entregado');
  const entrega = pending ?? pedido.entregas[0];
  return <>
    <div className="dialog-status"><Status label={pedido.estado} /><Frescura value={pedido.frescura} /></div>
    <dl className="facts-grid">
      <Fact label={t.fechaPedido} value={fecha(pedido.fecha_pedido)} />
      <Fact label={t.unidades} value={t.uds(num(pedido.unidades))} />
      <Fact label={t.importe} value={euros(pedido.importe, true)} />
      <Fact label={t.ruta} value={<a className="inline-link" href={routeLink(pedido.ruta)}><Code>{pedido.ruta}</Code> · {pedido.camion}</a>} />
      <Fact label={t.salida} value={fechaHora(pedido.salida)} />
      <Fact label={t.entregaPrevista} value={fechaHora(pedido.entrega)} />
      <Fact label={t.fabricacion} value={entrega ? `${dia(entrega.fabricacionInicio)} → ${dia(entrega.salida ?? pedido.salida)} · ${contar(pedido.fabricacion_max_dias, t.dia, t.dias)}` : contar(pedido.fabricacion_max_dias, t.dia, t.dias)} />
      <Fact label={t.vidaAlLlegar} value={entrega ? t.vidaDe(num(entrega.vidaUtilDias, 1), entrega.caducidadDias) : t.diasN(pedido.caducidad_min_dias)} />
      <Fact label={t.caducidadLiteral} value={<>{pedido.caducidadLiteral.margenDias < 0
        ? t.literalAntes(fecha(pedido.caducidadLiteral.caduca), contar(-pedido.caducidadLiteral.margenDias, t.dia, t.dias))
        : t.literalDespues(fecha(pedido.caducidadLiteral.caduca), contar(pedido.caducidadLiteral.margenDias, t.dia, t.dias))}</>} />
      {entrega && <Fact label={t.seEntrega} value={entrega.sentido === 'ida' ? t.alaIda : t.alaVuelta} />}
      <Fact label={t.coordenadas} value={<><span className="coord">{coordenada(pedido.latitud, pedido.longitud)}</span>{pedido.estado_coordenadas !== 'valida' && <small className="fact-note">{t.corregidas}</small>}</>} />
    </dl>
    <p className="dialog-note">{t.direccion(pedido.direccion, pedido.ciudad)}</p>
    {pedido.caducidadLiteral.margenDias < 0 && <p className="dialog-note">{t.literalNota}</p>}
    {pedido.entregas.length > 1 && (
      <section className="dialog-section">
        <h3>{t.envios} <span>{contar(pedido.entregas.length, t.camion, t.camiones)}</span></h3>
        <ul className="plain-list">{pedido.entregas.map((entrega) => (
          <li key={entrega.envio}><Code>{entrega.envio}</Code> · {entrega.ruta} · {fechaHora(entrega.llegada)} · {t.uds(num(entrega.unidades))} <Frescura value={entrega.frescura} compact /></li>
        ))}</ul>
      </section>
    )}
    <section className="dialog-section">
      <h3>{t.categorias} <span>{t.lineas(String(pedido.lineas))}</span></h3>
      <div className="table-region table-region--compact" role="region" aria-label={t.categoriasPedido} tabIndex={0}>
        <table>
          <thead><tr><th scope="col">{t.categoria}</th><th scope="col" className="numeric">{t.unidades}</th><th scope="col" className="numeric">{t.lineasCol}</th><th scope="col" className="numeric">{t.fabricacion}</th><th scope="col" className="numeric">{t.vidaUtil}</th></tr></thead>
          <tbody>{pedido.categorias.map((cat) => (
            <tr key={cat.categoria}>
              <th scope="row">{cat.categoria}</th><td className="numeric">{num(cat.unidades)}</td><td className="numeric">{cat.lineas}</td>
              <td className="numeric">{cat.fabricacion_dias} d</td><td className="numeric">{num(cat.caducidad_dias)} d</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </section>
    <details className="dialog-section dialog-lines">
      <summary>{t.verLineas(pedido.lineasDetalle.length)}</summary>
      <div className="table-region table-region--compact" role="region" aria-label={t.lineasPedido} tabIndex={0}>
        <table>
          <thead><tr><th scope="col">{t.producto}</th><th scope="col" className="numeric">{t.cantidad}</th><th scope="col" className="numeric">{t.importe}</th><th scope="col">{t.empieza}</th><th scope="col">{t.caduca}</th></tr></thead>
          <tbody>{pedido.lineasDetalle.map((linea) => (
            <tr key={linea.numero_linea}>
              <th scope="row"><a className="inline-link" href={`#productos/${linea.id_producto}`}>{linea.producto}</a></th>
              <td className="numeric">{num(linea.cantidad)}</td><td className="numeric">{euros(linea.importe, true)}</td>
              <td>{dia(linea.inicio_fabricacion)}</td><td>{fecha(linea.caduca)}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </details>
    <div className="dialog-actions">
      {pending && <a className="button button--ink" href={navigationLink(pedido.codigo)}><Navigation2 size={17} aria-hidden="true" /> {t.navegar}</a>}
      <a className="button button--quiet" href={routeLink(pedido.ruta)}><Route size={17} aria-hidden="true" /> {t.verRuta}</a>
    </div>
  </>;
}
