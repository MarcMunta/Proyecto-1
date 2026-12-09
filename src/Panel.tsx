import { ArrowRight } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useApi, type Resumen, type RutaResumen } from './api';
import { dia, euros, fechaHora, hora, km, num, pct } from './format';
import { textos, useTextos } from './i18n';
import { PlanStrip } from './PlanStrip';
import { Cargado, Code, Frescura, PageTitle, Status, StripHead } from './ui';

const T = textos({
  es: {
    titulo: 'Plan de reparto',
    abrirRutas: 'Abrir rutas',
    resumen: (primera: string, ultima: string, rutas: string, pedidos: string, provincias: string, dist: string, frescura: string) =>
      `${primera} – ${ultima} · ${rutas} rutas · ${pedidos} pedidos en ${provincias} provincias · ${dist} · frescura mínima ${frescura}`,
    cargandoRutas: 'Cargando el registro de rutas…',
    hoy: (d: string) => `Hoy, ${d}`,
    entregas: (n: number) => `${n} ${n === 1 ? 'entrega' : 'entregas'}`,
    sinEntregas: 'No hay entregas previstas hoy.',
    proximas: 'Próximas salidas',
    umbral: 'Más cerca del umbral',
    minimo: (p: string) => `mínimo ${p}`,
    vidaUtil: 'Vida útil que le queda al producto más perecedero al llegar. La línea roja marca la regla del tercio.',
    ahorro: 'Qué ahorra el modelo',
    planificador: 'Planificador',
    menosCoste: 'menos coste que enviar un camión por pedido.',
    coste: 'Coste',
    distancia: 'Distancia',
    rutas: 'Rutas',
    coordenadas: (revisadas: string, corregidas: number, conPedido: number): ReactNode =>
      <>Coordenadas revisadas: {revisadas} destinos, {corregidas} recolocados ({conPedido} con pedidos). <a className="text-link" href="#calidad">Calidad de datos</a></>,
    unViaje: 'Un viaje por pedido',
    planRutia: 'Plan Rutia',
  },
  en: {
    titulo: 'Delivery plan',
    abrirRutas: 'Open routes',
    resumen: (primera: string, ultima: string, rutas: string, pedidos: string, provincias: string, dist: string, frescura: string) =>
      `${primera} – ${ultima} · ${rutas} routes · ${pedidos} orders across ${provincias} provinces · ${dist} · minimum freshness ${frescura}`,
    cargandoRutas: 'Loading the route log…',
    hoy: (d: string) => `Today, ${d}`,
    entregas: (n: number) => `${n} ${n === 1 ? 'delivery' : 'deliveries'}`,
    sinEntregas: 'No deliveries are scheduled today.',
    proximas: 'Upcoming departures',
    umbral: 'Closest to the threshold',
    minimo: (p: string) => `minimum ${p}`,
    vidaUtil: 'Shelf life left on the most perishable product on arrival. The red line marks the one-third rule.',
    ahorro: 'What the model saves',
    planificador: 'Planner',
    menosCoste: 'lower cost than sending one truck per order.',
    coste: 'Cost',
    distancia: 'Distance',
    rutas: 'Routes',
    coordenadas: (revisadas: string, corregidas: number, conPedido: number): ReactNode =>
      <>Coordinates checked: {revisadas} destinations, {corregidas} relocated ({conPedido} with orders). <a className="text-link" href="#calidad">Data quality</a></>,
    unViaje: 'One trip per order',
    planRutia: 'Rutia plan',
  },
  ca: {
    titulo: 'Pla de repartiment',
    abrirRutas: 'Obre les rutes',
    resumen: (primera: string, ultima: string, rutas: string, pedidos: string, provincias: string, dist: string, frescura: string) =>
      `${primera} – ${ultima} · ${rutas} rutes · ${pedidos} comandes en ${provincias} províncies · ${dist} · frescor mínima ${frescura}`,
    cargandoRutas: 'Carregant el registre de rutes…',
    hoy: (d: string) => `Avui, ${d}`,
    entregas: (n: number) => `${n} ${n === 1 ? 'lliurament' : 'lliuraments'}`,
    sinEntregas: 'Avui no hi ha lliuraments previstos.',
    proximas: 'Properes sortides',
    umbral: 'Més a prop del llindar',
    minimo: (p: string) => `mínim ${p}`,
    vidaUtil: 'Vida útil que li queda al producte més perible en arribar. La línia vermella marca la regla del terç.',
    ahorro: 'Què estalvia el model',
    planificador: 'Planificador',
    menosCoste: 'menys cost que enviar un camió per comanda.',
    coste: 'Cost',
    distancia: 'Distància',
    rutas: 'Rutes',
    coordenadas: (revisadas: string, corregidas: number, conPedido: number): ReactNode =>
      <>Coordenades revisades: {revisadas} destinacions, {corregidas} reubicades ({conPedido} amb comandes). <a className="text-link" href="#calidad">Qualitat de les dades</a></>,
    unViaje: 'Un viatge per comanda',
    planRutia: 'Pla Rutia',
  },
});

export function Panel() {
  const t = useTextos(T);
  const [intento, setIntento] = useState(0);
  const resumen = useApi<Resumen>('/resumen', intento);
  const rutas = useApi<RutaResumen[]>('/rutas', intento);
  const retry = () => setIntento((value) => value + 1);

  return (
    <Cargado carga={resumen} onRetry={retry} tall>
      {(datos) => {
        const { plan, comparacion } = datos;
        return <>
          <PageTitle title={t.titulo}
            action={<a className="button button--ink" href="#rutas">{t.abrirRutas} <ArrowRight size={17} aria-hidden="true" /></a>}>
            {t.resumen(dia(plan.primeraSalida), dia(plan.ultimaLlegada), num(plan.rutas), num(datos.datos.pedidos),
              num(datos.datos.provincias), km(plan.km), pct(plan.frescuraMin))}
          </PageTitle>
          <Cargado carga={rutas} onRetry={retry} label={t.cargandoRutas}>
            {(lista) => <PlanStrip rutas={lista} referencia={datos.referencia} />}
          </Cargado>
          <div className="ledger">
            <section className="ledger-column" aria-labelledby="hoy">
              <StripHead id="hoy" title={t.hoy(dia(datos.referencia))}>
                <span>{t.entregas(datos.entregasHoy.length)}</span>
              </StripHead>
              {datos.entregasHoy.length ? (
                <ol className="log">
                  {datos.entregasHoy.map((entrega) => (
                    <li key={entrega.envio}>
                      <time className="log-time">{hora(entrega.llegada)}</time>
                      <a className="log-main" href={`#pedidos/${entrega.pedido}`}>
                        <strong>{entrega.municipio}</strong>
                        <small><Code>{entrega.pedido}</Code> · {entrega.provincia} · {entrega.ruta}</small>
                      </a>
                      <Status label={entrega.estado} />
                    </li>
                  ))}
                </ol>
              ) : <p className="ledger-empty">{t.sinEntregas}</p>}
              <h3 className="ledger-subhead">{t.proximas}</h3>
              <ol className="log">
                {datos.proximasSalidas.map((ruta) => (
                  <li key={ruta.id}>
                    <time className="log-time">{hora(ruta.salida)}</time>
                    <a className="log-main" href={`#rutas/${ruta.id}`}>
                      <strong>{ruta.nombre}</strong>
                      <small><Code>{ruta.id}</Code> · {ruta.camion} · {dia(ruta.salida)}</small>
                    </a>
                    <span className="log-figure">{km(ruta.km)}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="ledger-column" aria-labelledby="umbral">
              <StripHead id="umbral" title={t.umbral}>
                <span>{t.minimo(pct(2 / 3))}</span>
              </StripHead>
              <p className="ledger-note">{t.vidaUtil}</p>
              <ol className="log">
                {datos.menorFrescura.map((entrega) => (
                  <li key={entrega.envio} className="log--freshness">
                    <a className="log-main" href={`#pedidos/${entrega.pedido}`}>
                      <strong>{entrega.municipio}</strong>
                      <small><Code>{entrega.pedido}</Code> · {fechaHora(entrega.llegada)}</small>
                    </a>
                    <Frescura value={entrega.frescura} />
                  </li>
                ))}
              </ol>
            </section>

            <section className="ledger-column" aria-labelledby="ahorro">
              <StripHead id="ahorro" title={t.ahorro}>
                <a className="text-link" href="#planificador">{t.planificador} <ArrowRight size={15} aria-hidden="true" /></a>
              </StripHead>
              <p className="saving"><strong>{num(comparacion.ahorroPct, 1)} %</strong> {t.menosCoste}</p>
              <dl className="compare">
                <CompareRow label={t.coste} before={comparacion.sinOptimizar.coste} after={plan.coste} format={(v) => euros(v)} />
                <CompareRow label={t.distancia} before={comparacion.sinOptimizar.km} after={plan.km} format={km} />
                <CompareRow label="CO₂" before={comparacion.sinOptimizar.co2Kg / 1000} after={plan.co2Kg / 1000} format={(v) => `${num(v, 1)} t`} />
                <CompareRow label={t.rutas} before={comparacion.sinOptimizar.rutas} after={plan.rutas} format={(v) => num(v)} />
              </dl>
              <p className="ledger-note">
                {t.coordenadas(num(datos.coordenadas.revisadas), datos.coordenadas.corregidas, datos.coordenadas.corregidasConPedido)}
              </p>
            </section>
          </div>
        </>;
      }}
    </Cargado>
  );
}

function CompareRow({ label, before, after, format }: { label: string; before: number; after: number; format: (value: number) => string }) {
  const t = useTextos(T);
  return (
    <div className="compare-row">
      <dt>{label}</dt>
      <dd>
        <span className="compare-line"><span>{t.unViaje}</span><span className="figure">{format(before)}</span></span>
        <span className="compare-bar compare-bar--before" aria-hidden="true" />
        <span className="compare-line"><span>{t.planRutia}</span><span className="figure">{format(after)}</span></span>
        <span className="compare-bar compare-bar--after" aria-hidden="true" style={{ inlineSize: `${(after / before) * 100}%` }} />
      </dd>
    </div>
  );
}
