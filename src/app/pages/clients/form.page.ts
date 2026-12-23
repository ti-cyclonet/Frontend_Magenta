import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService, ClientInput } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { newId } from '../../core/format';
import { GeoPoint, pointOf } from '../../core/map';
import { safeReturn } from '../../core/nav';
import { LocationFieldComponent } from '../../shared/location-field.component';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

@Component({
  selector: 'mg-client-form',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ErrorComponent, LoadingComponent, LocationFieldComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" [routerLink]="id ? ['/clientes', id] : '/clientes'" aria-label="Volver"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>{{ id ? 'Editar cliente' : 'Nuevo cliente' }}</h1>
      </div>
      @if (loading()) {
        <mg-loading />
      } @else {
        <form class="mg-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <div class="mg-field">
            <label for="name">Nombre o razón social</label>
            <input id="name" class="mg-input" formControlName="name" maxlength="160" autocomplete="off" />
          </div>
          <div class="mg-row">
            <div class="mg-field">
              <label for="phone">Teléfono</label>
              <input id="phone" class="mg-input" type="tel" inputmode="tel" formControlName="phone" maxlength="30" />
            </div>
            <div class="mg-field">
              <label for="documentId">Cédula o NIT <span class="mg-muted">(opcional)</span></label>
              <input id="documentId" class="mg-input" formControlName="documentId" maxlength="30" />
            </div>
          </div>
          <div class="mg-field">
            <label for="address">Dirección</label>
            <input id="address" class="mg-input" formControlName="address" maxlength="240" />
          </div>
          <div class="mg-row">
            <div class="mg-field">
              <label for="city">Ciudad</label>
              <input id="city" class="mg-input" formControlName="city" maxlength="80" />
            </div>
            <div class="mg-field">
              <label for="email">Correo <span class="mg-muted">(opcional)</span></label>
              <input id="email" class="mg-input" type="email" inputmode="email" autocapitalize="off" formControlName="email" maxlength="160" />
            </div>
          </div>
          <mg-location-field [(value)]="point" hint="Con ella, las órdenes de este cliente salen en el mapa del día. Si cambia la dirección, revísela." />
          <div class="mg-field">
            <label for="notes">Notas <span class="mg-muted">(opcional)</span></label>
            <textarea id="notes" class="mg-textarea" formControlName="notes" maxlength="2000"
                      placeholder="Horario de atención, a quién buscar, cómo entrar…"></textarea>
          </div>
          <mg-error [message]="error()" />
          <button class="mg-btn mg-btn-block" type="submit" [disabled]="busy()">
            {{ busy() ? 'Guardando…' : id ? 'Guardar cambios' : 'Guardar cliente' }}
          </button>
        </form>
      }
    </div>
  `,
})
export class ClientFormPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  @Input() id?: string;
  @Input() volver?: string;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(160)]],
    phone: [''],
    documentId: [''],
    address: [''],
    city: [''],
    email: ['', Validators.email],
    notes: [''],
  });
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  private readonly newId = newId();
  point: GeoPoint | null = null;

  async ngOnInit() {
    if (!this.id) return;
    this.loading.set(true);
    try {
      const c = await firstValueFrom(this.api.client(this.id));
      this.form.patchValue({
        name: c.name,
        phone: c.phone ?? '',
        documentId: c.documentId ?? '',
        address: c.address ?? '',
        city: c.city ?? '',
        email: c.email ?? '',
        notes: c.notes ?? '',
      });
      this.point = pointOf(c);
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar el cliente.'));
    } finally {
      this.loading.set(false);
    }
  }

  async save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(this.form.controls.name.invalid ? 'Escriba el nombre del cliente.' : 'Revise el correo.');
      return;
    }
    const v = this.form.getRawValue();
    // En la edición, un campo vacío se envía como null para borrarlo.
    const opt = (s: string) => (s.trim() ? s.trim() : this.id ? null : undefined);
    const data: ClientInput = {
      name: v.name.trim(),
      phone: opt(v.phone),
      documentId: opt(v.documentId),
      address: opt(v.address),
      city: opt(v.city),
      email: opt(v.email),
      notes: opt(v.notes),
      latitude: this.point?.lat ?? (this.id ? null : undefined),
      longitude: this.point?.lng ?? (this.id ? null : undefined),
    };
    this.busy.set(true);
    this.error.set(null);
    try {
      if (this.id) {
        await firstValueFrom(this.api.updateClient(this.id, data));
        await this.router.navigateByUrl(safeReturn(this.volver) ?? `/clientes/${this.id}`);
        this.notice.done('Guardamos los cambios.');
      } else {
        const c = await firstValueFrom(this.api.createClient({ ...data, id: this.newId }));
        const back = safeReturn(this.volver);
        if (back) {
          const url = this.router.parseUrl(back);
          url.queryParams = { ...url.queryParams, cliente: c.id };
          await this.router.navigateByUrl(url, { replaceUrl: true });
        } else {
          await this.router.navigate(['/clientes', c.id], { replaceUrl: true });
        }
        this.notice.done('Cliente creado.');
      }
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
