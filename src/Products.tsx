import { useState } from 'react';
import { query, useApi, type Pagina, type ProductoDetalle, type ProductoFila } from './api';
import { dia, euros, fecha, num } from './format';
import { SearchField, SelectField, useDebounced, useLatest } from './Orders';
import { Cargado, Code, DataTable, DetailDialog, EmptyResults, Fact, PageTitle, Pager, Status } from './ui';
import { textos, useTextos } from './i18n';

const TAMANO = 25;
const ordenes = ['-unidades_pedidas', 'caducidad_dias', '-tiempo_fabricacion_medio_dias', '-precio_venta', 'id_producto'];

const T = textos({
  es: {
    orden: { '-unidades_pedidas': 'Más pedidos', caducidad_dias: 'Vida útil más corta', '-tiempo_fabricacion_medio_dias': 'Fabricación más larga', '-precio_venta': 'Precio más alto', id_producto: 'Código' } as Record<string, string>,
    titulo: 'Productos',
    intro: 'Catálogo de 10.000 productos: fabricación, vida útil y los lotes que hay que fabricar para cada salida.',
    buscar: 'Buscar producto, categoría o código',
    categoria: 'Categoría',
    todasCategorias: 'Todas las categorías',
    ordenar: 'Ordenar',
    prefijoOrden: 'Orden:',
    soloConPedidos: 'Solo con pedidos',
    listaProductos: 'Lista de productos',
    colProducto: 'Producto',
    colFabricacion: 'Fabricación',
    colVidaUtil: 'Vida útil',
    colPrecio: 'Precio',
    colUnidadesPedidas: 'Unidades pedidas',
    colPedidos: 'Pedidos',
    verProducto: (nombre: string) => `Ver producto ${nombre}`,
    nounProductos: 'productos',
    enRojo: 'En rojo',
    notaRojo: ': productos cuya fabricación dura tanto o más que su vida útil (dato de la BBDD). Con fabricación sincronizada no caducan, porque la vida útil empieza a contar al salir.',
    producto: 'Producto',
    cargando: 'Cargando el producto…',
    dias: (n: number | string) => `${n} días`,
    precioVenta: 'Precio de venta',
    lotes: 'Lotes',
    lotesPorSalida: 'Lotes por salida',
    unLotePorDia: 'un lote por día de carga',
    lotesProducto: 'Lotes del producto',
    colLote: 'Lote',
    colEmpieza: 'Empieza',
    colSale: 'Sale',
    colCaduca: 'Caduca',
    colUnidades: 'Unidades',
    colEstado: 'Estado',
    sinPedidos: 'Este producto no aparece en ningún pedido.',
  },
  en: {
    orden: { '-unidades_pedidas': 'Most ordered', caducidad_dias: 'Shortest shelf life', '-tiempo_fabricacion_medio_dias': 'Longest manufacturing time', '-precio_venta': 'Highest price', id_producto: 'Code' } as Record<string, string>,
    titulo: 'Products',
    intro: 'Catalogue of 10,000 products: manufacturing, shelf life and the batches that must be made for each departure.',
    buscar: 'Search product, category or code',
    categoria: 'Category',
    todasCategorias: 'All categories',
    ordenar: 'Sort',
    prefijoOrden: 'Sort:',
    soloConPedidos: 'Only with orders',
    listaProductos: 'Product list',
    colProducto: 'Product',
    colFabricacion: 'Manufacturing',
    colVidaUtil: 'Shelf life',
    colPrecio: 'Price',
    colUnidadesPedidas: 'Units ordered',
    colPedidos: 'Orders',
    verProducto: (nombre: string) => `View product ${nombre}`,
    nounProductos: 'products',
    enRojo: 'In red',
    notaRojo: ': products whose manufacturing takes as long as, or longer than, their shelf life (database data). With synchronised manufacturing they do not expire, because shelf life starts counting on departure.',
    producto: 'Product',
    cargando: 'Loading the product…',
    dias: (n: number | string) => `${n} days`,
    precioVenta: 'Selling price',
    lotes: 'Batches',
    lotesPorSalida: 'Batches by departure',
    unLotePorDia: 'one batch per loading day',
    lotesProducto: 'Product batches',
    colLote: 'Batch',
    colEmpieza: 'Starts',
    colSale: 'Departs',
    colCaduca: 'Expires',
    colUnidades: 'Units',
    colEstado: 'Status',
    sinPedidos: 'This product does not appear in any order.',
  },
  ca: {
    orden: { '-unidades_pedidas': 'Més demanats', caducidad_dias: 'Vida útil més curta', '-tiempo_fabricacion_medio_dias': 'Fabricació més llarga', '-precio_venta': 'Preu més alt', id_producto: 'Codi' } as Record<string, string>,
    titulo: 'Productes',
    intro: 'Catàleg de 10.000 productes: fabricació, vida útil i els lots que cal fabricar per a cada sortida.',
    buscar: 'Cerca producte, categoria o codi',
    categoria: 'Categoria',
    todasCategorias: 'Totes les categories',
    ordenar: 'Ordena',
    prefijoOrden: 'Ordre:',
    soloConPedidos: 'Només amb comandes',
    listaProductos: 'Llista de productes',
    colProducto: 'Producte',
    colFabricacion: 'Fabricació',
    colVidaUtil: 'Vida útil',
    colPrecio: 'Preu',
    colUnidadesPedidas: 'Unitats demanades',
    colPedidos: 'Comandes',
    verProducto: (nombre: string) => `Mostra el producte ${nombre}`,
    nounProductos: 'productes',
    enRojo: 'En vermell',
    notaRojo: ': productes la fabricació dels quals dura tant com la seva vida útil o més (dada de la BBDD). Amb fabricació sincronitzada no caduquen, perquè la vida útil comença a comptar en sortir.',
    producto: 'Producte',
    cargando: 'Carregant el producte…',
    dias: (n: number | string) => `${n} dies`,
    precioVenta: 'Preu de venda',
    lotes: 'Lots',
    lotesPorSalida: 'Lots per sortida',
    unLotePorDia: 'un lot per dia de càrrega',
    lotesProducto: 'Lots del producte',
    colLote: 'Lot',
    colEmpieza: 'Comença',
    colSale: 'Surt',
    colCaduca: 'Caduca',
    colUnidades: 'Unitats',
    colEstado: 'Estat',
    sinPedidos: 'Aquest producte no apareix en cap comanda.',
  },
});

type ListaProductos = Pagina<ProductoFila> & { categorias: string[] };

export function ProductsPage({ open }: { open?: string }) {
  const [texto, setTexto] = useState('');
  const [categoria, setCategoria] = useState('');
  const [conPedidos, setConPedidos] = useState(true);
  const [orden, setOrden] = useState('-unidades_pedidas');
  const [pagina, setPagina] = useState(1);
  const [intento, setIntento] = useState(0);
  const q = useDebounced(texto.trim());
  const carga = useApi<ListaProductos>(`/productos${query({ q, categoria, con_pedidos: conPedidos, orden, pagina, tamano: TAMANO })}`, intento);
  const lista = useLatest(carga);
  const t = useTextos(T);
  const filter = (apply: () => void) => { apply(); setPagina(1); };
  const reset = () => { setTexto(''); setCategoria(''); setConPedidos(false); setPagina(1); };
  const id = open && /^\d+$/.test(open) ? open : undefined;

  return (
    <>
      <PageTitle title={t.titulo}>{t.intro}</PageTitle>
      <section className="sheet records" aria-label={t.titulo}>
        <div className="filters">
          <SearchField label={t.buscar} value={texto} onChange={(value) => filter(() => setTexto(value))} />
          <SelectField label={t.categoria} value={categoria} onChange={(value) => filter(() => setCategoria(value))}
            options={[{ value: '', label: t.todasCategorias }, ...(lista?.categorias ?? []).map((value) => ({ value, label: value }))]} />
          <SelectField label={t.ordenar} prefix={t.prefijoOrden} value={orden} onChange={(value) => filter(() => setOrden(value))}
            options={ordenes.map((value) => ({ value, label: t.orden[value] }))} />
          <label className="switch-control">
            <input type="checkbox" role="switch" checked={conPedidos} onChange={(event) => filter(() => setConPedidos(event.target.checked))} />
            <span className="switch" aria-hidden="true" />
            <span>{t.soloConPedidos}</span>
          </label>
        </div>
        {!lista ? <Cargado carga={carga} onRetry={() => setIntento((v) => v + 1)}>{() => null}</Cargado> : lista.items.length ? <>
          <div aria-busy={carga.estado === 'cargando'} className="records-body">
            <DataTable label={t.listaProductos} action columns={[
              { label: t.colProducto }, { label: t.categoria }, { label: t.colFabricacion, numeric: true }, { label: t.colVidaUtil, numeric: true },
              { label: t.colPrecio, numeric: true }, { label: t.colUnidadesPedidas, numeric: true }, { label: t.colPedidos, numeric: true },
            ]} rows={lista.items.map((producto) => ({
              id: producto.id_producto,
              open: () => { window.location.hash = `productos/${producto.id_producto}`; },
              openLabel: t.verProducto(producto.nombre),
              cells: [
                <span className="cell-stack"><strong>{producto.nombre}</strong><small><Code>#{producto.id_producto}</Code></small></span>,
                producto.categoria,
                <span className={producto.fabricacion_ge_caducidad ? 'text-alarm' : undefined}>{producto.tiempo_fabricacion_medio_dias} d</span>,
                `${num(producto.caducidad_dias)} d`,
                euros(producto.precio_venta, true),
                num(producto.unidades_pedidas),
                num(producto.pedidos),
              ],
            }))} />
          </div>
          <Pager pagina={lista.pagina} tamano={lista.tamano} total={lista.total} noun={t.nounProductos} onPage={setPagina} />
        </> : <EmptyResults reset={reset} />}
        <p className="records-note"><span className="text-alarm">{t.enRojo}</span>{t.notaRojo}</p>
      </section>
      <ProductDialog id={id} onClose={() => { window.location.hash = 'productos'; }} />
    </>
  );
}

function ProductDialog({ id, onClose }: { id?: string; onClose: () => void }) {
  const t = useTextos(T);
  const carga = useApi<ProductoDetalle>(id ? `/productos/${id}` : null);
  return (
    <DetailDialog open={Boolean(id)} title={carga.estado === 'listo' ? carga.datos.nombre : t.producto} onClose={onClose}
      subtitle={carga.estado === 'listo' ? `${carga.datos.categoria} · #${carga.datos.id_producto}` : undefined}>
      <Cargado carga={carga} label={t.cargando}>
        {(producto) => <>
          <dl className="facts-grid">
            <Fact label={t.colFabricacion} value={t.dias(producto.tiempo_fabricacion_medio_dias)} />
            <Fact label={t.colVidaUtil} value={t.dias(num(producto.caducidad_dias))} />
            <Fact label={t.precioVenta} value={euros(producto.precio_venta, true)} />
            <Fact label={t.colUnidadesPedidas} value={num(producto.unidades_pedidas)} />
            <Fact label={t.colPedidos} value={num(producto.pedidos)} />
            <Fact label={t.lotes} value={num(producto.lotes.length)} />
          </dl>
          <section className="dialog-section">
            <h3>{t.lotesPorSalida} <span>{t.unLotePorDia}</span></h3>
            {producto.lotes.length ? (
              <div className="table-region table-region--compact" role="region" aria-label={t.lotesProducto} tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">{t.colLote}</th><th scope="col">{t.colEmpieza}</th><th scope="col">{t.colSale}</th><th scope="col">{t.colCaduca}</th><th scope="col" className="numeric">{t.colUnidades}</th><th scope="col">{t.colPedidos}</th><th scope="col">{t.colEstado}</th></tr></thead>
                  <tbody>{producto.lotes.map((lote) => (
                    <tr key={lote.lote}>
                      <th scope="row"><Code>{lote.lote}</Code></th>
                      <td>{dia(lote.inicioFabricacion)}</td><td>{dia(lote.salida)}</td><td>{fecha(lote.caduca)}</td>
                      <td className="numeric">{num(lote.unidades)}</td>
                      <td className="lot-orders">{lote.pedidos.map((pedido) => <a key={pedido} className="inline-link" href={`#pedidos/${pedido}`}><Code>{pedido}</Code></a>)}</td>
                      <td><Status label={lote.estado} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            ) : <p className="dialog-note">{t.sinPedidos}</p>}
          </section>
        </>}
      </Cargado>
    </DetailDialog>
  );
}
