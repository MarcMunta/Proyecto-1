import { useMemo } from 'react';
import { ChevronDown, ExternalLink, GitCompare } from 'lucide-react';
import type { Carga, ComparacionRuta, MetodoComparado, OpcionComparada, TotalesComparados } from './api';
import { euros, km, num, pct } from './format';
import type { ComparisonOverlay } from './map/markers';
import { Failure, Loading } from './ui';
import { textos, useTextos } from './i18n';

const T = textos({
  es: {
    compare: 'Comparar',
    compareWith: 'Comparar la ruta con',
    names: { rutia: 'Rutia', navegador: 'Navegador tipo Google Maps', directo: 'Sin planificar' },
    short: { rutia: 'Rutia', navegador: 'Navegador', directo: 'Sin planificar' },
    hints: { rutia: 'Ordena por coste con normas, carga y frío', navegador: 'Mismas paradas, el orden más rápido', directo: 'Un camión por pedido' },
    loading: 'Calculando las alternativas…',
    caption: 'Rutia frente a las alternativas, con las mismas normas y los mismos costes',
    rows: { camiones: 'Camiones', km: 'Distancia', horas: 'Horas', litros: 'Gasóleo', coste: 'Coste', frescuraMin: 'Frescura mín.' },
    sameOrder: 'El navegador elige el mismo orden que Rutia: en esta ruta manda la distancia. La diferencia aparece en el plan completo.',
    kmLess: (d: string) => `hace ${d} menos`, kmMore: (d: string) => `hace ${d} más`, kmSame: 'hace los mismos kilómetros',
    navWorse: (kmText: string, extra: string, fresh: string) => `El navegador cambia el orden y ${kmText}, pero cuesta ${extra} más${fresh}.`,
    fresher: (nav: string, rutia: string) => ` y la entrega menos fresca llega al ${nav} (con Rutia, al ${rutia})`,
    why: 'Rutia ordena con el simulador: cuenta la carga a bordo (más palets, más consumo) y las horas del equipo de frío, que el navegador no ve.',
    navInfeasible: 'El orden del navegador deja alguna entrega por debajo de la frescura mínima: no sería un reparto válido.',
    navCheaper: (d: string) => `Aquí el orden del navegador sale ${d} más barato: con muchas paradas Rutia usa una búsqueda local y no siempre da con el mejor orden.`,
    direct: (n: number, extra: string, rise: string) => `Sin planificar harían falta ${n} camiones y ${extra} más (+${rise}).`,
    order: 'Orden',
    google: 'Abrir en Google Maps',
    googleRutia: 'orden de Rutia', googleNav: 'orden del navegador',
    newTab: '(se abre en otra pestaña)',
    googleNote: 'Google Maps calcula para un coche y sin normas: el camión va a 80 km/h como máximo, para a descansar y descarga en cada parada.',
    wholePlan: 'En todo el plan',
    planNav: (changed: number, total: number, kmText: string, litres: string, extra: string) =>
      `El navegador cambia el orden en ${changed} de ${total} rutas: ${kmText}, pero gasta ${litres} más de gasóleo y cuesta ${extra} más.`,
    moreMethods: 'Comparación con otros cinco métodos',
  },
  en: {
    compare: 'Compare',
    compareWith: 'Compare the route with',
    names: { rutia: 'Rutia', navegador: 'Google Maps–style navigator', directo: 'No planning' },
    short: { rutia: 'Rutia', navegador: 'Navigator', directo: 'No planning' },
    hints: { rutia: 'Orders by cost, with rules, load and reefer', navegador: 'Same stops, fastest order', directo: 'One truck per order' },
    loading: 'Working out the alternatives…',
    caption: 'Rutia against the alternatives, with the same rules and the same costs',
    rows: { camiones: 'Trucks', km: 'Distance', horas: 'Hours', litros: 'Diesel', coste: 'Cost', frescuraMin: 'Min. freshness' },
    sameOrder: 'The navigator picks the same order as Rutia: on this route distance decides. The difference shows across the whole plan.',
    kmLess: (d: string) => `drives ${d} less`, kmMore: (d: string) => `drives ${d} more`, kmSame: 'drives the same distance',
    navWorse: (kmText: string, extra: string, fresh: string) => `The navigator changes the order and ${kmText}, but costs ${extra} more${fresh}.`,
    fresher: (nav: string, rutia: string) => `, and the least fresh delivery arrives at ${nav} (with Rutia, ${rutia})`,
    why: 'Rutia orders with the simulator: it counts the load on board (more pallets, more diesel) and the reefer hours, which the navigator cannot see.',
    navInfeasible: 'The navigator’s order leaves a delivery below the minimum freshness: it would not be a valid plan.',
    navCheaper: (d: string) => `Here the navigator’s order is ${d} cheaper: with many stops Rutia uses a local search and does not always find the best order.`,
    direct: (n: number, extra: string, rise: string) => `Without planning it would take ${n} trucks and ${extra} more (+${rise}).`,
    order: 'Order',
    google: 'Open in Google Maps',
    googleRutia: 'Rutia’s order', googleNav: 'navigator’s order',
    newTab: '(opens in a new tab)',
    googleNote: 'Google Maps times a car with no rules: the truck tops out at 80 km/h, stops to rest and unloads at every stop.',
    wholePlan: 'Across the whole plan',
    planNav: (changed: number, total: number, kmText: string, litres: string, extra: string) =>
      `The navigator changes the order on ${changed} of ${total} routes: it ${kmText}, but burns ${litres} more diesel and costs ${extra} more.`,
    moreMethods: 'Comparison with five other methods',
  },
  ca: {
    compare: 'Compara',
    compareWith: 'Compara la ruta amb',
    names: { rutia: 'Rutia', navegador: 'Navegador tipus Google Maps', directo: 'Sense planificar' },
    short: { rutia: 'Rutia', navegador: 'Navegador', directo: 'Sense planificar' },
    hints: { rutia: 'Ordena per cost amb normes, càrrega i fred', navegador: 'Mateixes parades, l’ordre més ràpid', directo: 'Un camió per comanda' },
    loading: 'Calculant les alternatives…',
    caption: 'Rutia davant les alternatives, amb les mateixes normes i els mateixos costos',
    rows: { camiones: 'Camions', km: 'Distància', horas: 'Hores', litros: 'Gasoil', coste: 'Cost', frescuraMin: 'Frescor mín.' },
    sameOrder: 'El navegador tria el mateix ordre que Rutia: en aquesta ruta mana la distància. La diferència apareix en el pla complet.',
    kmLess: (d: string) => `fa ${d} menys`, kmMore: (d: string) => `fa ${d} més`, kmSame: 'fa els mateixos quilòmetres',
    navWorse: (kmText: string, extra: string, fresh: string) => `El navegador canvia l’ordre i ${kmText}, però costa ${extra} més${fresh}.`,
    fresher: (nav: string, rutia: string) => ` i el lliurament menys fresc arriba al ${nav} (amb Rutia, al ${rutia})`,
    why: 'Rutia ordena amb el simulador: compta la càrrega a bord (més palets, més consum) i les hores de l’equip de fred, que el navegador no veu.',
    navInfeasible: 'L’ordre del navegador deixa algun lliurament per sota de la frescor mínima: no seria un repartiment vàlid.',
    navCheaper: (d: string) => `Aquí l’ordre del navegador surt ${d} més barat: amb moltes parades Rutia fa servir una cerca local i no sempre troba el millor ordre.`,
    direct: (n: number, extra: string, rise: string) => `Sense planificar caldrien ${n} camions i ${extra} més (+${rise}).`,
    order: 'Ordre',
    google: 'Obre a Google Maps',
    googleRutia: 'ordre de Rutia', googleNav: 'ordre del navegador',
    newTab: '(s’obre en una altra pestanya)',
    googleNote: 'Google Maps calcula per a un cotxe i sense normes: el camió va a 80 km/h com a màxim, s’atura a descansar i descarrega a cada parada.',
    wholePlan: 'En tot el pla',
    planNav: (changed: number, total: number, kmText: string, litres: string, extra: string) =>
      `El navegador canvia l’ordre en ${changed} de ${total} rutes: ${kmText}, però gasta ${litres} més de gasoil i costa ${extra} més.`,
    moreMethods: 'Comparació amb cinc mètodes més',
  },
});

export const METODOS: MetodoComparado[] = ['rutia', 'navegador', 'directo'];
type Fila = keyof typeof T.es.rows;
const FILAS: Fila[] = ['camiones', 'km', 'horas', 'litros', 'coste', 'frescuraMin'];

function valor(fila: Fila, o: TotalesComparados) {
  switch (fila) {
    case 'camiones': return num(o.camiones);
    case 'km': return km(o.km);
    case 'horas': return `${num(o.horas, 1)} h`;
    case 'litros': return `${num(o.litros)} L`;
    case 'coste': return euros(o.coste);
    case 'frescuraMin': return pct(o.frescuraMin);
  }
}

/** Enlace de Google Maps con la base, las paradas en orden y vuelta a la base (sin clave de API). */
export function googleMapsUrl(base: [number, number], paradas: OpcionComparada['paradas']) {
  const punto = (lon: number, lat: number) => `${lat.toFixed(5)},${lon.toFixed(5)}`;
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('origin', punto(...base));
  url.searchParams.set('destination', punto(...base));
  url.searchParams.set('waypoints', paradas.map((p) => punto(p.lon, p.lat)).join('|'));
  url.searchParams.set('travelmode', 'driving');
  return url.toString();
}

/** Lo que se dibuja en el mapa para la alternativa elegida (nada para Rutia, que ya está). */
export function comparisonOverlay(datos: ComparacionRuta | null, metodo: MetodoComparado): ComparisonOverlay | null {
  if (!datos || metodo === 'rutia') return null;
  const opcion = datos.opciones[metodo];
  return {
    kind: metodo,
    lines: opcion.lineas,
    stops: metodo === 'navegador' ? opcion.paradas.map((p, i) => ({ at: [p.lon, p.lat], label: String(i + 1) })) : [],
  };
}

export function RouteCompare({ carga, metodo, onMetodo, onOpen, onRetry }: {
  carga: Carga<ComparacionRuta> | null;
  metodo: MetodoComparado;
  onMetodo: (metodo: MetodoComparado) => void;
  onOpen: (open: boolean) => void;
  onRetry: () => void;
}) {
  const t = useTextos(T);
  return (
    <details name="route-inspector" className="map-glass map-disclosure map-compare" onToggle={(event) => onOpen(event.currentTarget.open)}>
      <summary><GitCompare size={18} aria-hidden="true" /><strong>{t.compare}{metodo !== 'rutia' && ` · ${t.short[metodo]}`}</strong><ChevronDown size={17} aria-hidden="true" /></summary>
      <div className="map-disclosure-body">
        {carga?.estado === 'listo' ? <CompareBody datos={carga.datos} metodo={metodo} onMetodo={onMetodo} />
          : carga?.estado === 'error' ? <Failure error={carga.error} onRetry={onRetry} />
            : <Loading label={t.loading} />}
      </div>
    </details>
  );
}

function CompareBody({ datos, metodo, onMetodo }: { datos: ComparacionRuta; metodo: MetodoComparado; onMetodo: (metodo: MetodoComparado) => void }) {
  const t = useTextos(T);
  const { rutia, navegador, directo } = datos.opciones;
  const veredicto = useMemo(() => {
    const frases: string[] = [];
    if (datos.mismoOrden) frases.push(t.sameOrder);
    else if (!navegador.factible) frases.push(t.navInfeasible);
    else if (navegador.coste < rutia.coste - 0.5) frases.push(t.navCheaper(euros(rutia.coste - navegador.coste)));
    else {
      const dkm = navegador.km - rutia.km;
      const kmText = dkm < -0.5 ? t.kmLess(km(-dkm)) : dkm > 0.5 ? t.kmMore(km(dkm)) : t.kmSame;
      const fresh = rutia.frescuraMin - navegador.frescuraMin > 0.0005 ? t.fresher(pct(navegador.frescuraMin), pct(rutia.frescuraMin)) : '';
      frases.push(t.navWorse(kmText, euros(navegador.coste - rutia.coste), fresh), t.why);
    }
    if (directo.camiones > 1) frases.push(t.direct(directo.camiones, euros(directo.coste - rutia.coste), pct(directo.coste / rutia.coste - 1)));
    return frases;
  }, [datos, t, rutia, navegador, directo]);

  const plan = datos.plan;
  const dkmPlan = plan.navegador.km - plan.rutia.km;
  const kmPlan = dkmPlan < -0.5 ? t.kmLess(km(-dkmPlan)) : dkmPlan > 0.5 ? t.kmMore(km(dkmPlan)) : t.kmSame;

  return (
    <div className="route-compare">
      <div className="compare-options" role="radiogroup" aria-label={t.compareWith}>
        {METODOS.map((clave) => (
          <button key={clave} type="button" role="radio" aria-checked={metodo === clave} onClick={() => onMetodo(clave)}>
            <i className={`compare-swatch compare-swatch--${clave}`} aria-hidden="true" />
            <span><strong>{t.names[clave]}</strong><small>{t.hints[clave]}</small></span>
          </button>
        ))}
      </div>

      <table className="compare-table">
        <caption className="sr-only">{t.caption}</caption>
        <thead>
          <tr><td />{METODOS.map((clave) => <th key={clave} scope="col" data-active={metodo === clave || undefined}>{t.short[clave]}</th>)}</tr>
        </thead>
        <tbody>
          {FILAS.map((fila) => (
            <tr key={fila}>
              <th scope="row">{t.rows[fila]}</th>
              {METODOS.map((clave) => <td key={clave} data-active={metodo === clave || undefined}>{valor(fila, datos.opciones[clave])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="compare-verdict" aria-live="polite">{veredicto.map((frase) => <p key={frase}>{frase}</p>)}</div>

      <dl className="compare-order">
        {(['rutia', 'navegador'] as const).map((clave) => (
          <div key={clave}><dt>{t.order} · {t.names[clave]}</dt><dd>{datos.opciones[clave].paradas.map((p) => p.municipio).join(' → ')}</dd></div>
        ))}
      </dl>

      <p className="compare-links">
        <ExternalLink size={15} aria-hidden="true" />
        <span>{t.google}: <a href={googleMapsUrl(datos.base, rutia.paradas)} target="_blank" rel="noopener noreferrer">{t.googleRutia}<span className="sr-only"> {t.newTab}</span></a>
          {!datos.mismoOrden && <> · <a href={googleMapsUrl(datos.base, navegador.paradas)} target="_blank" rel="noopener noreferrer">{t.googleNav}<span className="sr-only"> {t.newTab}</span></a></>}</span>
      </p>
      <p className="compare-note">{t.googleNote}</p>

      <section className="compare-plan" aria-label={t.wholePlan}>
        <h3>{t.wholePlan}</h3>
        <dl>
          {METODOS.map((clave) => (
            <div key={clave}>
              <dt><i className={`compare-swatch compare-swatch--${clave}`} aria-hidden="true" />{t.names[clave]}</dt>
              <dd>{euros(plan[clave].coste)}{clave !== 'rutia' && <small> +{euros(plan[clave].coste - plan.rutia.coste)}</small>}</dd>
            </div>
          ))}
        </dl>
        <p>{t.planNav(plan.rutasDistintas, plan.rutas, kmPlan, `${num(plan.navegador.litros - plan.rutia.litros)} L`, euros(plan.navegador.coste - plan.rutia.coste))}</p>
        <a className="map-text-button" href="#evaluacion">{t.moreMethods}</a>
      </section>
    </div>
  );
}
