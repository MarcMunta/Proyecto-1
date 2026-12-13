// Formatos según el idioma de la interfaz (es-ES por defecto; i18n.tsx llama a setLocale al cambiarlo).
// Las fechas de la API llegan sin zona horaria y se leen como hora local de Mataró.

let locale = 'es-ES';
const numberFormats = new Map<number, Intl.NumberFormat>();
let timeFormat: Intl.DateTimeFormat;
let dayFormat: Intl.DateTimeFormat;
let shortDayFormat: Intl.DateTimeFormat;
let dateFormat: Intl.DateTimeFormat;
let euroFormat: Intl.NumberFormat;
let euroCentsFormat: Intl.NumberFormat;

export function setLocale(next: string) {
  locale = next;
  numberFormats.clear();
  timeFormat = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' });
  shortDayFormat = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric' });
  dateFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' });
  // Agrupar siempre los miles, como el resto de cifras: en es-ES el formato por defecto deja «7053 €» junto a «2.142 km».
  euroFormat = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: true });
  euroCentsFormat = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', useGrouping: true });
}
setLocale(locale);

export const currentLocale = () => locale;
const english = () => locale.startsWith('en');

const clean = (text: string) => text.replace(/\./g, '').replace(',', '');

export const parse = (iso: string) => new Date(iso);
export const ms = (iso: string) => parse(iso).getTime();

export function num(value: number, digits = 0) {
  let format = numberFormats.get(digits);
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits, useGrouping: true });
    numberFormats.set(digits, format);
  }
  return format.format(value);
}

/** 0,811 → «81 %» (en inglés, «81%»). */
export const pct = (ratio: number, digits = 0) => `${num(ratio * 100, digits)}${english() ? '' : '\u00a0'}%`;
export const euros = (value: number, cents = false) => (cents ? euroCentsFormat : euroFormat).format(value);
export const km = (value: number) => `${num(value)} km`;
/** Count with its noun in singular or plural: `contar(1, 'noche', 'noches')` → "1 noche". */
export const contar = (value: number, one: string, many: string) => `${num(value)} ${value === 1 ? one : many}`;
/** 41,5402 / 2,4445 → «41,5402° N · 2,4445° E». */
export const coordenada = (lat: number, lon: number) =>
  `${num(Math.abs(lat), 4)}° ${lat < 0 ? 'S' : 'N'} · ${num(Math.abs(lon), 4)}° ${lon < 0 ? (english() ? 'W' : 'O') : 'E'}`;
export const hora = (iso: string) => timeFormat.format(parse(iso));
/** «vie 11 dic». */
export const dia = (iso: string) => clean(dayFormat.format(parse(iso)));
/** «vie 11». */
export const diaCorto = (iso: string) => clean(shortDayFormat.format(parse(iso)));
/** «vie 11 dic · 06:00». */
export const fechaHora = (iso: string) => `${dia(iso)} · ${hora(iso)}`;
/** «11 dic 2026». */
export const fecha = (iso: string) => dateFormat.format(parse(iso)).replace(/\./g, '');

/** 53,4 h → «2 d 5 h»; 6,2 h → «6 h 12 min». */
export function duracion(horas: number) {
  const minutes = Math.round(horas * 60);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days) return hours ? `${days} d ${hours} h` : `${days} d`;
  if (hours) return rest ? `${hours} h ${rest} min` : `${hours} h`;
  return `${rest} min`;
}

const superscript: Record<string, string> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

/** p-valor legible: 0,0132 → «0,013»; 1,35e-28 → «1,4 × 10⁻²⁸». */
export function pValor(p: number) {
  if (p >= 0.001) return num(p, 3);
  if (p <= 0) return '< 10⁻³⁰⁰';
  const [mantissa, exponent] = p.toExponential(1).split('e');
  const power = String(Number(exponent)).replace(/[-\d]/g, (char) => superscript[char]);
  return `${english() ? mantissa : mantissa.replace('.', ',')} × 10${power}`;
}

export const searchKey =(text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
