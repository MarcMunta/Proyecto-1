import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Clock3, Languages } from 'lucide-react';
import { ESTATICO, useApi, type Resumen } from './api';
import { EvaluationPage } from './Evaluation';
import { fechaHora } from './format';
import { OrdersPage } from './Orders';
import { Panel } from './Panel';
import { Planner } from './Planner';
import { ProductsPage } from './Products';
import { QualityPage } from './Quality';
import { RoutesPage } from './Routes';
import { IDIOMAS, textos, useIdioma, useTextos, type Idioma } from './i18n';
import { Loading, Select } from './ui';

const DrivingView = lazy(() => import('./DrivingView'));
// La pantalla de escenarios lleva la silueta de la península (118 kB): se carga al abrirla.
const ScenariosPage = lazy(() => import('./Scenarios').then((m) => ({ default: m.ScenariosPage })));

// Las claves son también las direcciones (#pedidos…): no se traducen.
const tabs = ['resumen', 'planificador', 'escenarios', 'evaluacion', 'rutas', 'pedidos', 'productos', 'calidad'] as const;
type Page = (typeof tabs)[number];

const T = textos({
  es: {
    tabs: { resumen: 'Plan', planificador: 'Planificador IA', escenarios: 'Escenarios', evaluacion: 'Evaluación', rutas: 'Rutas', pedidos: 'Pedidos', productos: 'Productos', calidad: 'Calidad de datos' },
    titulo: 'Rutia · Plan de reparto',
    saltar: 'Saltar al contenido',
    secciones: 'Secciones',
    horaPlan: 'Hora del plan',
    idioma: 'Idioma',
    navegacion: 'Preparando la navegación…',
    demo: 'Demo estática', demoDatos: 'datos precalculados',
  },
  en: {
    tabs: { resumen: 'Plan', planificador: 'AI planner', escenarios: 'Scenarios', evaluacion: 'Evaluation', rutas: 'Routes', pedidos: 'Orders', productos: 'Products', calidad: 'Data quality' },
    titulo: 'Rutia · Delivery plan',
    saltar: 'Skip to content',
    secciones: 'Sections',
    horaPlan: 'Plan time',
    idioma: 'Language',
    navegacion: 'Preparing navigation…',
    demo: 'Static demo', demoDatos: 'precomputed data',
  },
  ca: {
    tabs: { resumen: 'Pla', planificador: 'Planificador IA', escenarios: 'Escenaris', evaluacion: 'Avaluació', rutas: 'Rutes', pedidos: 'Comandes', productos: 'Productes', calidad: 'Qualitat de dades' },
    titulo: 'Rutia · Pla de repartiment',
    saltar: 'Salta al contingut',
    secciones: 'Seccions',
    horaPlan: 'Hora del pla',
    idioma: 'Idioma',
    navegacion: 'Preparant la navegació…',
    demo: 'Demo estàtica', demoDatos: 'dades precalculades',
  },
});

function currentLocation() {
  const [segment = '', ...rest] = window.location.hash.slice(1).split('/');
  const parameter = rest.length ? decodeURIComponent(rest.join('/')) : undefined;
  if (segment === 'navegacion') return { screen: 'navegacion', page: 'rutas' as Page, parameter };
  const page = tabs.find((tab) => tab === segment) ?? 'resumen';
  return { screen: page as string, page, parameter };
}

/** Marca de Rutia: una ruta que sale de la base y llega a su destino. */
function Mark() {
  return (
    <svg className="brand-mark" viewBox="0 0 34 34" aria-hidden="true">
      <rect className="brand-mark-tile" width="34" height="34" rx="11" />
      <path className="brand-mark-route" d="M9 25c6 0 4.5-8 10-8s4-2.5 6.2-4.2" />
      <circle className="brand-mark-stop" cx="9" cy="25" r="2.7" />
      <path className="brand-mark-pin" d="M25 5.2a4.4 4.4 0 0 1 4.4 4.4c0 3.1-4.4 7.4-4.4 7.4s-4.4-4.3-4.4-7.4A4.4 4.4 0 0 1 25 5.2Z" />
    </svg>
  );
}

function Clock() {
  const t = useTextos(T);
  const resumen = useApi<Resumen>('/resumen');
  return (
    <p className="chassis-clock">
      <Clock3 size={18} aria-hidden="true" />
      <span>
        <small>{t.horaPlan}</small>
        <time dateTime={resumen.estado === 'listo' ? resumen.datos.referencia : undefined}>
          {resumen.estado === 'listo' ? fechaHora(resumen.datos.referencia) : '—'}
        </time>
      </span>
    </p>
  );
}

const opcionesIdioma = IDIOMAS.map(({ value, label, short }) => ({ value, label, short, lang: value }));

/** Selector de idioma de la barra: muestra el código y despliega los nombres, cada uno en su idioma. */
function LanguagePicker() {
  const { idioma, setIdioma } = useIdioma();
  const t = useTextos(T);
  return <Select className="select--chassis" label={t.idioma} value={idioma} options={opcionesIdioma}
    onChange={(value) => setIdioma(value as Idioma)} icon={<Languages size={16} aria-hidden="true" />} />;
}

export function App() {
  const t = useTextos(T);
  const { idioma } = useIdioma();
  const [location, setLocation] = useState(currentLocation);
  const main = useRef<HTMLElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const { screen, page, parameter } = location;
  const previous = useRef(screen);
  const map = page === 'rutas';

  // Al cambiar de sección, la página nueva entra con una transición de vista (fundido corto);
  // dentro de la misma sección (abrir una ficha, cambiar de ruta) el cambio es inmediato.
  const actual = useRef(location);
  actual.current = location;
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const navigate = () => {
      const next = currentLocation();
      const otraSeccion = next.screen !== actual.current.screen;
      const animar = otraSeccion && !reduce.matches && document.visibilityState === 'visible' && 'startViewTransition' in document;
      if (!animar) { setLocation(next); return; }
      // La navegación nunca espera a la animación: si el navegador no pinta a tiempo (ventana tapada,
      // otra transición en curso) se salta la transición y la página cambia igual.
      let aplicado = false;
      const aplicar = () => { if (!aplicado) { aplicado = true; flushSync(() => setLocation(next)); } };
      const transicion = document.startViewTransition(aplicar);
      transicion.ready.catch(() => undefined);
      window.setTimeout(() => { if (!aplicado) { transicion.skipTransition(); aplicar(); } }, 300);
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  // La píldora de la pestaña activa se desliza hasta la nueva pestaña.
  const nav = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const bar = nav.current;
    if (!bar) return;
    const measure = () => {
      const tab = bar.querySelector<HTMLElement>('[aria-current="page"]');
      if (!tab) return;
      bar.style.setProperty('--pill-x', `${tab.offsetLeft}px`);
      bar.style.setProperty('--pill-w', `${tab.offsetWidth}px`);
      requestAnimationFrame(() => { bar.dataset.ready = ''; });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, [page, idioma]);

  useEffect(() => { document.title = t.titulo; }, [t]);

  // En la vista de mapa la barra flota encima: los paneles del mapa empiezan debajo de ella.
  useLayoutEffect(() => {
    const bar = header.current;
    const root = shell.current;
    if (!bar || !root) return;
    const measure = () => root.style.setProperty('--chassis-space', `${Math.ceil(bar.getBoundingClientRect().height) + 10}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    if (previous.current === screen) return;
    previous.current = screen;
    window.scrollTo(0, 0);
    main.current?.focus({ preventScroll: true });
  }, [screen]);

  return (
    <>
      <button type="button" className="skip-link" onClick={() => main.current?.focus()}>{t.saltar}</button>
      <div ref={shell} className={map ? 'shell shell--map' : 'shell'}>
        <header ref={header} className="chassis">
          <a className="brand" href="#resumen" aria-label={ESTATICO ? `${t.titulo} · ${t.demo} · ${t.demoDatos}` : t.titulo}>
            <Mark />
            <span className="brand-name">Rutia</span>
            {/* Demo estática (GitHub Pages): los datos son instantáneas de la API, no hay servidor. */}
            {ESTATICO
              ? <small className="brand-owner brand-owner--demo" title={`${t.demo} · ${t.demoDatos}`}>
                  <span className="brand-demo-full">{t.demo} · {t.demoDatos}</span><span className="brand-demo-short">Demo</span>
                </small>
              : <small className="brand-owner">IA Delivery SL · Mataró</small>}
          </a>
          <nav ref={nav} className="channels" aria-label={t.secciones}>
            <span className="channel-pill" aria-hidden="true" />
            {tabs.map((key) => (
              <a key={key} href={`#${key}`} aria-current={page === key ? 'page' : undefined}>{t.tabs[key]}</a>
            ))}
          </nav>
          <div className="chassis-tools">
            <LanguagePicker />
            <Clock />
          </div>
        </header>
        {/* Al cambiar de idioma la página se monta de nuevo y vuelve a pedir sus datos ya traducidos. */}
        <main key={idioma} ref={main} tabIndex={-1} className={map ? 'page page--map' : 'page'}>
          {page === 'resumen' && <Panel />}
          {page === 'planificador' && <Planner />}
          {page === 'escenarios' && <Suspense fallback={<Loading />}><ScenariosPage /></Suspense>}
          {page === 'evaluacion' && <EvaluationPage />}
          {page === 'pedidos' && <OrdersPage open={parameter} />}
          {page === 'productos' && <ProductsPage open={parameter} />}
          {page === 'calidad' && <QualityPage />}
          {page === 'rutas' && (screen === 'navegacion'
            ? <Suspense fallback={<div className="map-experience map-experience--state"><Loading label={t.navegacion} /></div>}>
                <DrivingView key={parameter} pedido={parameter} />
              </Suspense>
            : <RoutesPage id={parameter} />)}
        </main>
      </div>
    </>
  );
}
