import { formatMoney } from './format';
import { PartOrderStatus, PayRate, SettlementStatus, ChargeStatus, CostKind, EquipmentStatus, WorkOrder, WorkOrderKind, WorkOrderStatus } from './models';

/**
 * Textos e íconos de los estados. El color nunca va solo (marca, sección 4):
 * cada estado lleva su ícono y su texto.
 */
export interface Tone {
  label: string;
  icon: string;
  tone: 'azul' | 'ok' | 'alerta' | 'error' | 'gris';
}

export const WORK_ORDER_STATUS: Record<WorkOrderStatus, Tone> = {
  SCHEDULED: { label: 'Programada', icon: 'bi-calendar-event', tone: 'azul' },
  IN_PROGRESS: { label: 'En curso', icon: 'bi-play-circle', tone: 'alerta' },
  ON_HOLD: { label: 'En pausa', icon: 'bi-pause-circle', tone: 'gris' },
  COMPLETED: { label: 'Terminada', icon: 'bi-check-circle', tone: 'ok' },
  CANCELLED: { label: 'Cancelada', icon: 'bi-x-circle', tone: 'error' },
};

/** Repuesto pedido a un almacén. */
export const PART_ORDER_STATUS: Record<PartOrderStatus, Tone> = {
  SENDING: { label: 'Por confirmar', icon: 'bi-hourglass-split', tone: 'gris' },
  ORDERED: { label: 'Pedido', icon: 'bi-bag-check', tone: 'azul' },
  READY: { label: 'Listo', icon: 'bi-box-seam', tone: 'alerta' },
  ON_THE_WAY: { label: 'En camino', icon: 'bi-truck', tone: 'alerta' },
  RECEIVED: { label: 'Recibido', icon: 'bi-check-circle', tone: 'ok' },
  CANCELLED: { label: 'Cancelado', icon: 'bi-x-circle', tone: 'error' },
};

export const WORK_ORDER_KIND: Record<WorkOrderKind, string> = {
  CORRECTIVE: 'Reparación',
  PREVENTIVE: 'Mantenimiento preventivo',
  INSTALLATION: 'Instalación',
  INSPECTION: 'Revisión',
};

export const EQUIPMENT_STATUS: Record<EquipmentStatus, Tone> = {
  OPERATIVE: { label: 'Funciona bien', icon: 'bi-check-circle', tone: 'ok' },
  NEEDS_ATTENTION: { label: 'Necesita atención', icon: 'bi-exclamation-triangle', tone: 'alerta' },
  OUT_OF_SERVICE: { label: 'Fuera de servicio', icon: 'bi-x-octagon', tone: 'error' },
  RETIRED: { label: 'Retirado', icon: 'bi-archive', tone: 'gris' },
};

export const COST_KIND: Record<CostKind, { label: string; icon: string }> = {
  LABOR: { label: 'Mano de obra', icon: 'bi-person-gear' },
  PARTS: { label: 'Repuestos', icon: 'bi-nut' },
  TRANSPORT: { label: 'Desplazamiento', icon: 'bi-truck' },
  OTHER: { label: 'Otros', icon: 'bi-three-dots' },
};

/** Etapa de la foto, en el orden en que se muestran. */
export const EVIDENCE_STAGE: Record<'BEFORE' | 'DURING' | 'AFTER', string> = {
  BEFORE: 'Antes',
  DURING: 'Durante',
  AFTER: 'Después',
};

export const CHARGE_STATUS: Record<ChargeStatus, Tone> = {
  ACCRUED: { label: 'Por facturar', icon: 'bi-hourglass-split', tone: 'azul' },
  INVOICED: { label: 'Facturada', icon: 'bi-receipt', tone: 'alerta' },
  PAID: { label: 'Pagada', icon: 'bi-check-circle', tone: 'ok' },
  WAIVED: { label: 'Condonada', icon: 'bi-dash-circle', tone: 'gris' },
};

export const OPEN_STATUSES: WorkOrderStatus[] = ['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD'];

export const entries = <K extends string, V>(r: Record<K, V>) => Object.entries(r) as [K, V][];

export const DOCUMENT_TYPE: Record<string, string> = {
  CC: 'Cédula de ciudadanía', NIT: 'NIT', CE: 'Cédula de extranjería', PPT: 'PPT', PAS: 'Pasaporte',
};

/** Estado de una cuenta de cobro; por cobrar y con la fecha pasada = vencida. */
export function collectionTone(a: { status: 'ISSUED' | 'PAID' | 'VOIDED'; dueAt: string | null }): Tone {
  if (a.status === 'PAID') return { label: 'Pagada', icon: 'bi-check-circle', tone: 'ok' };
  if (a.status === 'VOIDED') return { label: 'Anulada', icon: 'bi-x-circle', tone: 'gris' };
  // dueAt es el mediodía del último día para pagar: vence al terminar ese día.
  if (a.dueAt && new Date(a.dueAt).getTime() + 12 * 3600_000 <= Date.now()) return { label: 'Vencida', icon: 'bi-exclamation-triangle', tone: 'error' };
  return { label: 'Por cobrar', icon: 'bi-hourglass-split', tone: 'alerta' };
}

export function settlementTone(status: SettlementStatus): Tone {
  if (status === 'PAID') return { label: 'Pagada', icon: 'bi-check-circle', tone: 'ok' };
  if (status === 'VOIDED') return { label: 'Anulada', icon: 'bi-x-circle', tone: 'gris' };
  return { label: 'Por pagar', icon: 'bi-hourglass-split', tone: 'alerta' };
}

/** «40 % de lo cobrado», «$ 35.000 por orden». */
export function rateLabel(r: PayRate): string {
  if (r.type === 'FIXED') return `${formatMoney(r.value)} por orden`;
  return `${r.value.toLocaleString('es-CO')} % de lo cobrado${r.base === 'NET_COSTS' ? ' menos los costos' : ''}`;
}

/** Filtro por técnico: las órdenes que nadie tiene (igual que en el backend). */
export const UNASSIGNED = 'none';

/** Con equipo de trabajo: el técnico ve de qué empresa es la orden; la empresa, a quién se la asignó. */
export function teamLabel(wo: Pick<WorkOrder, 'role' | 'company' | 'assignedTechnician' | 'unassigned' | 'technicianId'>): string | null {
  if (wo.unassigned) return 'Sin asignar';
  if (wo.role !== 'ASSIGNEE' && wo.assignedTechnician && wo.assignedTechnician.id === wo.technicianId) return 'Usted';
  return wo.role === 'ASSIGNEE' ? (wo.company?.name ?? 'Empresa') : (wo.assignedTechnician?.displayName ?? null);
}

/** Empresa: si la orden es del técnico elegido en el filtro (o está sin asignar). Lo que otra empresa le asignó no cuenta. */
export function belongsTo(wo: Pick<WorkOrder, 'role' | 'assignedTechnician' | 'unassigned'>, who: string, me: string | undefined): boolean {
  if (wo.role === 'ASSIGNEE') return false;
  if (who === UNASSIGNED) return !!wo.unassigned;
  return who === me ? !wo.unassigned && (!wo.assignedTechnician || wo.assignedTechnician.id === me) : wo.assignedTechnician?.id === who;
}
