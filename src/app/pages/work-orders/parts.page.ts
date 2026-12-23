import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, newId } from '../../core/format';
import { PartLine, PartPlan, PartQuote, PartResult } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { ProfileStore } from '../../core/profile.store';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

type Line = Pick<PartLine, 'itemType' | 'itemId'>;

/**
 * Comprar un repuesto desde la orden a un almacén que usa InOut: buscar, elegir
 * y confirmar. El precio y las existencias los pone el almacén en cada cambio;
 * por eso no funciona sin señal ni queda en la cola de envíos.
 */
@Component({
  selector: 'mg-parts',
  standalone: true,
  imports: [FormsModule, RouterLink, CopPipe, FechaPipe, ErrorComponent, LoadingComponent],
  templateUrl: './parts.page.html',
  styles: [`
    .part { flex-wrap: wrap; }
    .part img { width: 64px; height: 64px; object-fit: cover; border-radius: 12px; flex-shrink: 0; }
    .part .mg-item-title { white-space: normal; }
    .qty { display: inline-flex; align-items: center; gap: .25rem; }
    .qty strong { min-width: 1.75rem; text-align: center; }
    .plans { border: 0; margin: 0; padding: 0; min-width: 0; display: grid; gap: .5rem; }
  `],
})
export class PartsPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private profile = inject(ProfileStore);
  private router = inject(Router);

  @Input() id!: string;

  readonly planText: Record<PartPlan, string> = {
    CONTRA_ENTREGA: 'Al recibirlo',
    CONTADO: 'Por adelantado',
    MITAD_MITAD: 'Una parte ahora y el resto al recibirlo',
  };

  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly results = signal<PartResult[] | null>(null);
  readonly quote = signal<PartQuote | null>(null);
  readonly checkout = signal(false);
  /** Buscando otro artículo del mismo almacén. */
  readonly adding = signal(false);
  readonly jobAddress = signal<string | null>(null);
  /** undefined = todavía no se sabe. */
  readonly city = signal<string | null | undefined>(undefined);

  q = '';
  private lines: PartLine[] = [];
  private storeId = '';
  /** El mismo id en cada intento: reintentar no pide dos veces. */
  private orderId = newId();

  fulfillment: 'PICKUP' | 'DELIVERY' | '' = '';
  zone = '';
  toJobSite = false;
  address = '';
  plan: PartPlan | '' = '';
  name = '';
  phone = '';
  notes = '';
  terms = false;
  habeas = false;

  ngOnInit() {
    this.api.workOrder(this.id).subscribe({
      next: (wo) => {
        if (wo.status === 'COMPLETED' || wo.status === 'CANCELLED') void this.router.navigate(['/ordenes', this.id], { replaceUrl: true });
        this.jobAddress.set(wo.address);
      },
      error: (err) => this.error.set(errorMessage(err, 'No pudimos cargar la orden.')),
    });
    void this.profile.load().then((t) => {
      this.city.set(t?.city || null);
      this.name ||= t?.displayName ?? '';
      this.phone ||= t?.phone ?? '';
    });
    this.api.issuer().subscribe({ next: (i) => (this.address ||= i.billingAddress ?? ''), error: () => undefined });
  }

  back() {
    this.error.set(null);
    if (this.checkout()) {
      // Vuelve a los resultados: el pedido se arma de nuevo.
      this.checkout.set(false);
      this.lines = [];
      this.quote.set(null);
      if (this.addedHere) this.results.set(null);
      this.addedHere = false;
    } else {
      this.adding.set(false);
      this.checkout.set(true);
    }
  }
  private addedHere = false;

  async search() {
    const q = this.q.trim();
    if (q.length < 2 && !this.adding()) {
      this.error.set('Escriba qué repuesto busca.');
      return;
    }
    await this.run(async () => this.results.set(await firstValueFrom(this.api.searchParts(q, this.adding() ? this.storeId : undefined))));
  }

  async choose(r: PartResult) {
    const before = this.lines;
    this.storeId = r.store.id;
    this.lines = this.adding()
      ? [...before.filter((l) => !same(l, r)), { itemType: r.itemType, itemId: r.itemId, quantity: (before.find((l) => same(l, r))?.quantity ?? 0) + 1 }]
      : [{ itemType: r.itemType, itemId: r.itemId, quantity: 1 }];
    if (await this.refresh()) {
      this.addedHere = this.adding();
      this.adding.set(false);
      this.checkout.set(true);
      // Cada almacén tiene sus términos: se aceptan en cada pedido.
      if (!this.addedHere) this.terms = this.habeas = false;
      window.scrollTo({ top: 0 });
    } else this.lines = before;
  }

  addAnother() {
    this.q = '';
    this.adding.set(true);
    this.checkout.set(false);
    void this.search();
  }

  async setQty(item: Line, quantity: number) {
    const before = this.lines;
    this.lines = quantity > 0 ? before.map((l) => (same(l, item) ? { ...l, quantity } : l)) : before.filter((l) => !same(l, item));
    if (!this.lines.length) return this.back();
    if (!(await this.refresh())) this.lines = before;
  }

  async setFulfillment(value: 'PICKUP' | 'DELIVERY') {
    this.fulfillment = value;
    if (value === 'PICKUP') this.toJobSite = false;
    await this.refresh();
  }

  /** Precio, entrega y formas de pago según lo elegido, siempre del almacén. */
  refresh(): Promise<boolean> {
    return this.run(() => this.requote());
  }

  private async requote() {
    const ask = () => firstValueFrom(this.api.quoteParts({
      storeId: this.storeId, items: this.lines, fulfillment: this.fulfillment || undefined,
      deliveryZone: this.fulfillment === 'DELIVERY' && this.zone ? this.zone : undefined,
    }));
    let quote = await ask();
    const { pickupEnabled, deliveryEnabled, zones, otherZones } = quote.delivery;
    const offered = this.fulfillment === 'PICKUP' ? pickupEnabled : this.fulfillment === 'DELIVERY' ? deliveryEnabled : false;
    const zoneOk = !this.zone || zones.some((z) => z.name === this.zone) || (this.zone === '__other__' && otherZones);
    if (!offered || !zoneOk) {
      // Otro almacén: se empieza por lo que ofrece.
      if (!zoneOk) this.zone = '';
      if (!offered) this.fulfillment = pickupEnabled ? 'PICKUP' : deliveryEnabled ? 'DELIVERY' : '';
      if (this.fulfillment) quote = await ask();
    }
    this.quote.set(quote);
    if (!quote.plans.some((p) => p.plan === this.plan)) this.plan = quote.plans.length === 1 ? quote.plans[0].plan : '';
  }

  private missing(q: PartQuote): string | null {
    if (q.items.some((i) => i.short)) return 'Baje la cantidad: el almacén no tiene tantos.';
    if (!this.fulfillment) return 'Elija cómo recibe el repuesto.';
    if (this.fulfillment === 'DELIVERY' && q.deliveryFee === null) return 'Elija la zona de entrega.';
    if (this.fulfillment === 'DELIVERY' && !this.toJobSite && this.address.trim().length < 5) return 'Escriba su dirección de entrega.';
    if (!this.plan) return 'Elija cómo le paga al almacén.';
    if (this.name.trim().length < 2) return 'Escriba su nombre.';
    if (this.phone.replace(/\D/g, '').length < 7) return 'Escriba su celular.';
    if (!this.terms || !this.habeas) return 'Acepte los términos del almacén y autorice el uso de sus datos.';
    return null;
  }

  async order() {
    const quote = this.quote();
    if (!quote || this.busy()) return;
    const missing = this.missing(quote);
    if (missing) {
      this.error.set(missing);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const saved = await firstValueFrom(this.api.orderParts(this.id, {
        id: this.orderId, storeId: this.storeId, items: this.lines, fulfillment: this.fulfillment as 'PICKUP' | 'DELIVERY',
        deliveryZone: this.fulfillment === 'DELIVERY' && this.zone ? this.zone : undefined,
        address: this.fulfillment === 'DELIVERY' && !this.toJobSite ? this.address.trim() : undefined,
        toJobSite: this.fulfillment === 'DELIVERY' && this.toJobSite,
        paymentPlan: this.plan as PartPlan, expectedTotal: quote.total, name: this.name.trim(), phone: this.phone.trim(),
        notes: this.notes.trim() || undefined, acceptTerms: true, acceptHabeasData: true,
        termsVersion: quote.legal.terms, habeasDataVersion: quote.legal.habeasData,
      }));
      await this.router.navigate(['/ordenes', this.id], { replaceUrl: true });
      this.notice.done(saved.status === 'SENDING' ? 'Estamos confirmando el pedido con el almacén.' : `Pedido hecho a ${saved.storeName}.`);
    } catch (err) {
      const message = errorMessage(err);
      // El almacén respondió que no (precio, existencias, horario): se muestra lo que hay ahora.
      if (err instanceof HttpErrorResponse && err.status === 409) await this.requote().catch(() => undefined);
      this.error.set(message);
    } finally {
      this.busy.set(false);
    }
  }

  private async run(action: () => Promise<unknown>): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
      return true;
    } catch (err) {
      this.error.set(errorMessage(err));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}

const same = (a: Line, b: Line) => a.itemType === b.itemType && a.itemId === b.itemId;
