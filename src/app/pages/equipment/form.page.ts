import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, EquipmentInput } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { BiPipe, dateInputToIso, isoToDateInput, newId } from '../../core/format';
import { EQUIPMENT_STATUS, entries } from '../../core/labels';
import { Client, EquipmentStatus, EquipmentType, FieldDef } from '../../core/models';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

const safeReturn = (v?: string) => (v && v.startsWith('/') && !v.startsWith('//') ? v : null);

/**
 * Alta y edición de un equipo. Los campos extra salen del tipo de equipo
 * (fields): el backend valida los mismos tipos (número, opción, fecha, texto).
 */
@Component({
  selector: 'mg-equipment-form',
  standalone: true,
  imports: [FormsModule, RouterLink, BiPipe, ErrorComponent, LoadingComponent],
  templateUrl: './form.page.html',
})
export class EquipmentFormPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);

  @Input() id?: string;
  @Input() cliente?: string;
  @Input() volver?: string;

  readonly statuses = entries(EQUIPMENT_STATUS);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly clients = signal<Client[]>([]);
  readonly types = signal<EquipmentType[]>([]);
  readonly typeId = signal('');
  readonly fields = computed<FieldDef[]>(() => this.types().find((t) => t.id === this.typeId())?.fields ?? []);
  readonly clientName = signal('');

  clientId = '';
  name = '';
  brand = '';
  model = '';
  serial = '';
  location = '';
  installedAt = '';
  nextMaintenanceAt = '';
  status: EquipmentStatus = 'OPERATIVE';
  attributes: Record<string, unknown> = {};
  private readonly newId = newId();

  async ngOnInit() {
    try {
      const [types, clients] = await Promise.all([
        firstValueFrom(this.api.equipmentTypes()),
        this.id ? Promise.resolve([] as Client[]) : firstValueFrom(this.api.clients({ take: 200 })),
      ]);
      this.types.set(types);
      this.clients.set(clients);
      if (this.id) {
        const e = await firstValueFrom(this.api.equipment(this.id));
        this.clientId = e.clientId;
        this.clientName.set(e.client.name);
        this.typeId.set(e.typeId);
        this.name = e.name;
        this.brand = e.brand ?? '';
        this.model = e.model ?? '';
        this.serial = e.serial ?? '';
        this.location = e.location ?? '';
        this.installedAt = isoToDateInput(e.installedAt);
        this.nextMaintenanceAt = isoToDateInput(e.nextMaintenanceAt);
        this.status = e.status;
        this.attributes = { ...(e.attributes ?? {}) };
        for (const f of e.type.fields ?? []) {
          if (f.type === 'date' && typeof this.attributes[f.key] === 'string') {
            this.attributes[f.key] = isoToDateInput(this.attributes[f.key] as string) || this.attributes[f.key];
          }
        }
      } else if (this.cliente && clients.some((c) => c.id === this.cliente)) {
        this.clientId = this.cliente;
      }
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar los datos.'));
    } finally {
      this.loading.set(false);
    }
  }

  selectType(id: string) {
    if (id === this.typeId()) return;
    this.typeId.set(id);
    // Los atributos son del tipo: al cambiarlo se conservan solo los que existen en el nuevo.
    const keys = new Set(this.fields().map((f) => f.key));
    this.attributes = Object.fromEntries(Object.entries(this.attributes).filter(([k]) => keys.has(k)));
  }

  /** Atributos en el formato que valida el backend (número, fecha ISO, texto). */
  private cleanAttributes(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const f of this.fields()) {
      const v = this.attributes[f.key];
      if (v === undefined || v === null || String(v).trim() === '') continue;
      if (f.type === 'number') out[f.key] = Number(v);
      else if (f.type === 'date') out[f.key] = dateInputToIso(String(v));
      else out[f.key] = typeof v === 'string' ? v.trim() : v;
    }
    return out;
  }

  async save() {
    if (!this.id && !this.clientId) return this.error.set('Elija el cliente.');
    if (!this.typeId()) return this.error.set('Elija el tipo de equipo.');
    if (this.name.trim().length < 2) return this.error.set('Escriba un nombre para reconocer el equipo, por ejemplo "Aire de la sala".');
    const bad = this.fields().find((f) => f.type === 'number' && this.attributes[f.key] !== '' && this.attributes[f.key] != null && Number.isNaN(Number(this.attributes[f.key])));
    if (bad) return this.error.set(`${bad.label} debe ser un número.`);

    const opt = (s: string) => (s.trim() ? s.trim() : this.id ? null : undefined);
    const data: EquipmentInput = {
      typeId: this.typeId(),
      name: this.name.trim(),
      brand: opt(this.brand),
      model: opt(this.model),
      serial: opt(this.serial),
      location: opt(this.location),
      attributes: this.cleanAttributes(),
      installedAt: this.installedAt ? dateInputToIso(this.installedAt) : this.id ? null : undefined,
      nextMaintenanceAt: this.nextMaintenanceAt ? dateInputToIso(this.nextMaintenanceAt) : this.id ? null : undefined,
      status: this.status,
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (this.id) {
        await firstValueFrom(this.api.updateEquipment(this.id, data));
        await this.router.navigate(['/equipos', this.id]);
        this.notice.done('Guardamos los cambios.');
      } else {
        const e = await firstValueFrom(this.api.createEquipment({ ...data, id: this.newId, clientId: this.clientId }));
        const back = safeReturn(this.volver);
        if (back) {
          const url = this.router.parseUrl(back);
          url.queryParams = { ...url.queryParams, equipo: e.id };
          await this.router.navigateByUrl(url, { replaceUrl: true });
        } else {
          await this.router.navigate(['/equipos', e.id], { replaceUrl: true });
        }
        this.notice.done('Equipo creado.');
      }
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
