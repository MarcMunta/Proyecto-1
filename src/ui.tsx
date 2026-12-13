import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, RotateCcw, X } from 'lucide-react';
import type { ApiError, Carga } from './api';
import { num, pct } from './format';
import { textos, useIdioma, useTextos, type Idioma } from './i18n';

const T = textos({
  es: {
    frescura: (valor: string, bajo: boolean) => `Frescura ${valor}${bajo ? ', por debajo del umbral' : ''}`,
    cargando: 'Cargando datos del plan…',
    fallo: 'No se han podido cargar los datos',
    reintentar: 'Reintentar',
    detalles: 'Detalles',
    paginas: (noun: string) => `Páginas de ${noun}`,
    rango: (desde: string, hasta: string, total: string, noun: string) => `${desde}–${hasta} de ${total} ${noun}`,
    anterior: 'Página anterior',
    siguiente: 'Página siguiente',
    sinResultados: 'Sin resultados',
    ningunRegistro: 'Ningún registro coincide con la búsqueda y los filtros.',
    limpiar: 'Limpiar filtros',
    cerrar: 'Cerrar',
  },
  en: {
    frescura: (valor: string, bajo: boolean) => `Freshness ${valor}${bajo ? ', below the threshold' : ''}`,
    cargando: 'Loading plan data…',
    fallo: 'The data could not be loaded',
    reintentar: 'Try again',
    detalles: 'Details',
    paginas: (noun: string) => `Pages of ${noun}`,
    rango: (desde: string, hasta: string, total: string, noun: string) => `${desde}–${hasta} of ${total} ${noun}`,
    anterior: 'Previous page',
    siguiente: 'Next page',
    sinResultados: 'No results',
    ningunRegistro: 'No record matches the search and filters.',
    limpiar: 'Clear filters',
    cerrar: 'Close',
  },
  ca: {
    frescura: (valor: string, bajo: boolean) => `Frescor ${valor}${bajo ? ', per sota del llindar' : ''}`,
    cargando: 'Carregant les dades del pla…',
    fallo: 'No s’han pogut carregar les dades',
    reintentar: 'Torna-ho a provar',
    detalles: 'Detalls',
    paginas: (noun: string) => `Pàgines de ${noun}`,
    rango: (desde: string, hasta: string, total: string, noun: string) => `${desde}–${hasta} de ${total} ${noun}`,
    anterior: 'Pàgina anterior',
    siguiente: 'Pàgina següent',
    sinResultados: 'Sense resultats',
    ningunRegistro: 'Cap registre no coincideix amb la cerca i els filtres.',
    limpiar: 'Neteja els filtres',
    cerrar: 'Tanca',
  },
});

// Los estados llegan de la API en español: son claves (deciden el color) y se traducen solo al pintarlos.
const ESTADOS: Record<string, { en: string; ca: string }> = {
  'En ruta': { en: 'On the road', ca: 'En ruta' },
  'En reparto': { en: 'Out for delivery', ca: 'En repartiment' },
  Programada: { en: 'Scheduled', ca: 'Programada' },
  Programado: { en: 'Scheduled', ca: 'Programat' },
  Completada: { en: 'Completed', ca: 'Completada' },
  Entregado: { en: 'Delivered', ca: 'Lliurat' },
  Expedido: { en: 'Shipped', ca: 'Expedit' },
  'En fabricación': { en: 'In production', ca: 'En fabricació' },
};

/** Texto de un estado de la API en el idioma activo (los que no están en la lista se muestran tal cual). */
export const estadoTexto = (estado: string, idioma: Idioma) => (idioma === 'es' ? estado : ESTADOS[estado]?.[idioma] ?? estado);

/** Umbral de la regla del tercio: al cliente le debe quedar al menos 2/3 de la vida útil. */
export const UMBRAL = 2 / 3;

// Los mismos colores que el mapa: violeta de la ruta en marcha, azul del mar para lo programado,
// verde de parque para lo hecho y ámbar para lo que aún se fabrica.
type Tone = 'violet' | 'blue' | 'green' | 'amber' | 'neutral' | 'red';
const tones: Record<string, Tone> = {
  'En ruta': 'violet', 'En reparto': 'violet', Programada: 'blue', Programado: 'blue',
  Completada: 'green', Entregado: 'green', Expedido: 'green', 'En fabricación': 'amber',
};

export function Status({ label, tone }: { label: string; tone?: Tone }) {
  const { idioma } = useIdioma();
  return <span className={`status status--${tone ?? tones[label] ?? 'neutral'}`}><i aria-hidden="true" />{estadoTexto(label, idioma)}</span>;
}

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="page-title">
      <div>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action && <div className="page-title-action">{action}</div>}
    </header>
  );
}

export function StripHead({ title, id, children }: { title: string; id?: string; children?: ReactNode }) {
  return (
    <header className="strip-head">
      <h2 id={id}>{title}</h2>
      {children && <div className="strip-head-aside">{children}</div>}
    </header>
  );
}

export function Fact({ label, value }: { label: string; value: ReactNode }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

/** Lo técnico, plegado: la pantalla se entiende sin abrirlo y sigue a un clic. */
export function Detalle({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="disclosure">
      <summary><ChevronRight className="disclosure-icon" size={18} aria-hidden="true" />{label}</summary>
      {children}
    </details>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return <span className="code">{children}</span>;
}

/** Frescura en destino frente al umbral de 2/3, como la línea de alarma de un registrador. */
export function Frescura({ value, compact = false }: { value: number; compact?: boolean }) {
  const t = useTextos(T);
  const below = value < UMBRAL - 1e-6;
  return (
    <span className={`freshness${below ? ' freshness--alarm' : ''}${compact ? ' freshness--compact' : ''}`}
      role="img" aria-label={t.frescura(pct(value), below)}>
      <span className="freshness-track" aria-hidden="true">
        <span className="freshness-fill" style={{ inlineSize: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
        <span className="freshness-threshold" style={{ insetInlineStart: `${UMBRAL * 100}%` }} />
      </span>
      <span className="freshness-value">{pct(value)}</span>
    </span>
  );
}

export function Loading({ label, tall = false }: { label?: string; tall?: boolean }) {
  const t = useTextos(T);
  return <div className={`loading${tall ? ' loading--tall' : ''}`} role="status"><span className="loading-pen" aria-hidden="true" />{label ?? t.cargando}</div>;
}

export function Failure({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const t = useTextos(T);
  return (
    <div className="failure" role="alert">
      <strong>{t.fallo}</strong>
      <p>{error.message}</p>
      {onRetry && <button type="button" className="button button--quiet" onClick={onRetry}><RotateCcw size={16} aria-hidden="true" /> {t.reintentar}</button>}
    </div>
  );
}

/** Pinta el estado de una carga de la API y, cuando hay datos, el contenido. */
export function Cargado<T>({ carga, onRetry, label, tall, children }: {
  carga: Carga<T>; onRetry?: () => void; label?: string; tall?: boolean; children: (datos: T) => ReactNode;
}) {
  if (carga.estado === 'cargando') return <Loading label={label} tall={tall} />;
  if (carga.estado === 'error') return <Failure error={carga.error} onRetry={onRetry} />;
  return <>{children(carga.datos)}</>;
}

export interface Column {
  label: string;
  numeric?: boolean;
}

export function DataTable({ label, columns, rows, action }: {
  label: string;
  columns: Column[];
  rows: { id: string | number; cells: ReactNode[]; open?: () => void; openLabel?: string }[];
  action?: boolean;
}) {
  const t = useTextos(T);
  return (
    <div className="table-region" role="region" aria-label={label} tabIndex={0}>
      <table>
        <thead><tr>
          {columns.map(({ label: name, numeric }) => <th key={name} scope="col" className={numeric ? 'numeric' : undefined}>{name}</th>)}
          {action && <th scope="col" className="actions-column"><span className="sr-only">{t.detalles}</span></th>}
        </tr></thead>
        <tbody>
          {rows.map(({ id, cells, open, openLabel }) => (
            <tr key={id}>
              <th scope="row">{cells[0]}</th>
              {cells.slice(1).map((cell, index) => (
                <td key={columns[index + 1]?.label ?? index} data-label={columns[index + 1]?.label}
                  className={columns[index + 1]?.numeric ? 'numeric' : undefined}>{cell}</td>
              ))}
              {action && <td className="row-action-cell">
                {open && <button type="button" className="row-action" aria-label={openLabel} onClick={open}><ChevronRight size={18} aria-hidden="true" /></button>}
              </td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pager({ pagina, tamano, total, noun, onPage }: {
  pagina: number; tamano: number; total: number; noun: string; onPage: (pagina: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / tamano));
  const from = total ? (pagina - 1) * tamano + 1 : 0;
  const to = Math.min(total, pagina * tamano);
  const t = useTextos(T);
  return (
    <nav className="pager" aria-label={t.paginas(noun)}>
      <span aria-live="polite">{t.rango(num(from), num(to), num(total), noun)}</span>
      <div>
        <button type="button" className="pager-button" onClick={() => onPage(pagina - 1)} disabled={pagina <= 1} aria-label={t.anterior}><ChevronLeft size={18} aria-hidden="true" /></button>
        <span className="pager-count">{pagina} / {pages}</span>
        <button type="button" className="pager-button" onClick={() => onPage(pagina + 1)} disabled={pagina >= pages} aria-label={t.siguiente}><ChevronRight size={18} aria-hidden="true" /></button>
      </div>
    </nav>
  );
}

export function EmptyResults({ reset }: { reset: () => void }) {
  const t = useTextos(T);
  return (
    <div className="empty-results">
      <h2>{t.sinResultados}</h2>
      <p>{t.ningunRegistro}</p>
      <button type="button" className="button button--quiet" onClick={reset}>{t.limpiar}</button>
    </div>
  );
}

/** Diálogo nativo para fichas de detalle. */
export function DetailDialog({ open, title, subtitle, onClose, children }: {
  open: boolean; title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // Al cerrar se conserva el último contenido para que el diálogo salga animado, no vacío.
  const ultimo = useRef({ title, subtitle, children });
  if (open) ultimo.current = { title, subtitle, children };
  const visible = ultimo.current;
  const t = useTextos(T);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog className="detail-dialog" ref={ref} aria-labelledby={titleId} onClose={onClose}>
      {(open || visible.children !== undefined) && <>
        <header className="dialog-heading">
          <div><h2 id={titleId}>{visible.title}</h2>{visible.subtitle && <p>{visible.subtitle}</p>}</div>
          <form method="dialog"><button autoFocus className="row-action" aria-label={t.cerrar} type="submit"><X size={20} aria-hidden="true" /></button></form>
        </header>
        <div className="dialog-body">{visible.children}</div>
      </>}
    </dialog>
  );
}

/** `short` sustituye a la etiqueta en el botón; `lang` marca opciones escritas en otro idioma. */
export interface Opcion { value: string; label: string; short?: string; lang?: string }

const sinAcentos = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ALTO_OPCION = 40;

/**
 * Desplegable propio con el patrón de combobox de solo selección (WAI-ARIA APG): el foco se queda
 * en el botón y la opción activa se anuncia con aria-activedescendant. La lista va en la capa
 * superior (popover), así que ninguna tarjeta con overflow la recorta, y se abre hacia arriba si
 * abajo no cabe. Teclado: flechas, Inicio/Fin, Re Pág/Av Pág, Intro/Espacio, Esc y búsqueda al teclear.
 */
export function Select({ label, value, options, onChange, icon, prefix, showLabel = false, className }: {
  label: string;
  value: string;
  options: Opcion[];
  onChange: (value: string) => void;
  icon?: ReactNode;
  /** Texto fijo delante del valor, como «Orden:». */
  prefix?: string;
  showLabel?: boolean;
  className?: string;
}) {
  const id = useId();
  const listId = `${id}-lista`;
  const labelId = `${id}-etiqueta`;
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const tecleo = useRef({ texto: '', hasta: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const selected = Math.max(0, options.findIndex((option) => option.value === value));
  const current = options[selected];
  const optionId = (index: number) => `${id}-opcion-${index}`;

  const place = useCallback(() => {
    const button = trigger.current;
    const panel = list.current;
    if (!button || !panel) return;
    const rect = button.getBoundingClientRect();
    const gap = 6;
    const margin = 12;
    const below = window.innerHeight - rect.bottom - margin - gap;
    const above = rect.top - margin - gap;
    const wanted = Math.min(options.length * (ALTO_OPCION + 2) + 12, 420);
    const up = below < wanted && above > below;
    panel.dataset.side = up ? 'top' : 'bottom';
    panel.style.minInlineSize = `${rect.width}px`;
    panel.style.maxBlockSize = `${Math.max(140, Math.min(420, up ? above : below))}px`;
    panel.style.insetInlineStart = `${Math.max(margin, Math.min(rect.left, window.innerWidth - Math.max(panel.offsetWidth, rect.width) - margin))}px`;
    panel.style.insetBlockStart = up ? 'auto' : `${rect.bottom + gap}px`;
    panel.style.insetBlockEnd = up ? `${window.innerHeight - rect.top + gap}px` : 'auto';
  }, [options.length]);

  useEffect(() => {
    const panel = list.current;
    if (!panel) return;
    const before = (event: Event) => {
      if ((event as ToggleEvent).newState !== 'open') return;
      setActive(selected);
      place();
    };
    const toggle = (event: Event) => {
      const abierto = (event as ToggleEvent).newState === 'open';
      setOpen(abierto);
      if (abierto) place();
    };
    panel.addEventListener('beforetoggle', before);
    panel.addEventListener('toggle', toggle);
    return () => {
      panel.removeEventListener('beforetoggle', before);
      panel.removeEventListener('toggle', toggle);
    };
  }, [place, selected]);

  useEffect(() => {
    if (!open) return;
    const follow = () => place();
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, { capture: true, passive: true });
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, { capture: true });
    };
  }, [open, place]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-opcion-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open, id]);

  const choose = (index: number) => {
    const option = options[index];
    if (option && option.value !== value) onChange(option.value);
    if (list.current?.matches(':popover-open')) list.current.hidePopover();
    trigger.current?.focus();
  };

  const buscar = (key: string) => {
    const ahora = Date.now();
    const texto = (ahora < tecleo.current.hasta ? tecleo.current.texto : '') + sinAcentos(key);
    tecleo.current = { texto, hasta: ahora + 600 };
    const desde = open ? active : selected;
    const orden = [...options.keys()].map((i) => (desde + (texto.length === 1 ? 1 : 0) + i) % options.length);
    return orden.find((i) => sinAcentos(options[i].label).startsWith(texto));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    if (!options.length) return;
    const abrir = (index: number) => {
      event.preventDefault();
      list.current?.showPopover();
      setActive(index);
    };
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) abrir(selected);
      else if (event.key === 'Home') abrir(0);
      else if (event.key === 'End') abrir(last);
      else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const encontrada = buscar(event.key);
        if (encontrada !== undefined) abrir(encontrada);
      }
      return;
    }
    const mover = (index: number) => { event.preventDefault(); setActive(Math.max(0, Math.min(last, index))); };
    switch (event.key) {
      case 'ArrowDown': mover(active + 1); break;
      case 'ArrowUp': if (event.altKey) { event.preventDefault(); choose(active); } else mover(active - 1); break;
      case 'Home': mover(0); break;
      case 'End': mover(last); break;
      case 'PageDown': mover(active + 8); break;
      case 'PageUp': mover(active - 8); break;
      case 'Enter': case ' ':
        if (event.key === ' ' && Date.now() < tecleo.current.hasta) { const i = buscar(' '); if (i !== undefined) mover(i); break; }
        event.preventDefault(); choose(active); break;
      case 'Tab': choose(active); break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const encontrada = buscar(event.key);
          if (encontrada !== undefined) mover(encontrada);
        }
    }
  };

  return (
    <div className={['select', className].filter(Boolean).join(' ')}>
      <span id={labelId} className={showLabel ? 'select-label' : 'sr-only'}>{label}</span>
      <button ref={trigger} type="button" className="select-trigger" role="combobox" popoverTarget={listId}
        aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-labelledby={labelId}
        aria-activedescendant={open ? optionId(active) : undefined}
        onKeyDown={onKeyDown} onKeyUp={(event) => { if (event.key === ' ') event.preventDefault(); }}>
        {icon}
        <span className="select-value">{prefix && <span className="select-prefix">{prefix} </span>}{current?.short ?? current?.label ?? '—'}</span>
        <ChevronDown className="select-chevron" size={16} aria-hidden="true" />
      </button>
      <ul ref={list} id={listId} popover="auto" role="listbox" className="select-list" aria-labelledby={labelId} tabIndex={-1}>
        {options.map((option, index) => (
          <li key={option.value} id={optionId(index)} role="option" className="select-option" lang={option.lang}
            aria-selected={index === selected} data-active={open && index === active ? '' : undefined}
            onPointerMove={() => { if (index !== active) setActive(index); }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => choose(index)}>
            <span>{option.label}</span>
            {index === selected && <Check size={17} aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
