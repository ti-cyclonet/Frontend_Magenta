/**
 * Fechas de la agenda en hora de Colombia (UTC-5 todo el año). Un día se
 * representa como 'AAAA-MM-DD'; la semana empieza el lunes.
 */
const OFFSET_H = 5;
const TZ = 'America/Bogota';

export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

function parts(key: DayKey) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}

/** Día de Colombia en que cae un instante. */
export function dayOf(iso: string | Date): DayKey {
  const t = new Date(new Date(iso).getTime() - OFFSET_H * 3600_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

export const today = (): DayKey => dayOf(new Date());

/** Minutos desde la medianoche de Colombia. */
export function minutesOf(iso: string): number {
  const t = new Date(new Date(iso).getTime() - OFFSET_H * 3600_000);
  return t.getUTCHours() * 60 + t.getUTCMinutes();
}

/** Medianoche de Colombia de ese día, en ISO (para consultar el backend). */
export function startIso(key: DayKey): string {
  const { y, m, d } = parts(key);
  return new Date(Date.UTC(y, m - 1, d, OFFSET_H)).toISOString();
}

export function addDays(key: DayKey, n: number): DayKey {
  const { y, m, d } = parts(key);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** 0 = lunes … 6 = domingo. */
export function weekday(key: DayKey): number {
  const { y, m, d } = parts(key);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export const startOfWeek = (key: DayKey): DayKey => addDays(key, -weekday(key));

export function startOfMonth(key: DayKey): DayKey {
  const { y, m } = parts(key);
  return `${y}-${pad(m)}-01`;
}

export function addMonths(key: DayKey, n: number): DayKey {
  const { y, m } = parts(key);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-01`;
}

export const sameMonth = (a: DayKey, b: DayKey) => a.slice(0, 7) === b.slice(0, 7);
export const dayNumber = (key: DayKey) => parts(key).d;

/** Una fecha al mediodía de Colombia, para formatearla sin que cambie de día. */
const noon = (key: DayKey) => {
  const { y, m, d } = parts(key);
  return new Date(Date.UTC(y, m - 1, d, 17));
};

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('es-CO', { timeZone: TZ, ...o });
const longDay = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = fmt({ weekday: 'short', day: 'numeric' });
const dayMonth = fmt({ day: 'numeric', month: 'short' });
const monthYear = fmt({ month: 'long', year: 'numeric' });
const hourFmt = fmt({ hour: 'numeric' });

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const labelDay = (key: DayKey) => cap(longDay.format(noon(key)));
export const labelShortDay = (key: DayKey) => shortDay.format(noon(key)).replace('.', '');
export const labelMonth = (key: DayKey) => cap(monthYear.format(noon(key)));
export function labelWeek(start: DayKey): string {
  const end = addDays(start, 6);
  const y = parts(end).y;
  return `${dayMonth.format(noon(start)).replace('.', '')} – ${dayMonth.format(noon(end)).replace('.', '')} de ${y}`;
}
/** "7 a. m." */
export const labelHour = (h: number) => hourFmt.format(new Date(Date.UTC(2026, 0, 1, h + OFFSET_H)));

/** Valor de <input type="datetime-local"> para ese día y hora. */
export const dateTimeInput = (key: DayKey, h: number, min = 0) => `${key}T${pad(h)}:${pad(min)}`;

export interface Placed<T> {
  item: T;
  start: number;
  end: number;
  col: number;
  cols: number;
}

/**
 * Ubica eventos del mismo día en columnas para que no se tapen: los que se
 * cruzan comparten el ancho.
 */
export function layout<T>(items: { item: T; start: number; end: number }[]): Placed<T>[] {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Placed<T>[] = [];
  let group: Placed<T>[] = [];
  let groupEnd = -1;
  const flush = () => {
    const cols = Math.max(1, ...group.map((g) => g.col + 1));
    group.forEach((g) => (g.cols = cols));
    out.push(...group);
    group = [];
  };
  for (const it of sorted) {
    if (group.length && it.start >= groupEnd) flush();
    const used = new Set(group.filter((g) => g.end > it.start).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ ...it, col, cols: 1 });
    groupEnd = Math.max(groupEnd, it.end);
  }
  if (group.length) flush();
  return out;
}

