import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, from } from 'rxjs';
import { UNASSIGNED } from './labels';
import { environment } from '../../environments/environment';
import { newId } from './format';
import { OfflineService } from './offline/offline.service';
import {
  Client, ClientDetail, CostKind, Equipment, EquipmentDetail, EquipmentStatus, EquipmentType, MonthSummary,
  EvidenceStage, Statement, Technician, WorkOrder, WorkOrderCost, WorkOrderDetail, WorkOrderEvidence, WorkOrderKind,
  WorkOrderStatus, PublicReport, CostPreset, MaintenancePlan, Indicators, PlanVisit, CollectionAccount,
  MyPay, PayOverview, PayRate, SettlementDetail, TechnicianPay, Team, TeamInvitation,
  CollectionAccountList, CollectionAccountStatus, CollectionIssuer, PublicCollectionAccount,
  OnlineCharge, OnlinePaymentsStatus, PartLine, PartOrder, PartOrderInput, PartQuote, PartResult,
} from './models';

type Query = Record<string, string | number | boolean | null | undefined>;

function params(q: Query = {}): HttpParams {
  let p = new HttpParams();
  for (const [k, v] of Object.entries(q)) {
    if (v !== undefined && v !== null && v !== '') p = p.set(k, String(v));
  }
  return p;
}

export interface EvidenceInput {
  /** UUID generado en el teléfono. */
  id: string;
  stage?: EvidenceStage;
  checklistKey?: string;
  caption?: string;
  takenAt?: string;
}

export interface ClientInput {
  id?: string;
  name: string;
  documentId?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface EquipmentInput {
  id?: string;
  clientId?: string;
  typeId?: string;
  name?: string;
  brand?: string | null;
  model?: string | null;
  serial?: string | null;
  location?: string | null;
  attributes?: Record<string, unknown>;
  installedAt?: string | null;
  nextMaintenanceAt?: string | null;
  status?: EquipmentStatus;
}

export interface WorkOrderInput {
  id?: string;
  clientId?: string;
  equipmentId?: string;
  kind?: WorkOrderKind;
  title?: string;
  description?: string;
  scheduledAt?: string;
  durationMinutes?: number;
  address?: string;
  latitude?: number | null;
  longitude?: number | null;
  /** Empresa: técnico de su equipo (solo al crear; después, assign). */
  assignedTechnicianId?: string;
  agreedAmount?: number | null;
  checklist?: Record<string, unknown>;
  findings?: string;
  recommendations?: string;
}

export interface CompleteInput {
  chargedAmount: number;
  /** Hora del cierre en el teléfono; por defecto, ahora. */
  completedAt?: string;
  checklist?: Record<string, unknown>;
  findings?: string;
  recommendations?: string;
  signedByName?: string;
  equipmentStatus?: EquipmentStatus;
  nextMaintenanceAt?: string;
}

export interface CostInput {
  id?: string;
  kind: CostKind;
  description: string;
  quantity?: number;
  unitCost: number;
}

/** Backend de Magenta (/api/magenta en producción). Cada técnico ve solo lo suyo. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private offline = inject(OfflineService);
  private base = environment.apiUrl;

  // Perfil
  me(): Observable<Technician> {
    return this.http.get<Technician>(`${this.base}/technicians/me`);
  }
  updateMe(data: { displayName?: string; phone?: string | null; city?: string | null }) {
    return this.http.patch<Technician>(`${this.base}/technicians/me`, data);
  }

  // Equipo de trabajo (necesita señal)
  team() {
    return this.http.get<Team>(`${this.base}/team`);
  }
  saveTeam(name: string) {
    return this.http.put<Team>(`${this.base}/team`, { name });
  }
  closeTeam() {
    return this.http.delete<Team>(`${this.base}/team`);
  }
  inviteTechnician(id: string, note?: string) {
    return this.http.post<TeamInvitation>(`${this.base}/team/invitations`, { id, note });
  }
  revokeInvitation(id: string) {
    return this.http.delete<{ revoked: boolean }>(`${this.base}/team/invitations/${id}`);
  }
  removeTeamMember(technicianId: string) {
    return this.http.delete<Team>(`${this.base}/team/members/${technicianId}`);
  }
  leaveTeam() {
    return this.http.post<Team>(`${this.base}/team/leave`, {});
  }
  joinTeam(token: string) {
    return this.http.post<Team>(`${this.base}/team/join`, { token });
  }
  invitation(token: string) {
    return this.http.get<{ companyName: string; expiresAt: string }>(`${this.base}/public/team-invitations/${encodeURIComponent(token)}`);
  }
  /** Asigna la orden a un técnico del equipo; null la deja sin asignar. */
  assign(workOrderId: string, technicianId: string | null) {
    return this.http.put<WorkOrderDetail>(`${this.base}/work-orders/${workOrderId}/assignment`, { technicianId });
  }

  // Pago a técnicos (los cambios necesitan señal)
  payOverview() {
    return this.http.get<PayOverview>(`${this.base}/technician-pay`);
  }
  technicianPay(id: string) {
    return this.http.get<TechnicianPay>(`${this.base}/technician-pay/technicians/${id}`);
  }
  myPay() {
    return this.http.get<MyPay[]>(`${this.base}/technician-pay/mine`);
  }
  setPayRate(rate: PayRate) {
    return this.http.put<PayOverview>(`${this.base}/technician-pay/rate`, rate);
  }
  /** null = vuelve a la tarifa general. */
  setTechnicianPayRate(id: string, rate: PayRate | null) {
    return this.http.put<TechnicianPay>(`${this.base}/technician-pay/technicians/${id}/rate`, rate ?? { type: null });
  }
  setPayAmount(workOrderId: string, amount: number | null) {
    return this.http.put<TechnicianPay>(`${this.base}/technician-pay/orders/${workOrderId}`, { amount });
  }
  settle(body: { id: string; technicianId: string; workOrderIds: string[]; adjustment?: number; adjustmentNote?: string; expectedTotal: number }) {
    return this.http.post<SettlementDetail>(`${this.base}/technician-pay/settlements`, body);
  }
  settlement(id: string) {
    return this.http.get<SettlementDetail>(`${this.base}/technician-pay/settlements/${id}`);
  }
  settlementPaid(id: string, paid: boolean, reference?: string) {
    return this.http.put<SettlementDetail>(`${this.base}/technician-pay/settlements/${id}/paid`, { paid, reference });
  }
  voidSettlement(id: string) {
    return this.http.post<{ voided: boolean }>(`${this.base}/technician-pay/settlements/${id}/void`, {});
  }

  // Informe para el cliente (enlace público, sin el valor cobrado)
  createReportLink(workOrderId: string) {
    return this.http.post<{ token: string; expiresAt: string }>(`${this.base}/work-orders/${workOrderId}/report-link`, {});
  }
  revokeReportLink(workOrderId: string) {
    return this.http.delete<{ revoked: boolean }>(`${this.base}/work-orders/${workOrderId}/report-link`);
  }
  publicReport(token: string) {
    return this.http.get<PublicReport>(`${this.base}/public/reports/${encodeURIComponent(token)}`);
  }
  rateReport(token: string, data: { score: number; comment?: string }) {
    return this.http.post<{ score: number; comment: string | null; ratedAt: string }>(`${this.base}/public/reports/${encodeURIComponent(token)}/rating`, data);
  }

  /** `technicianId`: la empresa ve solo lo de una persona de su equipo. */
  indicators(months = 6, technicianId?: string) {
    return this.http.get<Indicators>(`${this.base}/indicators`, { params: params({ months, technicianId }) });
  }

  /** Visitas futuras de los mantenimientos recurrentes en [from, to). */
  planVisits(from: string, to: string) {
    return this.http.get<PlanVisit[]>(`${this.base}/maintenance-plans/visits`, { params: params({ from, to }) });
  }

  // Mantenimiento recurrente del equipo
  savePlan(equipmentId: string, data: Omit<MaintenancePlan, 'id' | 'equipmentId' | 'title' | 'durationMinutes' | 'assignedTechnician'> & { title?: string; durationMinutes?: number; assignedTechnicianId?: string | null }) {
    return this.http.put<MaintenancePlan>(`${this.base}/equipment/${equipmentId}/plan`, data);
  }
  deletePlan(equipmentId: string) {
    return this.http.delete<{ deleted: boolean }>(`${this.base}/equipment/${equipmentId}/plan`);
  }

  // Precios frecuentes del técnico
  costPresets() {
    return this.http.get<CostPreset[]>(`${this.base}/cost-presets`);
  }
  createCostPreset(data: Omit<CostPreset, 'id'> & { id?: string }) {
    return this.http.post<CostPreset>(`${this.base}/cost-presets`, { ...data, id: data.id ?? newId() });
  }
  updateCostPreset(id: string, data: Partial<Omit<CostPreset, 'id'>>) {
    return this.http.patch<CostPreset>(`${this.base}/cost-presets/${id}`, data);
  }
  deleteCostPreset(id: string) {
    return this.http.delete<{ deleted: boolean }>(`${this.base}/cost-presets/${id}`);
  }

  // Clientes
  clients(q: { q?: string; includeArchived?: boolean; take?: number } = {}) {
    return this.http.get<Client[]>(`${this.base}/clients`, { params: params(q) });
  }
  client(id: string) {
    return this.http.get<ClientDetail>(`${this.base}/clients/${id}`);
  }
  /** Alta de cliente: con señal se envía; sin ella queda en la cola y en las listas guardadas. */
  createClient(data: ClientInput) {
    const input = { ...data, id: data.id ?? newId() };
    return this.offline.mutate<Client>(
      { kind: 'create', label: `Nuevo cliente: ${input.name}`, workOrderId: input.id, method: 'POST', url: `${this.base}/clients`, body: input },
      async () => {
        const client: Client = {
          documentId: null, phone: null, email: null, address: null, city: null, notes: null, latitude: null, longitude: null,
          ...input, id: input.id, archivedAt: null, createdAt: new Date().toISOString(), _count: { equipment: 0, workOrders: 0 },
        } as Client;
        await this.offline.writeCache(`${this.base}/clients/${client.id}`, { ...client, equipment: [], workOrders: [] } satisfies ClientDetail);
        await this.offline.addToLists<Client>('/clients', client, (q) => !q.get('q'), (l) => [...l, client].sort((a, b) => a.name.localeCompare(b.name)));
        return client;
      },
      undefined,
      { afterQueue: true },
    );
  }
  updateClient(id: string, data: Partial<ClientInput> & { archived?: boolean }) {
    return this.http.patch<Client>(`${this.base}/clients/${id}`, data);
  }
  archiveClient(id: string) {
    return this.http.delete<Client>(`${this.base}/clients/${id}`);
  }

  // Equipos
  equipmentTypes() {
    return this.http.get<EquipmentType[]>(`${this.base}/equipment-types`);
  }
  equipmentList(q: { clientId?: string; status?: EquipmentStatus; q?: string; dueBefore?: string; take?: number } = {}) {
    return this.http.get<Equipment[]>(`${this.base}/equipment`, { params: params(q) });
  }
  equipment(id: string) {
    return this.http.get<EquipmentDetail>(`${this.base}/equipment/${id}`);
  }
  /** Alta de equipo: con señal se envía; sin ella queda en la cola (detrás de su cliente si también es nuevo). */
  createEquipment(data: EquipmentInput) {
    const input = { ...data, id: data.id ?? newId() };
    return this.offline.mutate<Equipment>(
      { kind: 'create', label: `Nuevo equipo: ${input.name}`, workOrderId: input.id, method: 'POST', url: `${this.base}/equipment`, body: input },
      async () => {
        const types = (await this.offline.readCache<EquipmentType[]>(`${this.base}/equipment-types`)) ?? [];
        const type = types.find((t) => t.id === input.typeId);
        const client = await this.offline.readCache<ClientDetail>(`${this.base}/clients/${input.clientId}`);
        const eq = {
          brand: null, model: null, serial: null, location: null, attributes: {}, installedAt: null, lastMaintenanceAt: null, nextMaintenanceAt: null,
          status: 'OPERATIVE', ...input, id: input.id, clientId: input.clientId!, typeId: input.typeId!, name: input.name!, archivedAt: null,
        } as Equipment;
        const listItem = { ...eq, client: client ? { id: client.id, name: client.name } : undefined, type: type ? { id: type.id, name: type.name, icon: type.icon ?? null } : undefined };
        if (client && type) {
          await this.offline.writeCache(`${this.base}/equipment/${eq.id}`, { ...eq, client, type, workOrders: [] } as unknown as EquipmentDetail);
          await this.offline.updateCache<ClientDetail>(`${this.base}/clients/${client.id}`, (c) => ({ ...c, equipment: [...c.equipment, { ...eq, type }] }));
        }
        // La lista de equipos del cliente que usa el formulario de la orden, aunque no estuviera guardada.
        await this.offline.updateCache<Equipment[]>(`${this.base}/equipment?clientId=${eq.clientId}&take=200`, (l) => [...l, listItem], []);
        await this.offline.addToLists('/equipment', listItem, (q) => !q.get('q') && !q.get('status') && !q.get('dueBefore') && (!q.get('clientId') || q.get('clientId') === eq.clientId),
          (l) => (l.some((x: any) => x.id === eq.id) ? l : [...l, listItem]));
        return eq;
      },
      undefined,
      { afterQueue: true },
    );
  }
  updateEquipment(id: string, data: EquipmentInput & { archived?: boolean }) {
    return this.http.patch<Equipment>(`${this.base}/equipment/${id}`, data);
  }
  archiveEquipment(id: string) {
    return this.http.delete<Equipment>(`${this.base}/equipment/${id}`);
  }

  // Órdenes de trabajo
  workOrders(q: { status?: WorkOrderStatus; clientId?: string; equipmentId?: string; assignee?: string; overdue?: boolean; from?: string; to?: string; take?: number; skip?: number } = {}) {
    return this.http.get<WorkOrder[]>(`${this.base}/work-orders`, { params: params(q) });
  }
  summary(period: string) {
    return this.http.get<MonthSummary>(`${this.base}/work-orders/summary`, { params: params({ period }) });
  }
  workOrder(id: string) {
    return this.http.get<WorkOrderDetail>(`${this.base}/work-orders/${id}`);
  }
  /**
   * Alta de orden: con señal se envía; sin ella queda en la cola, con su
   * detalle y en las listas y la agenda guardadas. El código (MGT-…) lo pone
   * el servidor al enviarla.
   */
  createWorkOrder(data: WorkOrderInput) {
    const input = { ...data, id: data.id ?? newId() };
    return this.offline.mutate<WorkOrder>(
      { kind: 'create', label: `Nueva orden: ${input.title}`, workOrderId: input.id, method: 'POST', url: `${this.base}/work-orders`, body: input },
      async () => {
        const client = (await this.offline.readCache<ClientDetail>(`${this.base}/clients/${input.clientId}`))
          ?? ((await this.offline.readCache<Client[]>(`${this.base}/clients?take=200`)) ?? []).find((c) => c.id === input.clientId);
        const eqDetail = input.equipmentId ? await this.offline.readCache<EquipmentDetail>(`${this.base}/equipment/${input.equipmentId}`) : undefined;
        const eqList = input.equipmentId && !eqDetail
          ? ((await this.offline.readCache<Equipment[]>(`${this.base}/equipment?clientId=${input.clientId}&take=200`)) ?? []).find((e) => e.id === input.equipmentId)
          : undefined;
        const types = (await this.offline.readCache<EquipmentType[]>(`${this.base}/equipment-types`)) ?? [];
        const eqType = eqDetail?.type ?? types.find((t) => t.id === eqList?.typeId);
        const now = new Date().toISOString();
        const member = input.assignedTechnicianId
          ? (await this.offline.readCache<Team>(`${this.base}/team`))?.members.find((m) => m.id === input.assignedTechnicianId)
          : undefined;
        const me = await this.offline.readCache<Technician>(`${this.base}/technicians/me`);
        const self = !!me?.teamName && input.assignedTechnicianId === me.id;
        const wo = {
          technicianId: me?.id, unassigned: !!me?.teamName && !input.assignedTechnicianId,
          role: 'OWNER', agreedAmount: input.agreedAmount ?? null,
          assignedTechnician: member ? { id: member.id, displayName: member.displayName, phone: member.phone } : self ? { id: me!.id, displayName: me!.displayName, phone: null } : null,
          id: input.id, code: 'Por enviar', clientId: input.clientId!, equipmentId: input.equipmentId ?? null, kind: input.kind ?? 'CORRECTIVE',
          source: 'DIRECT', shotraContractCode: null, title: input.title!, description: input.description ?? null,
          scheduledAt: input.scheduledAt ?? null, durationMinutes: input.durationMinutes ?? null, address: input.address ?? client?.address ?? null,
          // Igual que el servidor: sin punto propio y en la dirección del cliente, el del cliente.
          latitude: input.latitude ?? (input.address && input.address !== client?.address ? null : client?.latitude) ?? null,
          longitude: input.longitude ?? (input.address && input.address !== client?.address ? null : client?.longitude) ?? null,
          status: 'SCHEDULED', startedAt: null, completedAt: null, cancelledAt: null, cancelReason: null, checklist: {}, findings: null,
          recommendations: null, signedByName: null, signatureUrl: null, chargedAmount: null, currency: 'COP', createdAt: now,
        } as WorkOrder;
        const summary = { ...wo, client: client ? { id: client.id, name: client.name, phone: client.phone, address: client.address } : undefined,
          equipment: input.equipmentId ? { id: input.equipmentId, name: eqDetail?.name ?? eqList?.name ?? 'Equipo' } : null };
        const equipment = eqDetail ?? (eqList && eqType ? { ...eqList, type: eqType } : null);
        await this.offline.writeCache(`${this.base}/work-orders/${wo.id}`, {
          ...wo, client: client ?? { id: wo.clientId, name: 'Cliente' }, equipment, costs: [], evidence: [], commissionCharge: null,
          totals: { revenue: 0, costs: 0, commission: 0, profit: 0 },
        } as unknown as WorkOrderDetail);
        const at = wo.scheduledAt;
        await this.offline.addToLists('/work-orders', summary, (q) => {
          if (q.get('status') && q.get('status') !== 'SCHEDULED') return false;
          if (q.get('clientId') && q.get('clientId') !== wo.clientId) return false;
          if (q.get('equipmentId') && q.get('equipmentId') !== wo.equipmentId) return false;
          if (q.get('overdue')) return false;
          const who = q.get('assignee');
          if (who && who !== (input.assignedTechnicianId ?? (wo.unassigned ? UNASSIGNED : me?.id))) return false;
          if (q.get('from') || q.get('to')) return !!at && (!q.get('from') || at >= q.get('from')!) && (!q.get('to') || at < q.get('to')!);
          return !q.get('skip') || q.get('skip') === '0';
        }, (l, q) => {
          if (l.some((x: any) => x.id === wo.id)) return l;
          // La agenda va por fecha; las demás listas, la más nueva primero.
          return q.get('from') || q.get('to')
            ? [...l, summary].sort((a: any, b: any) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
            : [summary, ...l];
        });
        await this.offline.updateCache<ClientDetail>(`${this.base}/clients/${wo.clientId}`, (c) => ({ ...c, workOrders: [wo, ...c.workOrders] }));
        if (wo.equipmentId) await this.offline.updateCache<EquipmentDetail>(`${this.base}/equipment/${wo.equipmentId}`, (e) => ({ ...e, workOrders: [wo as any, ...e.workOrders] }));
        return wo;
      },
      undefined,
      { afterQueue: true },
    );
  }
  // ── Cambios de la orden: funcionan sin conexión (OfflineService) ──
  updateWorkOrder(id: string, data: WorkOrderInput) {
    return this.offline.mutate<WorkOrder>(
      { kind: 'update', label: 'Cambios de la orden', workOrderId: id, method: 'PATCH', url: `${this.base}/work-orders/${id}`, body: data },
      async () =>
        (await this.offline.patchWorkOrder(id, (wo) => {
          const { checklist, ...rest } = data as WorkOrderInput & { checklist?: Record<string, unknown> };
          Object.assign(wo, rest);
          if (checklist) wo.checklist = { ...wo.checklist, ...checklist };
        })) as WorkOrder,
    );
  }
  changeStatus(id: string, status: 'IN_PROGRESS' | 'ON_HOLD' | 'CANCELLED', reason?: string) {
    const at = new Date().toISOString();
    const label = { IN_PROGRESS: 'Iniciar la orden', ON_HOLD: 'Pausar la orden', CANCELLED: 'Cancelar la orden' }[status];
    return this.offline.mutate<WorkOrder>(
      { kind: 'status', label, workOrderId: id, method: 'POST', url: `${this.base}/work-orders/${id}/status`, body: { status, reason, at } },
      async () =>
        (await this.offline.patchWorkOrder(id, (wo) => {
          wo.status = status;
          if (status !== 'ON_HOLD') wo.unassigned = false;
          if (status === 'IN_PROGRESS' && !wo.startedAt) wo.startedAt = at;
          if (status === 'CANCELLED') Object.assign(wo, { cancelledAt: at, cancelReason: reason ?? null });
        })) as WorkOrder,
    );
  }
  complete(id: string, data: CompleteInput) {
    // La hora del cierre es la del teléfono (si se envía después, no cambia).
    const body = { ...data, completedAt: data.completedAt ?? new Date().toISOString() };
    return this.offline.mutate<WorkOrder>(
      { kind: 'complete', label: 'Terminar la orden', workOrderId: id, method: 'POST', url: `${this.base}/work-orders/${id}/complete`, body },
      async () =>
        (await this.offline.patchWorkOrder(id, (wo) => {
          Object.assign(wo, {
            status: 'COMPLETED',
            unassigned: false,
            completedAt: body.completedAt,
            startedAt: wo.startedAt ?? body.completedAt,
            checklist: { ...wo.checklist, ...(body.checklist ?? {}) },
            findings: body.findings ?? null,
            recommendations: body.recommendations ?? null,
            signedByName: body.signedByName ?? null,
            chargedAmount: body.chargedAmount,
          });
          if (wo.equipment) {
            if (body.equipmentStatus) wo.equipment.status = body.equipmentStatus;
            if (body.nextMaintenanceAt) wo.equipment.nextMaintenanceAt = body.nextMaintenanceAt;
          }
          // La comisión la calcula el servidor al recibir el cierre.
          if (wo.totals) wo.totals = { ...wo.totals, revenue: body.chargedAmount, profit: body.chargedAmount - wo.totals.costs - wo.totals.commission };
        })) as WorkOrder,
    );
  }
  addCost(id: string, data: CostInput) {
    const input = { ...data, id: data.id ?? newId() };
    const quantity = input.quantity ?? 1;
    const cost = { ...input, workOrderId: id, quantity, total: Math.round(quantity * input.unitCost * 100) / 100, createdAt: new Date().toISOString() } as unknown as WorkOrderCost;
    return this.offline.mutate<WorkOrderCost>(
      { kind: 'cost', label: `Costo: ${input.description}`, workOrderId: id, localId: input.id, method: 'POST', url: `${this.base}/work-orders/${id}/costs`, body: input },
      async () => {
        await this.offline.patchWorkOrder(id, (wo) => {
          if (wo.costs.some((c) => c.id === cost.id)) return;
          wo.costs = [...wo.costs, cost];
          if (wo.totals) wo.totals = { ...wo.totals, costs: wo.totals.costs + cost.total, profit: wo.totals.profit - cost.total };
        });
        return cost;
      },
    );
  }
  // Repuestos: el precio y las existencias cambian; nada de esto se guarda ni se envía después.
  partsAvailability() {
    return this.http.get<{ enabled: boolean }>(`${this.base}/parts/availability`);
  }
  searchParts(q: string, storeId?: string) {
    return this.http.get<PartResult[]>(`${this.base}/parts`, { params: { q, ...(storeId ? { storeId } : {}) } });
  }
  quoteParts(body: { storeId: string; items: PartLine[]; fulfillment?: string; deliveryZone?: string }) {
    return this.http.post<PartQuote>(`${this.base}/parts/quote`, body);
  }
  partOrders(id: string) {
    return this.http.get<PartOrder[]>(`${this.base}/work-orders/${id}/part-orders`);
  }
  orderParts(id: string, body: PartOrderInput) {
    return this.http.post<PartOrder>(`${this.base}/work-orders/${id}/part-orders`, body);
  }
  receivePart(id: string, partOrderId: string) {
    return this.http.post<PartOrder>(`${this.base}/work-orders/${id}/part-orders/${partOrderId}/received`, {});
  }
  // ── Cobro en línea (Mercado Pago): necesita señal, no pasa por la cola ──
  onlinePayments() {
    return this.http.get<OnlinePaymentsStatus>(`${this.base}/online-payments`);
  }
  connectOnlinePayments() {
    return this.http.post<{ url: string }>(`${this.base}/online-payments/connect`, { accept: true });
  }
  disconnectOnlinePayments() {
    return this.http.delete<OnlinePaymentsStatus>(`${this.base}/online-payments/connection`);
  }
  onlineCharge(workOrderId: string) {
    return this.http.get<{ charge: OnlineCharge | null }>(`${this.base}/work-orders/${workOrderId}/online-charge`);
  }
  createOnlineCharge(workOrderId: string) {
    return this.http.post<{ charge: OnlineCharge | null }>(`${this.base}/work-orders/${workOrderId}/online-charge`, {});
  }
  cancelOnlineCharge(workOrderId: string) {
    return this.http.delete<{ charge: OnlineCharge | null }>(`${this.base}/work-orders/${workOrderId}/online-charge`);
  }
  removeCost(id: string, costId: string) {
    const unpatch = () =>
      this.offline.patchWorkOrder(id, (wo) => {
        const c = wo.costs.find((x) => x.id === costId);
        if (!c) return;
        wo.costs = wo.costs.filter((x) => x.id !== costId);
        if (wo.totals) wo.totals = { ...wo.totals, costs: wo.totals.costs - c.total, profit: wo.totals.profit + c.total };
      });
    return from(
      (async () => {
        // Un costo que no ha salido del teléfono se quita de la cola.
        if (await this.offline.dropLocal(costId)) {
          await unpatch();
          return undefined as void;
        }
        await new Promise<void>((resolve, reject) =>
          this.offline
            .mutate<unknown>(
              { kind: 'cost-delete', label: 'Quitar un costo', workOrderId: id, method: 'DELETE', url: `${this.base}/work-orders/${id}/costs/${costId}` },
              async () => unpatch(),
            )
            .subscribe({ next: () => resolve(), error: reject }),
        );
      })(),
    );
  }

  // Evidencias y firma (multipart)
  /** Sube una foto con el UUID del teléfono: reintentarla no la duplica. */
  addEvidence(id: string, data: EvidenceInput, photo: Blob) {
    const fields: Record<string, string> = { id: data.id };
    if (data.stage) fields['stage'] = data.stage;
    if (data.checklistKey) fields['checklistKey'] = data.checklistKey;
    if (data.caption) fields['caption'] = data.caption;
    if (data.takenAt) fields['takenAt'] = data.takenAt;
    const blobKey = `ev-${data.id}`;
    return this.offline.mutate<WorkOrderEvidence>(
      { kind: 'evidence', label: 'Foto', workOrderId: id, localId: data.id, method: 'POST', url: `${this.base}/work-orders/${id}/evidence`,
        form: { fields, blobKey, fileName: `${data.id}.jpg` } },
      async () => {
        const ev: WorkOrderEvidence = {
          id: data.id, stage: data.stage ?? 'AFTER', url: this.offline.localUrl(blobKey), checklistKey: data.checklistKey ?? null,
          caption: data.caption ?? null, takenAt: data.takenAt ?? null, createdAt: new Date().toISOString(),
        };
        await this.offline.patchWorkOrder(id, (wo) => {
          wo.evidence = [...wo.evidence.filter((e) => e.id !== ev.id), ev];
        });
        return ev;
      },
      photo,
    );
  }
  removeEvidence(id: string, evidenceId: string) {
    const unpatch = () => this.offline.patchWorkOrder(id, (wo) => { wo.evidence = wo.evidence.filter((e) => e.id !== evidenceId); });
    return from(
      (async () => {
        // Una foto que no ha salido del teléfono se quita de la cola.
        if (await this.offline.dropLocal(evidenceId)) {
          await unpatch();
          return { deleted: true };
        }
        return new Promise<{ deleted: boolean }>((resolve, reject) =>
          this.offline
            .mutate<{ deleted: boolean }>(
              { kind: 'evidence-delete', label: 'Quitar una foto', workOrderId: id, method: 'DELETE', url: `${this.base}/work-orders/${id}/evidence/${evidenceId}` },
              async () => (await unpatch(), { deleted: true }),
            )
            .subscribe({ next: resolve, error: reject }),
        );
      })(),
    );
  }
  /** Lleva una foto de la orden terminada al portafolio de Shotra (necesita señal). */
  shareToShotra(id: string, evidenceId: string) {
    return this.http.post<{ shotraPortfolioAt: string }>(`${this.base}/work-orders/${id}/evidence/${evidenceId}/shotra-portfolio`, {});
  }
  setSignature(id: string, png: Blob) {
    const blobKey = `sig-${id}`;
    return this.offline.mutate<{ signatureUrl: string }>(
      { kind: 'signature', label: 'Firma del cliente', workOrderId: id, method: 'PUT', url: `${this.base}/work-orders/${id}/signature`,
        form: { fields: {}, blobKey, fileName: 'firma.png' } },
      async () => {
        const signatureUrl = this.offline.localUrl(blobKey);
        await this.offline.patchWorkOrder(id, (wo) => { wo.signatureUrl = signatureUrl; });
        return { signatureUrl };
      },
      png,
    );
  }

  // Cuentas de cobro (necesitan señal: el número lo da el servidor)
  issuer() {
    return this.http.get<CollectionIssuer>(`${this.base}/collection-accounts/issuer`);
  }
  saveIssuer(data: Record<string, unknown>) {
    return this.http.put<CollectionIssuer>(`${this.base}/collection-accounts/issuer`, data);
  }
  /** Firma del técnico para sus cuentas de cobro (PNG). */
  setIssuerSignature(png: Blob) {
    const form = new FormData();
    form.append('file', png, 'firma.png');
    return this.http.put<CollectionIssuer>(`${this.base}/collection-accounts/issuer/signature`, form);
  }
  removeIssuerSignature() {
    return this.http.delete<CollectionIssuer>(`${this.base}/collection-accounts/issuer/signature`);
  }
  collectionAccounts(q: { status?: CollectionAccountStatus; take?: number } = {}) {
    return this.http.get<CollectionAccountList>(`${this.base}/collection-accounts`, { params: params(q) });
  }
  issueCollectionAccount(workOrderId: string, data: { id: string; clientName: string; clientDocument?: string; concept: string; dueAt?: string }) {
    return this.http.post<CollectionAccount>(`${this.base}/work-orders/${workOrderId}/collection-account`, data);
  }
  collectionLink(id: string) {
    return this.http.post<CollectionAccount>(`${this.base}/collection-accounts/${id}/link`, {});
  }
  setCollectionPaid(id: string, paid: boolean) {
    return this.http.post<CollectionAccount>(`${this.base}/collection-accounts/${id}/paid`, { paid });
  }
  voidCollection(id: string, reason: string) {
    return this.http.post<CollectionAccount>(`${this.base}/collection-accounts/${id}/void`, { reason });
  }
  publicCollection(token: string) {
    return this.http.get<PublicCollectionAccount>(`${this.base}/public/collection-accounts/${encodeURIComponent(token)}`);
  }

  // Comisión de Magenta
  statement() {
    return this.http.get<Statement>(`${this.base}/commissions/statement`);
  }
}
