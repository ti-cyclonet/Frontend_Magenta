import { ChargeStatus, CostKind, EquipmentStatus, WorkOrderKind, WorkOrderStatus } from './models';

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
