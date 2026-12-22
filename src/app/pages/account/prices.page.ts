import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe } from '../../core/format';
import { COST_KIND, entries } from '../../core/labels';
import { CostKind, CostPreset } from '../../core/models';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

/**
 * Mis precios: valores que el técnico usa a menudo (visita, mano de obra,
 * repuestos, desplazamiento). Al agregar un costo a una orden los elige con
 * un toque y los puede cambiar ahí; editar uno aquí no cambia las órdenes.
 */
@Component({
  selector: 'mg-prices',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CopPipe, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Mis precios</h1>
      </div>
      <p class="mg-muted" style="margin-top:0">Guarde lo que cobra o gasta a menudo. Al agregar un costo a una orden, lo elige con un toque y lo puede ajustar.</p>

      @if (editing() === null) {
        <button type="button" class="mg-btn mg-btn-block" (click)="startNew()"><i class="bi bi-plus-lg" aria-hidden="true"></i>Agregar un precio</button>
      } @else {
        <form class="mg-card mg-form" [formGroup]="form" (ngSubmit)="save()" novalidate>
          <h2 style="margin:0">{{ editing() ? 'Editar precio' : 'Nuevo precio' }}</h2>
          <div class="mg-seg" role="group" aria-label="Tipo de costo">
            @for (k of kinds; track k[0]) {
              <button type="button" [attr.aria-pressed]="form.value.kind === k[0]" (click)="form.patchValue({ kind: k[0] })">
                <i class="bi {{ k[1].icon }}" aria-hidden="true"></i> {{ k[1].label }}</button>
            }
          </div>
          <div class="mg-field">
            <label for="p-desc">Descripción</label>
            <input id="p-desc" class="mg-input" formControlName="description" maxlength="200" placeholder="Ej.: Visita técnica, Filtro de aire" />
          </div>
          <div class="mg-row">
            <div class="mg-field">
              <label for="p-qty">Cantidad</label>
              <input id="p-qty" class="mg-input" type="number" inputmode="decimal" min="0" step="any" formControlName="quantity" />
            </div>
            <div class="mg-field">
              <label for="p-unit">Valor unitario (COP)</label>
              <input id="p-unit" class="mg-input" type="number" inputmode="numeric" min="0" step="1" formControlName="unitCost" />
            </div>
          </div>
          <mg-error [message]="formError()" />
          <div class="mg-actions" style="margin-top:0">
            <button type="button" class="mg-btn mg-btn-ghost" (click)="cancel()">Cancelar</button>
            <button type="submit" class="mg-btn" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar precio' }}</button>
          </div>
        </form>
      }

      <mg-error [message]="error()" />
      @if (loading()) {
        <mg-loading />
      } @else if (!presets().length) {
        <div class="mg-empty">
          <i class="bi bi-tags" aria-hidden="true"></i>
          Todavía no tiene precios guardados.
          <p class="mg-small" style="margin-top:.5rem">Por ejemplo: "Visita técnica", "Filtro estándar" o "Desplazamiento en la ciudad".</p>
        </div>
      } @else {
        @for (g of groups(); track g.kind) {
          <div class="mg-section"><h2><i class="bi {{ kind[g.kind].icon }}" aria-hidden="true"></i> {{ kind[g.kind].label }}</h2></div>
          <ul class="mg-list">
            @for (p of g.items; track p.id) {
              <li class="mg-item">
                <span class="mg-item-body">
                  <span class="mg-item-title">{{ p.description }}</span>
                  <span class="mg-item-sub">{{ p.quantity === 1 ? '' : p.quantity + ' × ' }}{{ p.unitCost | cop }}</span>
                </span>
                @if (confirming() === p.id) {
                  <span class="mg-photo-btns">
                    <button type="button" class="mg-btn mg-btn-sm mg-btn-danger" [disabled]="busy()" (click)="remove(p)">Borrar</button>
                    <button type="button" class="mg-btn mg-btn-sm mg-btn-sec" (click)="confirming.set(null)">No</button>
                  </span>
                } @else {
                  <button type="button" class="mg-icon-btn" [attr.aria-label]="'Editar ' + p.description" (click)="edit(p)"><i class="bi bi-pencil" aria-hidden="true"></i></button>
                  <button type="button" class="mg-icon-btn" [attr.aria-label]="'Borrar ' + p.description" (click)="confirming.set(p.id)"><i class="bi bi-trash" aria-hidden="true"></i></button>
                }
              </li>
            }
          </ul>
        }
      }
    </div>
  `,
})
export class PricesPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private fb = inject(FormBuilder);

  readonly kinds = entries(COST_KIND);
  readonly kind = COST_KIND;
  readonly presets = signal<CostPreset[]>([]);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly formError = signal<string | null>(null);
  /** null: sin formulario; '': uno nuevo; id: editando ese. */
  readonly editing = signal<string | null>(null);
  readonly confirming = signal<string | null>(null);

  readonly form = this.fb.group({
    kind: ['LABOR' as CostKind],
    description: ['', [Validators.required, Validators.maxLength(200)]],
    quantity: [1 as number | null, [Validators.required, Validators.min(0.001)]],
    unitCost: [null as number | null, [Validators.required, Validators.min(0)]],
  });

  readonly groups = computed(() =>
    this.kinds
      .map(([kind]) => ({ kind, items: this.presets().filter((p) => p.kind === kind) }))
      .filter((g) => g.items.length),
  );

  async ngOnInit() {
    try {
      this.presets.set(await firstValueFrom(this.api.costPresets()));
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar sus precios.'));
    } finally {
      this.loading.set(false);
    }
  }

  startNew() {
    this.form.reset({ kind: 'LABOR', description: '', quantity: 1, unitCost: null });
    this.formError.set(null);
    this.editing.set('');
  }

  edit(p: CostPreset) {
    this.form.reset({ kind: p.kind, description: p.description, quantity: p.quantity, unitCost: p.unitCost });
    this.formError.set(null);
    this.editing.set(p.id);
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  cancel() {
    this.editing.set(null);
    this.formError.set(null);
  }

  async save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.formError.set('Escriba la descripción, la cantidad y el valor.');
      return;
    }
    const v = this.form.getRawValue();
    const data = { kind: v.kind!, description: v.description!.trim(), quantity: Number(v.quantity), unitCost: Math.round(Number(v.unitCost) * 100) / 100 };
    this.busy.set(true);
    this.formError.set(null);
    try {
      const id = this.editing();
      if (id) {
        const saved = await firstValueFrom(this.api.updateCostPreset(id, data));
        this.presets.update((list) => list.map((p) => (p.id === id ? saved : p)));
      } else {
        const saved = await firstValueFrom(this.api.createCostPreset(data));
        this.presets.update((list) => [...list, saved].sort((a, b) => a.description.localeCompare(b.description)));
      }
      this.editing.set(null);
      this.notice.done('Guardamos el precio.');
    } catch (err) {
      this.formError.set(errorMessage(err, 'No se pudo guardar el precio.'));
    } finally {
      this.busy.set(false);
    }
  }

  async remove(p: CostPreset) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.deleteCostPreset(p.id));
      this.presets.update((list) => list.filter((x) => x.id !== p.id));
      if (this.editing() === p.id) this.editing.set(null);
      this.notice.done('Precio borrado.');
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo borrar el precio.'));
    } finally {
      this.busy.set(false);
      this.confirming.set(null);
    }
  }
}
