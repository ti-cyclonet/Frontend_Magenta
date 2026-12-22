import { Pipe, PipeTransform } from '@angular/core';

/** Todo en hora de Colombia, como el backend (cortes y periodos). */
const TZ = 'America/Bogota';

const money = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('es-CO', { timeZone: TZ, day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat('es-CO', {
  timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
});
const timeFmt = new Intl.DateTimeFormat('es-CO', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });

export const formatMoney = (v: number | null | undefined) => (v == null ? '—' : money.format(v));

@Pipe({ name: 'cop', standalone: true })
export class CopPipe implements PipeTransform {
  transform(v: number | null | undefined): string {
    return formatMoney(v);
  }
}

@Pipe({ name: 'fecha', standalone: true })
export class FechaPipe implements PipeTransform {
  transform(v: string | Date | null | undefined, mode: 'fecha' | 'hora' | 'completa' = 'fecha'): string {
    if (!v) return '—';
    // Una fecha sola (AAAA-MM-DD) es ese día en Colombia, no la medianoche UTC (sería el día anterior).
    const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00-05:00`) : new Date(v);
    if (Number.isNaN(d.getTime())) return '—';
    return (mode === 'hora' ? timeFmt : mode === 'completa' ? dateTimeFmt : dateFmt).format(d);
  }
}

/** Lo mismo que el pipe, para armar textos en el código. */
export const formatDate = (v: string | Date | null | undefined) => new FechaPipe().transform(v);

/** 'YYYY-MM' del mes actual en Colombia. */
export function currentPeriod(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit' }).formatToParts(now);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  return `${y}-${m}`;
}

/** Inicio y fin (exclusivo) del día de hoy en Colombia (UTC-5, sin horario de verano). */
export function todayBounds(now = new Date()): { from: string; to: string } {
  const bogota = new Date(now.getTime() - 5 * 3600_000);
  const from = new Date(Date.UTC(bogota.getUTCFullYear(), bogota.getUTCMonth(), bogota.getUTCDate(), 5));
  return { from: from.toISOString(), to: new Date(from.getTime() + 86_400_000).toISOString() };
}

/** Fecha de <input type="date"> (AAAA-MM-DD) ↔ ISO del backend. Mediodía de Colombia: no cambia de día. */
export const dateInputToIso = (v: string | null | undefined) => (v ? new Date(`${v}T12:00:00-05:00`).toISOString() : undefined);
export function isoToDateInput(v: string | null | undefined): string {
  if (!v) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(v));
}

/** <input type="datetime-local"> se interpreta en hora de Colombia. */
export const dateTimeInputToIso = (v: string | null | undefined) => (v ? new Date(`${v}:00-05:00`).toISOString() : undefined);
export function isoToDateTimeInput(v: string | null | undefined): string {
  if (!v) return '';
  const d = new Date(new Date(v).getTime() - 5 * 3600_000);
  return d.toISOString().slice(0, 16);
}

/** UUID para las altas: reenviar la misma petición no duplica el registro (backend: upsert por id). */
export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

/** Enlace de WhatsApp para un número colombiano (agrega el 57 si falta). */
export function whatsappLink(phone: string | null | undefined): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits.length === 10 ? '57' + digits : digits}`;
}

/** Ícono de Bootstrap Icons de un tipo de equipo: el backend guarda 'snow' (o 'bi-snow'). */
@Pipe({ name: 'bi', standalone: true })
export class BiPipe implements PipeTransform {
  transform(icon: string | null | undefined, fallback = 'gear'): string {
    const name = (icon || fallback).trim();
    return name.startsWith('bi-') ? name : `bi-${name}`;
  }
}
