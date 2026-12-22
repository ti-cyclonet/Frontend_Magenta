import { formatDate, formatMoney } from './format';
import { MonthSummary, Statement } from './models';

export interface HomeAlert {
  tone: 'error' | 'alerta' | 'azul' | 'ok';
  icon: string;
  title: string;
  text: string;
  link: string;
  query?: Record<string, string | number>;
}

/** Se avisa que el tope está cerca desde este porcentaje. */
const NEAR_CAP = 0.8;
/** Días antes del corte en que se avisa lo que se va a facturar. */
const CUTOFF_NOTICE_DAYS = 5;
const DAY_MS = 86_400_000;

/**
 * Avisos de Inicio, de lo más urgente a lo informativo. Solo lo que pide una
 * acción o cambia lo que se paga; cada uno lleva a donde se resuelve.
 */
export function homeAlerts(
  d: { summary: MonthSummary | null; statement: Statement | null; overdueEquipment: number },
  now: Date = new Date(),
): HomeAlert[] {
  const list: HomeAlert[] = [];
  const st = d.statement;

  if (st && st.invoicedTotal > 0) {
    list.push({ tone: 'error', icon: 'bi-receipt', title: `Tiene ${formatMoney(st.invoicedTotal)} de comisión por pagar`, text: 'Páguela a tiempo para no perder el acceso.', link: '/cuenta/comision' });
  }
  const late = d.summary?.overdueCount ?? 0;
  if (late) {
    list.push({ tone: 'error', icon: 'bi-calendar-x', title: late === 1 ? '1 orden atrasada' : `${late} órdenes atrasadas`, text: late === 1 ? 'Pasó su fecha y no se ha iniciado.' : 'Pasó su fecha y no se han iniciado.', link: '/ordenes', query: { atrasadas: 1 } });
  }
  const free = d.summary?.unassignedCount ?? 0;
  if (free) {
    list.push({ tone: 'alerta', icon: 'bi-person-plus', title: free === 1 ? '1 orden sin asignar' : `${free} órdenes sin asignar`, text: free === 1 ? 'Toque para asignarla a alguien de su equipo.' : 'Toque para repartirlas entre su equipo.', link: '/ordenes', query: { tecnico: 'none' } });
  }
  const eq = d.overdueEquipment;
  if (eq) {
    list.push({ tone: 'alerta', icon: 'bi-wrench-adjustable', title: eq === 1 ? '1 mantenimiento vencido' : `${eq >= 50 ? 'Más de 49' : eq} mantenimientos vencidos`, text: eq === 1 ? 'Prográmelo con su cliente.' : 'Prográmelos con sus clientes.', link: '/equipos', query: { vencen: 1 } });
  }

  if (st) {
    // El corte es una fecha de Colombia (AAAA-MM-DD).
    const days = Math.ceil((new Date(`${st.nextCutoff}T00:00:00-05:00`).getTime() - now.getTime()) / DAY_MS);
    if (days >= 0 && days <= CUTOFF_NOTICE_DAYS && st.accruedTotal >= st.billingThreshold && st.accruedTotal > 0) {
      list.push({ tone: 'azul', icon: 'bi-calendar-event', title: `El ${formatDate(st.nextCutoff)} se factura su comisión`, text: `Lleva ${formatMoney(st.accruedTotal)} acumulados.`, link: '/cuenta/comision' });
    }
    const cap = st.monthlyCap;
    const usage = st.capUsage ?? [];
    if (cap) {
      const full = usage.filter((u) => u.commission >= cap);
      const me = usage.find((u) => u.self);
      if (full.length) {
        const one = full.length === 1 ? full[0] : null;
        list.push({
          tone: 'ok', icon: 'bi-check-circle',
          title: !one ? `${full.length} técnicos llegaron al tope de comisión` : one.self ? 'Llegó al tope de comisión del mes' : `${one.name} llegó al tope de comisión`,
          text: `${one && !one.self ? 'Las' : 'Sus'} próximas órdenes ${one && !one.self ? 'que termine' : 'de'} este mes no pagan comisión.`, link: '/cuenta/comision',
        });
      } else if (me && me.commission >= cap * NEAR_CAP) {
        list.push({ tone: 'azul', icon: 'bi-graph-up-arrow', title: `Le faltan ${formatMoney(cap - me.commission)} para el tope de comisión`, text: 'Después, sus órdenes de este mes no pagan comisión.', link: '/cuenta/comision' });
      }
    }
  }
  return list;
}
