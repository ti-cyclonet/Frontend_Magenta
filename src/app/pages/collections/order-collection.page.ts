import { Component, Input, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { CopPipe, FechaPipe, dateInputToIso, formatMoney, newId, whatsappLink } from '../../core/format';
import { collectionTone } from '../../core/labels';
import { CollectionAccount, CollectionIssuer, WorkOrderDetail } from '../../core/models';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../../shared/ui';

/** Cuenta de cobro de una orden terminada: hacerla, enviarla, marcarla pagada o anularla. */
@Component({
  selector: 'mg-order-collection',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CopPipe, FechaPipe, BadgeComponent, ErrorComponent, LoadingComponent],
  templateUrl: './order-collection.page.html',
})
export class OrderCollectionPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private fb = inject(FormBuilder);

  @Input() id!: string;

  readonly tone = collectionTone;
  readonly wo = signal<WorkOrderDetail | null>(null);
  readonly issuer = signal<CollectionIssuer | null>(null);
  readonly account = signal<CollectionAccount | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly copied = signal(false);
  readonly manualUrl = signal<string | null>(null);
  readonly voiding = signal(false);
  readonly canIssue = computed(() => this.wo()?.status === 'COMPLETED' && (this.wo()?.chargedAmount ?? 0) > 0);
  private newAccountId = newId();

  readonly form = this.fb.nonNullable.group({
    clientName: ['', [Validators.required, Validators.minLength(2)]],
    clientDocument: [''],
    concept: ['', [Validators.required, Validators.minLength(3)]],
    dueAt: [''],
  });
  readonly voidReason = this.fb.nonNullable.control('');

  async ngOnInit() {
    try {
      const [wo, issuer] = await Promise.all([firstValueFrom(this.api.workOrder(this.id)), firstValueFrom(this.api.issuer())]);
      this.wo.set(wo);
      this.issuer.set(issuer);
      this.account.set(wo.collectionAccounts?.[0] ?? null);
      this.form.patchValue({
        clientName: wo.client.name,
        clientDocument: wo.client.documentId ?? '',
        concept: `${wo.title}${wo.equipment ? ` (${wo.equipment.name})` : ''}. Orden ${wo.code}.`,
      });
    } catch (err) {
      this.error.set(errorMessage(err, 'No pudimos cargar la orden.'));
    } finally {
      this.loading.set(false);
    }
  }

  async issue() {
    if (this.form.invalid) {
      this.error.set(this.form.controls.clientName.invalid ? 'Escriba el nombre del cliente.' : 'Escriba el concepto.');
      return;
    }
    const v = this.form.getRawValue();
    const ok = await this.run(() =>
      this.api.issueCollectionAccount(this.id, {
        id: this.newAccountId, clientName: v.clientName.trim(), clientDocument: v.clientDocument.trim() || undefined,
        concept: v.concept.trim(), dueAt: dateInputToIso(v.dueAt),
      }));
    // Si la anula, el formulario vuelve a salir: ya con el número que sigue.
    const number = this.account()?.number;
    if (ok) this.notice.done('Cuenta de cobro lista.');
    if (ok && number) this.issuer.update((i) => i && { ...i, nextNumber: number + 1 });
  }

  async setPaid(paid: boolean) {
    if (await this.run(() => this.api.setCollectionPaid(this.account()!.id, paid))) this.notice.done(paid ? 'Cuenta de cobro marcada como pagada.' : 'Cuenta de cobro marcada como no pagada.');
  }

  async confirmVoid() {
    const reason = this.voidReason.value.trim();
    if (reason.length < 3) {
      this.error.set('Escriba el motivo.');
      return;
    }
    if (await this.run(() => this.api.voidCollection(this.account()!.id, reason))) {
      // La orden queda libre para una cuenta nueva, con otro número.
      this.account.set(null);
      this.newAccountId = newId();
      this.voiding.set(false);
      this.voidReason.reset();
      this.notice.done('Cuenta de cobro anulada.');
      this.manualUrl.set(null);
    }
  }

  /** Enlace vigente; si venció, el servidor da uno nuevo. */
  private async url(): Promise<string> {
    const a = await firstValueFrom(this.api.collectionLink(this.account()!.id));
    this.account.set(a);
    return `${location.origin}/cobro/${a.token}`;
  }

  async send() {
    // La ventana se abre dentro del toque para que el navegador no la bloquee.
    const win = window.open('', '_blank');
    this.busy.set(true);
    this.error.set(null);
    try {
      const url = await this.url();
      const a = this.account()!;
      const text = `Hola, ${a.clientName}. Le comparto la cuenta de cobro N.º ${a.number} por ${formatMoney(a.amount)}: ${url}`;
      const wa = `${whatsappLink(this.wo()!.client.phone) ?? 'https://wa.me/'}?text=${encodeURIComponent(text)}`;
      if (win) win.location.href = wa;
      else location.assign(wa);
    } catch (err) {
      win?.close();
      this.error.set(errorMessage(err, 'No se pudo enviar. Intente de nuevo.'));
    } finally {
      this.busy.set(false);
    }
  }

  async view() {
    const win = window.open('', '_blank');
    try {
      const url = await this.url();
      if (win) win.location.href = url;
      else location.assign(url);
    } catch (err) {
      win?.close();
      this.error.set(errorMessage(err, 'No se pudo abrir. Intente de nuevo.'));
    }
  }

  async copy() {
    this.error.set(null);
    try {
      const url = await this.url();
      try {
        await navigator.clipboard.writeText(url);
        this.manualUrl.set(null);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2500);
      } catch {
        this.manualUrl.set(url);
      }
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo copiar el enlace. Intente de nuevo.'));
    }
  }

  private async run(action: () => import('rxjs').Observable<CollectionAccount>): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      this.account.set(await firstValueFrom(action()));
      return true;
    } catch (err) {
      this.error.set(errorMessage(err, 'No se pudo guardar. Revise su conexión e intente de nuevo.'));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
