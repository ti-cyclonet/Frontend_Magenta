import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  Client, ClientDetail, CostKind, Equipment, EquipmentDetail, EquipmentStatus, EquipmentType, MonthSummary,
  EvidenceStage, Statement, Technician, WorkOrder, WorkOrderCost, WorkOrderDetail, WorkOrderEvidence, WorkOrderKind,
  WorkOrderStatus, PublicReport,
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
  checklist?: Record<string, unknown>;
  findings?: string;
  recommendations?: string;
}

export interface CompleteInput {
  chargedAmount: number;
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
  private base = environment.apiUrl;

  // Perfil
  me(): Observable<Technician> {
    return this.http.get<Technician>(`${this.base}/technicians/me`);
  }
  updateMe(data: { displayName?: string; phone?: string | null; city?: string | null }) {
    return this.http.patch<Technician>(`${this.base}/technicians/me`, data);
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

  // Clientes
  clients(q: { q?: string; includeArchived?: boolean; take?: number } = {}) {
    return this.http.get<Client[]>(`${this.base}/clients`, { params: params(q) });
  }
  client(id: string) {
    return this.http.get<ClientDetail>(`${this.base}/clients/${id}`);
  }
  createClient(data: ClientInput) {
    return this.http.post<Client>(`${this.base}/clients`, data);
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
  createEquipment(data: EquipmentInput) {
    return this.http.post<Equipment>(`${this.base}/equipment`, data);
  }
  updateEquipment(id: string, data: EquipmentInput & { archived?: boolean }) {
    return this.http.patch<Equipment>(`${this.base}/equipment/${id}`, data);
  }
  archiveEquipment(id: string) {
    return this.http.delete<Equipment>(`${this.base}/equipment/${id}`);
  }

  // Órdenes de trabajo
  workOrders(q: { status?: WorkOrderStatus; clientId?: string; equipmentId?: string; from?: string; to?: string; take?: number; skip?: number } = {}) {
    return this.http.get<WorkOrder[]>(`${this.base}/work-orders`, { params: params(q) });
  }
  summary(period: string) {
    return this.http.get<MonthSummary>(`${this.base}/work-orders/summary`, { params: params({ period }) });
  }
  workOrder(id: string) {
    return this.http.get<WorkOrderDetail>(`${this.base}/work-orders/${id}`);
  }
  createWorkOrder(data: WorkOrderInput) {
    return this.http.post<WorkOrder>(`${this.base}/work-orders`, data);
  }
  updateWorkOrder(id: string, data: WorkOrderInput) {
    return this.http.patch<WorkOrder>(`${this.base}/work-orders/${id}`, data);
  }
  changeStatus(id: string, status: 'IN_PROGRESS' | 'ON_HOLD' | 'CANCELLED', reason?: string) {
    return this.http.post<WorkOrder>(`${this.base}/work-orders/${id}/status`, { status, reason });
  }
  complete(id: string, data: CompleteInput) {
    return this.http.post<WorkOrder>(`${this.base}/work-orders/${id}/complete`, data);
  }
  addCost(id: string, data: CostInput) {
    return this.http.post<WorkOrderCost>(`${this.base}/work-orders/${id}/costs`, data);
  }
  removeCost(id: string, costId: string) {
    return this.http.delete<void>(`${this.base}/work-orders/${id}/costs/${costId}`);
  }

  // Evidencias y firma (multipart)
  /** Sube una foto con el UUID del teléfono: reintentarla no la duplica. */
  addEvidence(id: string, data: EvidenceInput, photo: Blob) {
    const form = new FormData();
    form.append('id', data.id);
    if (data.stage) form.append('stage', data.stage);
    if (data.checklistKey) form.append('checklistKey', data.checklistKey);
    if (data.caption) form.append('caption', data.caption);
    if (data.takenAt) form.append('takenAt', data.takenAt);
    form.append('file', photo, `${data.id}.jpg`);
    return this.http.post<WorkOrderEvidence>(`${this.base}/work-orders/${id}/evidence`, form);
  }
  removeEvidence(id: string, evidenceId: string) {
    return this.http.delete<{ deleted: boolean }>(`${this.base}/work-orders/${id}/evidence/${evidenceId}`);
  }
  setSignature(id: string, png: Blob) {
    const form = new FormData();
    form.append('file', png, 'firma.png');
    return this.http.put<{ signatureUrl: string }>(`${this.base}/work-orders/${id}/signature`, form);
  }

  // Comisión de Magenta
  statement() {
    return this.http.get<Statement>(`${this.base}/commissions/statement`);
  }
}
