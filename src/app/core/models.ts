/** Formas que devuelve el backend de Magenta (Backend_Magenta, Prisma). */

export type WorkOrderStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'CANCELLED';
export type WorkOrderKind = 'CORRECTIVE' | 'PREVENTIVE' | 'INSTALLATION' | 'INSPECTION';
export type WorkOrderSource = 'DIRECT' | 'SHOTRA';
export type EquipmentStatus = 'OPERATIVE' | 'NEEDS_ATTENTION' | 'OUT_OF_SERVICE' | 'RETIRED';
export type CostKind = 'LABOR' | 'PARTS' | 'TRANSPORT' | 'OTHER';
export type ChargeStatus = 'ACCRUED' | 'INVOICED' | 'PAID' | 'WAIVED';

export interface Technician {
  id: string;
  authorizaUserId: string;
  accountNumber: number;
  email: string;
  displayName: string;
  phone: string | null;
  city: string | null;
  shotraLinked: boolean;
  /** Con nombre, la cuenta es una empresa con equipo de trabajo. */
  teamName?: string | null;
}

export interface TeamMember {
  id: string;
  displayName: string;
  email: string;
  phone: string | null;
  joinedAt: string;
  openOrders: number;
}

export interface TeamInvitation {
  id: string;
  token: string;
  note: string | null;
  expiresAt: string;
}

/** Tarifa con la que una empresa le paga a su técnico cada orden terminada. */
export interface PayRate {
  type: 'PERCENT' | 'FIXED';
  base: 'CHARGED' | 'NET_COSTS';
  value: number;
}

export interface PayOrder {
  workOrderId: string;
  code: string;
  title: string;
  completedAt: string;
  chargedAmount: number | null;
  rate: PayRate | null;
  /** La empresa escribió un valor especial para esta orden. */
  custom: boolean;
  /** null = todavía sin tarifa. */
  amount: number | null;
}

export type SettlementStatus = 'PENDING' | 'PAID' | 'VOIDED';

export interface Settlement {
  id: string;
  number: number;
  technicianId: string;
  ordersTotal: number;
  adjustment: number;
  adjustmentNote: string | null;
  total: number;
  status: SettlementStatus;
  createdAt: string;
  paidAt: string | null;
  paymentReference: string | null;
  orders: number;
}

export interface SettlementDetail extends Settlement {
  role: 'COMPANY' | 'TECHNICIAN';
  companyName: string;
  technician: { displayName: string; phone: string | null };
  items: PayOrder[];
}

export interface PayOverview {
  rate: PayRate | null;
  technicians: {
    id: string; displayName: string; active: boolean; rate: PayRate | null;
    pendingOrders: number; pendingAmount: number; withoutRate: number; unpaidSettlements: number; unpaidAmount: number;
  }[];
}

export interface TechnicianPay {
  id: string;
  displayName: string;
  active: boolean;
  rate: PayRate | null;
  generalRate: PayRate | null;
  orders: PayOrder[];
  settlements: Settlement[];
}

/** Lo que ve el técnico de cada empresa. */
export interface MyPay {
  name: string;
  active: boolean;
  rate: PayRate | null;
  orders: PayOrder[];
  settlements: Settlement[];
}

/** Equipo de trabajo: el propio (name) o la empresa a la que pertenece (company). */
export interface Team {
  name: string | null;
  members: TeamMember[];
  invitations: TeamInvitation[];
  company: { name: string | null; phone: string | null; joinedAt: string } | null;
}

export interface Client {
  id: string;
  name: string;
  documentId: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  _count?: { equipment: number; workOrders: number };
}

export interface ClientDetail extends Client {
  equipment: (Equipment & { type: EquipmentType })[];
  workOrders: WorkOrder[];
}

export interface FieldDef {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'date';
  options?: string[];
  unit?: string;
}

export interface ChecklistItemDef {
  key: string;
  label: string;
  type: 'check' | 'number' | 'text' | 'photo';
  required?: boolean;
  unit?: string;
}

export interface EquipmentType {
  id: string;
  technicianId: string | null;
  key: string;
  name: string;
  icon: string | null;
  fields: FieldDef[];
  checklist: ChecklistItemDef[];
}

export interface Equipment {
  id: string;
  clientId: string;
  typeId: string;
  name: string;
  brand: string | null;
  model: string | null;
  serial: string | null;
  location: string | null;
  attributes: Record<string, unknown>;
  installedAt: string | null;
  lastMaintenanceAt: string | null;
  nextMaintenanceAt: string | null;
  status: EquipmentStatus;
  archivedAt: string | null;
  client?: { id: string; name: string };
  type?: { id: string; name: string; icon: string | null };
}

/** Visita futura de un mantenimiento recurrente (aún sin orden). */
export interface PlanVisit {
  planId: string;
  technicianId?: string;
  /** Empresa: técnico fijo; la orden nacerá asignada a él. */
  assignedTechnician?: { id: string; displayName: string } | null;
  dueAt: string;
  durationMinutes: number | null;
  title: string;
  equipment: { id: string; name: string };
  client: { id: string; name: string };
}

/** Mantenimiento recurrente de un equipo: crea solo las OT preventivas. */
export interface MaintenancePlan {
  id: string;
  equipmentId: string;
  every: number;
  unit: 'WEEKS' | 'MONTHS';
  nextDueAt: string;
  durationMinutes: number | null;
  leadDays: number;
  title: string | null;
  active: boolean;
  /** Empresa: técnico fijo de las órdenes del plan. */
  assignedTechnician?: { id: string; displayName: string } | null;
}

export interface EquipmentDetail extends Equipment {
  client: Client;
  type: EquipmentType;
  maintenancePlan?: MaintenancePlan | null;
  workOrders: Pick<
    WorkOrder,
    'id' | 'code' | 'kind' | 'status' | 'title' | 'findings' | 'scheduledAt' | 'completedAt' | 'chargedAmount'
  >[];
}

export interface WorkOrderCost {
  id: string;
  kind: CostKind;
  description: string;
  quantity: number;
  unitCost: number;
  total: number;
}

/** Precio frecuente del técnico: se elige al agregar un costo y se puede cambiar. */
export interface CostPreset {
  id: string;
  kind: CostKind;
  description: string;
  quantity: number;
  unitCost: number;
}

export interface CommissionCharge {
  id: string;
  grossAmount: number;
  ratePercent: number;
  commissionAmount: number;
  /** Lo que habría sido sin el tope mensual (null: el tope no la tocó). */
  uncappedAmount?: number | null;
  periodKey: string;
  status: ChargeStatus;
}

export interface WorkOrder {
  id: string;
  code: string;
  clientId: string;
  equipmentId: string | null;
  kind: WorkOrderKind;
  source: WorkOrderSource;
  shotraContractCode: string | null;
  title: string;
  description: string | null;
  scheduledAt: string | null;
  durationMinutes: number | null;
  address: string | null;
  latitude?: number | null;
  longitude?: number | null;
  status: WorkOrderStatus;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  checklist: Record<string, unknown>;
  findings: string | null;
  recommendations: string | null;
  signedByName: string | null;
  signatureUrl: string | null;
  chargedAmount: number | null;
  /** Valor que fijó la empresa: el técnico asignado no lo cambia. */
  agreedAmount?: number | null;
  /** ASSIGNEE: la orden es de una empresa que se la asignó. */
  role?: 'OWNER' | 'ASSIGNEE';
  company?: { name: string | null; phone: string | null } | null;
  /** Dueño de la orden: el técnico independiente o la empresa. */
  technicianId?: string;
  /** Empresa: abierta y sin técnico. */
  unassigned?: boolean;
  assignedTechnician?: { id: string; displayName: string; phone: string | null } | null;
  currency: string;
  /** Creada por un mantenimiento recurrente. */
  maintenancePlanId?: string | null;
  /** OT de Shotra: precio acordado allá (es el valor cobrado) y si Shotra ya recibió la entrega. */
  shotraAgreedPrice?: number | null;
  shotraDeliveredAt?: string | null;
  shotraSyncError?: string | null;
  /** Nació de una cita de Kotiza: moverla, cancelarla o terminarla aquí cambia la cita. */
  kotizaCitaId?: string | null;
  /** Enlace del informe para el cliente (vence a los 90 días). */
  reportToken?: string | null;
  reportTokenExpiresAt?: string | null;
  /** Calificación que dio el cliente desde el informe. */
  clientRating?: number | null;
  clientRatingComment?: string | null;
  clientRatedAt?: string | null;
  createdAt: string;
  client?: { id: string; name: string; phone: string | null; address?: string | null };
  equipment?: { id: string; name: string } | null;
}

export type EvidenceStage = 'BEFORE' | 'DURING' | 'AFTER' | 'DOCUMENT';

/** Foto de evidencia de la OT (Cloudinary). */
export interface WorkOrderEvidence {
  id: string;
  stage: EvidenceStage;
  url: string;
  /** El técnico la llevó a su portafolio de Shotra. */
  shotraPortfolioAt?: string | null;
  checklistKey: string | null;
  caption: string | null;
  takenAt: string | null;
  createdAt: string;
}

export type CollectionAccountStatus = 'ISSUED' | 'PAID' | 'VOIDED';

/** Datos del técnico que van en sus cuentas de cobro. */
export interface CollectionIssuer {
  legalName: string | null;
  documentType: string | null;
  documentNumber: string | null;
  billingAddress: string | null;
  paymentInfo: string | null;
  notVatResponsible: boolean;
  signatureUrl: string | null;
  nextNumber: number;
  complete: boolean;
}

/** Cuenta de cobro al cliente por una OT (no es factura electrónica). */
export interface CollectionAccount {
  id: string;
  workOrderId: string;
  number: number;
  issuedAt: string;
  dueAt: string | null;
  clientName: string;
  concept: string;
  amount: number;
  status: CollectionAccountStatus;
  paidAt: string | null;
  token: string;
  tokenExpiresAt: string;
  workOrder?: { id: string; code: string; title: string };
}

export interface CollectionAccountList {
  items: CollectionAccount[];
  pendingTotal: number;
  pendingCount: number;
}

export interface PublicCollectionAccount {
  number: number;
  issuedAt: string;
  dueAt: string | null;
  status: CollectionAccountStatus;
  paidAt: string | null;
  issuer: { name: string; documentType: string; document: string; phone: string | null; email: string | null; address: string | null; city: string | null; signatureUrl: string | null };
  client: { name: string; document: string | null; address: string | null };
  concept: string;
  amount: number;
  amountInWords: string;
  paymentInfo: string | null;
  notVatResponsible: boolean;
  expiresAt: string;
}

export type PartOrderStatus = 'SENDING' | 'ORDERED' | 'READY' | 'ON_THE_WAY' | 'RECEIVED' | 'CANCELLED';
export type PartPlan = 'CONTADO' | 'CONTRA_ENTREGA' | 'MITAD_MITAD';

/** Repuesto pedido a un almacén de InOut desde una orden. */
export interface PartOrder {
  id: string;
  workOrderId: string;
  status: PartOrderStatus;
  storeName: string;
  storeNit: string | null;
  storePhone: string | null;
  storeAddress: string | null;
  orderCode: string | null;
  fulfillment: 'PICKUP' | 'DELIVERY';
  paymentPlan: PartPlan;
  items: { name: string; quantity: number; unitPrice: number; subtotal: number }[];
  deliveryFee: number;
  total: number;
  receivedAt: string | null;
  createdAt: string;
  /** Lo pidió quien consulta: solo él lo recibe y ve el seguimiento. */
  mine: boolean;
  trackingUrl: string | null;
}

export interface PartLine {
  itemType: 'product' | 'material' | 'material_t';
  itemId: string;
  quantity: number;
}

export interface PartResult extends Omit<PartLine, 'quantity'> {
  name: string;
  brand: string | null;
  description: string | null;
  price: number;
  available: number;
  madeToOrder: boolean;
  imageUrl: string | null;
  store: { id: string; name: string; city: string; near: boolean };
}

export interface PartQuote {
  store: { id: string; name: string; nit: string; phone: string; address: string; city: string; whatsapp: string | null };
  items: (PartLine & { name: string; imageUrl: string | null; unitPrice: number; subtotal: number; available: number; madeToOrder: boolean; short: boolean })[];
  subtotal: number;
  /** null = falta elegir la entrega o la zona. */
  deliveryFee: number | null;
  total: number;
  delivery: { deliveryEnabled: boolean; deliveryFee: number; zones: { name: string; fee: number }[]; otherZones: boolean; pickupEnabled: boolean; pickupAddress: string; pickupNotes: string };
  plans: { plan: PartPlan; depositRequired: number }[];
  open: boolean;
  opensAt: string | null;
  legal: { terms: string; habeasData: string };
  links: { terms: string; habeasData: string };
}

export interface PartOrderInput {
  id: string;
  storeId: string;
  items: PartLine[];
  fulfillment: 'PICKUP' | 'DELIVERY';
  deliveryZone?: string;
  address?: string;
  toJobSite?: boolean;
  paymentPlan: PartPlan;
  expectedTotal: number;
  name: string;
  phone: string;
  notes?: string;
  acceptTerms: true;
  acceptHabeasData: true;
  termsVersion: string;
  habeasDataVersion: string;
}

export interface WorkOrderDetail extends WorkOrder {
  /** Repuestos pedidos a almacenes; una orden creada sin señal no los trae. */
  partOrders?: PartOrder[];
  /** La cuenta de cobro vigente, si tiene. */
  collectionAccounts?: CollectionAccount[];
  client: Client;
  equipment: (Equipment & { type: EquipmentType }) | null;
  costs: WorkOrderCost[];
  evidence: WorkOrderEvidence[];
  commissionCharge: CommissionCharge | null;
  /** Pago al técnico asignado, desde que la orden termina. */
  technicianPay?: { amount: number | null; status: 'PENDING' | 'SETTLED' | 'PAID' } | null;
  /** null para el técnico asignado: la utilidad y la comisión solo las ve la empresa. */
  totals: { revenue: number; costs: number; commission: number; technicianPay?: number; profit: number } | null;
}

/** Cobro en línea (Mercado Pago): si está encendido y si el técnico conectó su cuenta. */
export interface OnlinePaymentsStatus {
  available: boolean;
  connected: boolean;
  needsReconnect: boolean;
  connectedAt: string | null;
  ratePercent: number | null;
  monthlyCap: number | null;
}

export interface OnlineCharge {
  id: string;
  status: 'CREATED' | 'PAID' | 'REFUNDED' | 'CANCELLED' | 'EXPIRED';
  amount: number;
  /** Comisión de Magenta que se descuenta del pago. */
  fee: number;
  checkoutUrl: string | null;
  expiresAt: string;
  processing: boolean;
  rejected: boolean;
  paidTwice: boolean;
  paidAt: string | null;
  refundedAt: string | null;
}

export interface MonthSummary {
  period: string;
  completedCount: number;
  openCount: number;
  /** Empresa: órdenes abiertas que nadie tiene. */
  unassignedCount?: number;
  /** Programadas para un día anterior y sin iniciar. */
  overdueCount?: number;
  revenue: number;
  costs: number;
  commission: number;
  technicianPay?: number;
  profit: number;
}

export interface Statement {
  currentPeriod: string;
  nextCutoff: string;
  billingThreshold: number;
  accruedTotal: number;
  /** Apartada por cobros en línea abiertos: se descuenta del pago. */
  onlinePendingTotal?: number;
  /** Tasa vigente de la comisión. */
  ratePercent?: number | null;
  invoicedTotal: number;
  paidTotal: number;
  /** Tope de comisión por técnico y mes; null = sin tope. */
  monthlyCap?: number | null;
  capUsage?: { technicianId: string; name: string; self: boolean; commission: number; saved: number }[];
  charges: {
    id: string;
    workOrderCode: string;
    workOrderTitle: string;
    source: WorkOrderSource;
    grossAmount: number;
    ratePercent: number;
    commissionAmount: number;
    uncappedAmount?: number | null;
    periodKey: string;
    status: ChargeStatus;
    /** Se cobra (o se cobró) con el pago en línea. */
    online?: boolean;
    invoicedAt: string | null;
    paidAt: string | null;
  }[];
}

/** Informe público de una OT para el cliente (sin el valor cobrado ni costos). */
export interface PublicReportPhoto {
  id: string;
  stage: EvidenceStage;
  url: string;
  caption: string | null;
  takenAt: string | null;
}

export interface PublicReport {
  code: string;
  title: string;
  kind: WorkOrderKind;
  startedAt: string | null;
  completedAt: string | null;
  address: string | null;
  /** Quien responde: el técnico o su empresa. */
  technician: { name: string; phone: string | null };
  /** En una empresa, el técnico que hizo el trabajo. */
  performedBy?: string | null;
  client: { name: string };
  equipment: {
    name: string;
    type: string;
    icon: string | null;
    brand: string | null;
    model: string | null;
    serial: string | null;
    location: string | null;
    status: EquipmentStatus;
    nextMaintenanceAt: string | null;
  } | null;
  checklist: { key: string; label: string; type: 'check' | 'number' | 'text'; unit: string | null; value: unknown }[];
  checklistPhotos: { key: string; label: string; photos: PublicReportPhoto[] }[];
  photos: PublicReportPhoto[];
  findings: string | null;
  recommendations: string | null;
  signedByName: string | null;
  signatureUrl: string | null;
  rating: { score: number; comment: string | null; ratedAt: string } | null;
  canRate: boolean;
  expiresAt: string;
}

/** Indicadores del técnico (GET /indicators). */
export interface Indicators {
  months: { period: string; completed: number; revenue: number; costs: number; commission: number; technicianPay?: number; profit: number }[];
  totals: { completed: number; revenue: number; profit: number };
  onTime: { scheduled: number; onTime: number; rate: number | null };
  responseHours: { measured: number; median: number | null };
  repeatFailures: { equipmentId: string; name: string; clientName: string; count: number; lastAt: string }[];
  topClients: { clientId: string; name: string; orders: number; revenue: number; profit: number }[];
  open: number;
  overdue: number;
  rating: { average: number | null; count: number };
  /** Empresa, sin filtrar por persona: cómo va cada una. */
  team?: TeamIndicator[] | null;
}

export interface TeamIndicator {
  id: string;
  name: string;
  self: boolean;
  active: boolean;
  completed: number;
  revenue: number;
  pay: number;
  profit: number;
  onTimeRate: number | null;
  rating: number | null;
}
