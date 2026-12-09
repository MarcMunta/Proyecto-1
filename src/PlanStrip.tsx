import { useId, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { RutaResumen } from './api';
import { diaCorto, fechaHora, hora, km, ms, num, pct } from './format';
import { textos, useIdioma, useTextos } from './i18n';
import { Code, estadoTexto } from './ui';

const T = textos({
  es: {
    titulo: 'Registro de salidas',
    leyenda: 'Leyenda',
    enRuta: 'En ruta',
    programada: 'Programada',
    completada: 'Completada',
    entrega: 'Entrega',
    ahora: 'Ahora',
    camion: 'Camión',
    detalle: (rutas: number, conductores: number) =>
      `${rutas} ${rutas === 1 ? 'ruta' : 'rutas'} · ${conductores} ${conductores === 1 ? 'conductor' : 'conductores'}`,
    trazo: (id: string, nombre: string, estado: string, sale: string, vuelve: string, frescura: string) =>
      `${id}, ${nombre}. ${estado}. Sale ${sale}, vuelve ${vuelve}. Frescura mínima ${frescura}.`,
    ahoraHora: (h: string) => `Ahora · ${h}`,
    lectura: (id: string, nombre: string, camion: string, conductor: string, sale: string, vuelve: string, dist: string,
      entregas: number, frescura: string, carga: string): ReactNode => <>
      <Code>{id}</Code> <strong>{nombre}</strong> · {camion}, {conductor} · sale {sale},
      vuelve {vuelve} · {dist} · {entregas} {entregas === 1 ? 'entrega' : 'entregas'} ·
      frescura mínima <strong>{frescura}</strong> · carga {carga}
    </>,
    ayuda: (rutas: string, camiones: number): ReactNode =>
      <>Pasa el puntero o el foco por un trazo para leer la ruta. {rutas} rutas en {camiones} camiones.</>,
  },
  en: {
    titulo: 'Departure log',
    leyenda: 'Key',
    enRuta: 'On the road',
    programada: 'Scheduled',
    completada: 'Completed',
    entrega: 'Delivery',
    ahora: 'Now',
    camion: 'Truck',
    detalle: (rutas: number, conductores: number) =>
      `${rutas} ${rutas === 1 ? 'route' : 'routes'} · ${conductores} ${conductores === 1 ? 'driver' : 'drivers'}`,
    trazo: (id: string, nombre: string, estado: string, sale: string, vuelve: string, frescura: string) =>
      `${id}, ${nombre}. ${estado}. Departs ${sale}, returns ${vuelve}. Minimum freshness ${frescura}.`,
    ahoraHora: (h: string) => `Now · ${h}`,
    lectura: (id: string, nombre: string, camion: string, conductor: string, sale: string, vuelve: string, dist: string,
      entregas: number, frescura: string, carga: string): ReactNode => <>
      <Code>{id}</Code> <strong>{nombre}</strong> · {camion}, {conductor} · departs {sale},
      returns {vuelve} · {dist} · {entregas} {entregas === 1 ? 'delivery' : 'deliveries'} ·
      minimum freshness <strong>{frescura}</strong> · load {carga}
    </>,
    ayuda: (rutas: string, camiones: number): ReactNode =>
      <>Hover over or focus a bar to read the route. {rutas} routes across {camiones} trucks.</>,
  },
  ca: {
    titulo: 'Registre de sortides',
    leyenda: 'Llegenda',
    enRuta: 'En ruta',
    programada: 'Programada',
    completada: 'Completada',
    entrega: 'Lliurament',
    ahora: 'Ara',
    camion: 'Camió',
    detalle: (rutas: number, conductores: number) =>
      `${rutas} ${rutas === 1 ? 'ruta' : 'rutes'} · ${conductores} ${conductores === 1 ? 'conductor' : 'conductors'}`,
    trazo: (id: string, nombre: string, estado: string, sale: string, vuelve: string, frescura: string) =>
      `${id}, ${nombre}. ${estado}. Surt ${sale}, torna ${vuelve}. Frescor mínima ${frescura}.`,
    ahoraHora: (h: string) => `Ara · ${h}`,
    lectura: (id: string, nombre: string, camion: string, conductor: string, sale: string, vuelve: string, dist: string,
      entregas: number, frescura: string, carga: string): ReactNode => <>
      <Code>{id}</Code> <strong>{nombre}</strong> · {camion}, {conductor} · surt {sale},
      torna {vuelve} · {dist} · {entregas} {entregas === 1 ? 'lliurament' : 'lliuraments'} ·
      frescor mínima <strong>{frescura}</strong> · càrrega {carga}
    </>,
    ayuda: (rutas: string, camiones: number): ReactNode =>
      <>Passa el punter o el focus per un traç per llegir la ruta. {rutas} rutes en {camiones} camions.</>,
  },
});

const DAY = 86_400_000;
const startOfDay = (time: number) => { const d = new Date(time); d.setHours(0, 0, 0, 0); return d.getTime(); };

/**
 * Registro del plan: el tiempo corre de izquierda a derecha, cada camión es un canal
 * y cada ruta un trazo a escala exacta desde la salida hasta el regreso a la base.
 */
export function PlanStrip({ rutas, referencia }: { rutas: RutaResumen[]; referencia: string }) {
  const t = useTextos(T);
  const { idioma } = useIdioma();
  const [active, setActive] = useState<string | null>(null);
  const headingId = useId();
  const readoutId = useId();
  const chart = useMemo(() => {
    const start = startOfDay(Math.min(...rutas.map((r) => ms(r.salida))));
    const end = startOfDay(Math.max(...rutas.map((r) => ms(r.llegada)))) + DAY;
    const days = Math.round((end - start) / DAY);
    const x = (iso: string) => (ms(iso) - start) / (end - start);
    const trucks = [...new Set(rutas.map((r) => r.camion))].sort();
    const channels = trucks.map((camion) => {
      const list = rutas.filter((r) => r.camion === camion).sort((a, b) => a.salida.localeCompare(b.salida));
      const conductores = new Set(list.map((r) => r.conductor)).size;
      return { camion, conductores, rutas: list };
    });
    const scale = Array.from({ length: days }, (_, index) => new Date(start + index * DAY).toISOString());
    return { x, days, channels, scale };
  }, [rutas]);
  const focus = rutas.find((r) => r.id === active);
  const now = chart.x(referencia);

  return (
    <section className="recorder" aria-labelledby={headingId}>
      <header className="recorder-head">
        <h2 id={headingId}>{t.titulo}</h2>
        <ul className="recorder-legend" aria-label={t.leyenda}>
          <li><i className="legend-trace legend-trace--road" aria-hidden="true" />{t.enRuta}</li>
          <li><i className="legend-trace" aria-hidden="true" />{t.programada}</li>
          <li><i className="legend-trace legend-trace--done" aria-hidden="true" />{t.completada}</li>
          <li><i className="legend-tick" aria-hidden="true" />{t.entrega}</li>
          <li><i className="legend-now" aria-hidden="true" />{t.ahora}</li>
        </ul>
      </header>
      <div className="recorder-scroll">
        <div className="recorder-chart" style={{ '--days': chart.days, '--now': now } as CSSProperties}>
          <div className="recorder-row recorder-row--scale" aria-hidden="true">
            <span className="channel-label">{t.camion}</span>
            <span className="channel-track recorder-scale">
              {chart.scale.map((day) => <span key={day} className="scale-day">{diaCorto(day)}</span>)}
            </span>
          </div>
          <ol className="recorder-channels">
            {chart.channels.map(({ camion, conductores, rutas: list }) => (
              <li key={camion} className="recorder-row" data-active={focus?.camion === camion || undefined}>
                <span className="channel-label"><Code>{camion}</Code><small>{t.detalle(list.length, conductores)}</small></span>
                <span className="channel-track">
                  {list.map((ruta) => {
                    const left = chart.x(ruta.salida);
                    const width = chart.x(ruta.llegada) - left;
                    const span = ms(ruta.llegada) - ms(ruta.salida);
                    return (
                      <a key={ruta.id} href={`#rutas/${ruta.id}`} className="trace" data-estado={ruta.estado}
                        aria-describedby={readoutId}
                        aria-label={t.trazo(ruta.id, ruta.nombre, estadoTexto(ruta.estado, idioma), fechaHora(ruta.salida), fechaHora(ruta.llegada), pct(ruta.frescuraMin))}
                        style={{ insetInlineStart: `${left * 100}%`, inlineSize: `${width * 100}%` }}
                        onPointerEnter={() => setActive(ruta.id)} onPointerLeave={() => setActive(null)}
                        onFocus={() => setActive(ruta.id)} onBlur={() => setActive(null)}>
                        <span className="trace-label"><b>{ruta.id}</b> {ruta.nombre}</span>
                        {ruta.entregas.map((entrega) => (
                          <i key={entrega.envio} className="trace-tick" aria-hidden="true"
                            style={{ insetInlineStart: `${((ms(entrega.llegada) - ms(ruta.salida)) / span) * 100}%` }} />
                        ))}
                      </a>
                    );
                  })}
                </span>
              </li>
            ))}
          </ol>
          <div className="recorder-now" aria-hidden="true"><span>{t.ahoraHora(hora(referencia))}</span></div>
        </div>
      </div>
      <p className="recorder-readout" id={readoutId} aria-live="polite">
        {focus
          ? t.lectura(focus.id, focus.nombre, focus.camion, focus.conductor, fechaHora(focus.salida), fechaHora(focus.llegada),
            km(focus.km), focus.entregas.length, pct(focus.frescuraMin), pct(focus.ocupacion))
          : t.ayuda(num(rutas.length), chart.channels.length)}
      </p>
    </section>
  );
}
