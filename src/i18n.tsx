import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { setLocale } from './format';

/**
 * Idiomas de la interfaz. El español es el idioma de origen y el de partida; la elección se guarda
 * en el navegador. Cada pantalla define sus textos junto a su código con `textos({ es, en, ca })` y
 * los lee con `useTextos`: TypeScript obliga a que inglés y catalán tengan las mismas claves.
 */
export type Idioma = 'es' | 'en' | 'ca';

export const IDIOMAS: { value: Idioma; label: string; short: string; locale: string }[] = [
  { value: 'es', label: 'Español', short: 'ES', locale: 'es-ES' },
  { value: 'en', label: 'English', short: 'EN', locale: 'en-GB' },
  { value: 'ca', label: 'Català', short: 'CA', locale: 'ca-ES' },
];

const CLAVE = 'rutia.idioma';
const esIdioma = (valor: unknown): valor is Idioma => valor === 'es' || valor === 'en' || valor === 'ca';

function guardado(): Idioma {
  try {
    const valor = window.localStorage.getItem(CLAVE);
    return esIdioma(valor) ? valor : 'es';
  } catch {
    return 'es';
  }
}

// Idioma vigente fuera de React: lo leen las llamadas a la API (cabecera Accept-Language) y los formatos.
let vigente: Idioma = guardado();
setLocale(IDIOMAS.find((item) => item.value === vigente)!.locale);

export const idiomaActual = () => vigente;

function aplicar(idioma: Idioma) {
  if (vigente === idioma) return;
  vigente = idioma;
  setLocale(IDIOMAS.find((item) => item.value === idioma)!.locale);
}

interface Contexto { idioma: Idioma; setIdioma: (idioma: Idioma) => void }
const IdiomaContext = createContext<Contexto>({ idioma: vigente, setIdioma: () => undefined });

export function IdiomaProvider({ children }: { children: ReactNode }) {
  const [idioma, setIdioma] = useState<Idioma>(vigente);
  aplicar(idioma); // antes de pintar a los hijos, para que los formatos ya usen el idioma nuevo
  useEffect(() => {
    document.documentElement.lang = idioma;
    try { window.localStorage.setItem(CLAVE, idioma); } catch { /* modo privado: no se recuerda */ }
  }, [idioma]);
  const valor = useMemo(() => ({ idioma, setIdioma }), [idioma]);
  return <IdiomaContext.Provider value={valor}>{children}</IdiomaContext.Provider>;
}

export const useIdioma = () => useContext(IdiomaContext);

export type Textos<T> = { es: T; en: NoInfer<T>; ca: NoInfer<T> };

/** Declara los textos de una pantalla: el español fija la forma y los otros idiomas deben seguirla. */
export const textos = <T,>(dic: Textos<T>) => dic;

/** Textos del idioma activo. */
export function useTextos<T>(dic: Textos<T>): T {
  return dic[useIdioma().idioma];
}
