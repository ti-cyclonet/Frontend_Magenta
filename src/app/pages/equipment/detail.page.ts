import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { BiPipe, FechaPipe } from '../../core/format';
import { EQUIPMENT_STATUS, WORK_ORDER_KIND, WORK_ORDER_STATUS } from '../../core/labels';
import { EquipmentDetail } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';
import { MaintenancePlanComponent } from '../../shared/maintenance-plan.component';

/** Hoja de vida del equipo: datos, campos de su tipo y la historia de trabajos. */
@Component({
  selector: 'mg-equipment-detail',
  standalone: true,
  imports: [RouterLink, BiPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent, MaintenancePlanComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/equipos" aria-label="Volver a los equipos"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>{{ eq()?.name ?? 'Equipo' }}</h1>
        @if (eq() && !eq()!.archivedAt) {
          <a class="mg-icon-btn" [routerLink]="['/equipos', id, 'editar']" aria-label="Editar el equipo"><i class="bi bi-pencil" aria-hidden="true"></i></a>
        }
      </div>
      <mg-error [message]="error()" />

      @if (eq(); as e) {
        @if (e.archivedAt) {
          <div class="mg-alert mg-alert-warn"><i class="bi bi-archive" aria-hidden="true"></i><span>Este equipo está archivado.</span></div>
        }
        <div class="mg-card">
          <div class="mg-actions" style="margin:0 0 .75rem">
            <span class="mg-badge mg-badge-azul"><i class="bi {{ e.type.icon | bi }}" aria-hidden="true"></i>{{ e.type.name }}</span>
            <mg-badge [tone]="status[e.status]" />
          </div>
          <dl class="mg-dl">
            <dt>Cliente</dt><dd><a [routerLink]="['/clientes', e.client.id]">{{ e.client.name }}</a></dd>
            @if (e.location) { <dt>Ubicación</dt><dd>{{ e.location }}</dd> }
            @if (e.brand || e.model) { <dt>Marca y modelo</dt><dd>{{ e.brand }} {{ e.model }}</dd> }
            @if (e.serial) { <dt>Serial</dt><dd>{{ e.serial }}</dd> }
            @for (a of attributes(); track a.label) { <dt>{{ a.label }}</dt><dd>{{ a.value }}</dd> }
            @if (e.installedAt) { <dt>Instalado</dt><dd>{{ e.installedAt | fecha }}</dd> }
            <dt>Último mantenimiento</dt><dd>{{ e.lastMaintenanceAt | fecha }}</dd>
            <dt>Próximo mantenimiento</dt>
            <dd>{{ e.nextMaintenanceAt | fecha }}@if (overdue()) { <strong class="mg-error-text"> · vencido</strong> }</dd>
          </dl>
        </div>

        @if (!e.archivedAt) {
          <a class="mg-btn mg-btn-block" routerLink="/ordenes/nueva" [queryParams]="{ cliente: e.client.id, equipo: e.id }">
            <i class="bi bi-clipboard-plus" aria-hidden="true"></i>Nueva orden para este equipo</a>
        }

        @if (!e.archivedAt) {
          <mg-maintenance-plan [equipmentId]="e.id" [equipmentName]="e.name" [plan]="e.maintenancePlan"
                               [suggestedDate]="e.nextMaintenanceAt" (changed)="ngOnInit()" />
        }

        <div class="mg-section"><h2>Historia de trabajos</h2></div>
        @if (e.workOrders.length) {
          <ul class="mg-list">
            @for (wo of e.workOrders; track wo.id) {
              <li>
                <a class="mg-item" [routerLink]="['/ordenes', wo.id]">
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ wo.title }}</span>
                    <span class="mg-item-sub">{{ wo.code }} · {{ kind[wo.kind] }} · {{ (wo.completedAt || wo.scheduledAt) | fecha }}</span>
                    @if (wo.findings) { <span class="mg-item-sub">{{ wo.findings }}</span> }
                  </span>
                  <mg-badge [tone]="woStatus[wo.status]" />
                </a>
              </li>
            }
          </ul>
        } @else {
          <p class="mg-muted mg-small">Este equipo todavía no tiene trabajos registrados.</p>
        }

        @if (!e.archivedAt) {
          <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" style="margin-top:1.5rem" [disabled]="busy()" (click)="archive()">
            <i class="bi bi-archive" aria-hidden="true"></i>Archivar equipo</button>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class EquipmentDetailPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);

  @Input() id!: string;

  readonly status = EQUIPMENT_STATUS;
  readonly woStatus = WORK_ORDER_STATUS;
  readonly kind = WORK_ORDER_KIND;
  readonly eq = signal<EquipmentDetail | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly attributes = computed(() => {
    const e = this.eq();
    if (!e) return [];
    const fmt = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium' });
    return (e.type.fields ?? [])
      .filter((f) => e.attributes?.[f.key] !== undefined && e.attributes[f.key] !== null && e.attributes[f.key] !== '')
      .map((f) => {
        const v = e.attributes[f.key];
        const text = f.type === 'date' ? fmt.format(new Date(String(v))) : String(v);
        return { label: f.label, value: f.unit ? `${text} ${f.unit}` : text };
      });
  });
  readonly overdue = computed(() => {
    const next = this.eq()?.nextMaintenanceAt;
    return !!next && new Date(next).getTime() < Date.now();
  });

  ngOnInit() {
    this.api.equipment(this.id).subscribe({
      next: (e) => {
        this.eq.set(e);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(errorMessage(err, 'No pudimos cargar el equipo.'));
        this.loading.set(false);
      },
    });
  }

  async archive() {
    if (!(await this.notice.confirm({ title: '¿Desea archivar este equipo?', text: 'Su historia de trabajos se conserva.', ok: 'Sí, archivar' }))) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.archiveEquipment(this.id));
      await this.router.navigate(['/equipos']);
      this.notice.done('Equipo archivado.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
