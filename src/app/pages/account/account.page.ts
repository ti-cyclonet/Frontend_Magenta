import { Component, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { OnlinePaymentsStatus } from '../../core/models';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { ProfileStore, ThemeService } from '../../core/profile.store';
import { ErrorComponent } from '../../shared/ui';
import { AvatarComponent } from '../../shared/avatar.component';
import { AvatarStore } from '../../core/avatar.store';
import { OfflineService } from '../../core/offline/offline.service';

@Component({
  selector: 'mg-account',
  standalone: true,
  imports: [FormsModule, RouterLink, ErrorComponent, AvatarComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head"><h1>Mi cuenta</h1></div>

      @if (profile.technician(); as t) {
        <div class="mg-card">
          <div class="mg-avatar-row">
            <mg-avatar [size]="72" />
            <div>
              <label class="mg-btn mg-btn-sec mg-btn-sm mg-file-btn" [attr.aria-disabled]="avatarBusy() || null">
                <input type="file" accept="image/*" [disabled]="avatarBusy()" (change)="pickAvatar($event)" />
                <i class="bi bi-camera" aria-hidden="true"></i>{{ avatarBusy() ? 'Subiendo…' : avatar.url() ? 'Cambiar foto' : 'Poner foto' }}
              </label>
              <p class="mg-small mg-muted" style="margin:.35rem 0 0">Es la misma foto en todas las apps de CycloNet, como Shotra.</p>
            </div>
          </div>
          <mg-error [message]="avatarError()" />
          <dl class="mg-dl">
            <dt>Correo</dt><dd>{{ t.email }}</dd>
            <dt>Cuenta</dt><dd class="mg-num">{{ account(t.accountNumber) }}</dd>
          </dl>
          <p class="mg-small mg-muted" style="margin:.5rem 0 0">Sus órdenes se numeran {{ 'MGT-' + account(t.accountNumber) + '-00001' }} en adelante.</p>
        </div>
      }

      <div class="mg-section"><h2>Sus datos</h2></div>
      <form class="mg-card mg-form" (ngSubmit)="save()" novalidate>
        <div class="mg-field">
          <label for="displayName">Nombre</label>
          <input id="displayName" name="displayName" class="mg-input" maxlength="120" [(ngModel)]="displayName" autocomplete="name" />
          <span class="mg-hint">Así lo verán sus clientes en los informes.</span>
        </div>
        <div class="mg-row">
          <div class="mg-field">
            <label for="phone">Celular</label>
            <input id="phone" name="phone" class="mg-input" type="tel" inputmode="tel" maxlength="30" [(ngModel)]="phone" autocomplete="tel" />
          </div>
          <div class="mg-field">
            <label for="city">Ciudad</label>
            <input id="city" name="city" class="mg-input" maxlength="80" [(ngModel)]="city" />
          </div>
        </div>
        <mg-error [message]="error()" />
        <button type="submit" class="mg-btn" [disabled]="busy()">{{ busy() ? 'Guardando…' : 'Guardar' }}</button>
      </form>

      <div class="mg-section"><h2>Mi trabajo</h2></div>
      <ul class="mg-list">
        <li>
          <a class="mg-item" routerLink="/indicadores">
            <span class="mg-item-icon"><i class="bi bi-graph-up" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Indicadores</span>
              <span class="mg-item-sub">Ganancia por mes, puntualidad, clientes y fallas repetidas</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
        <li>
          <a class="mg-item" routerLink="/cuenta/equipo">
            <span class="mg-item-icon"><i class="bi bi-people" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Equipo de trabajo</span>
              <span class="mg-item-sub">{{ profile.technician()?.teamName || 'Invite técnicos y asígneles órdenes' }}</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
        @if (profile.technician()?.teamName) {
          <li>
            <a class="mg-item" routerLink="/cuenta/pago-tecnicos">
              <span class="mg-item-icon"><i class="bi bi-wallet2" aria-hidden="true"></i></span>
              <span class="mg-item-body"><span class="mg-item-title">Pago a técnicos</span>
                <span class="mg-item-sub">Cuánto les paga por orden y sus liquidaciones</span></span>
              <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
            </a>
          </li>
        }
        <li>
          <a class="mg-item" routerLink="/cuenta/cobros">
            <span class="mg-item-icon"><i class="bi bi-cash-coin" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Cuentas de cobro</span>
              <span class="mg-item-sub">Lo que le deben sus clientes y sus datos para cobrar</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
        <li>
          <a class="mg-item" routerLink="/cuenta/precios">
            <span class="mg-item-icon"><i class="bi bi-tags" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Mis precios</span>
              <span class="mg-item-sub">Visitas, repuestos y desplazamientos que usa a menudo</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
        <li>
          <a class="mg-item" routerLink="/cuenta/pagos-en-linea">
            <span class="mg-item-icon"><i class="bi bi-qr-code" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Pagos en línea @if (online(); as o) { @if (!o.available) { <span class="mg-badge mg-badge-alerta">Próximamente</span> } @else if (o.connected) { <span class="mg-badge mg-badge-ok">Conectado</span> } }</span>
              <span class="mg-item-sub">Cobre a sus clientes con Mercado Pago</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
      </ul>

      <div class="mg-section"><h2>Comisión de Magenta</h2></div>
      <ul class="mg-list">
        <li>
          <a class="mg-item" routerLink="/cuenta/comision">
            <span class="mg-item-icon"><i class="bi bi-receipt" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Estado de cuenta</span>
              <span class="mg-item-sub">Lo acumulado, lo facturado y lo pagado</span></span>
            <i class="bi bi-chevron-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
        <li>
          <a class="mg-item" [href]="factonetUrl" target="_blank" rel="noopener">
            <span class="mg-item-icon"><i class="bi bi-credit-card" aria-hidden="true"></i></span>
            <span class="mg-item-body"><span class="mg-item-title">Pagar en FactoNet</span>
              <span class="mg-item-sub">Ingrese con el mismo correo y contraseña</span></span>
            <i class="bi bi-box-arrow-up-right mg-chevron" aria-hidden="true"></i>
          </a>
        </li>
      </ul>

      <div class="mg-section"><h2>Preferencias</h2></div>
      <label class="mg-check">
        <input type="checkbox" [checked]="theme.dark()" (change)="theme.toggle()" />
        <span><i class="bi bi-moon" aria-hidden="true"></i> Modo oscuro</span>
      </label>

      <div class="mg-actions" style="margin-top:1.5rem">
        <a class="mg-btn mg-btn-ghost" routerLink="/legal/terminos">Términos de uso</a>
        <a class="mg-btn mg-btn-ghost" routerLink="/legal/datos">Tratamiento de datos</a>
      </div>
      <button type="button" class="mg-btn mg-btn-danger mg-btn-block" style="margin-top:1rem" (click)="logout()">
        <i class="bi bi-box-arrow-right" aria-hidden="true"></i>Cerrar sesión</button>
      <p class="mg-small mg-muted" style="text-align:center;margin-top:1.5rem">Magenta · Maintenance General Tasks · CycloNet</p>
    </div>
  `,
})
export class AccountPage implements OnInit {
  readonly profile = inject(ProfileStore);
  readonly theme = inject(ThemeService);
  readonly avatar = inject(AvatarStore);
  private offline = inject(OfflineService);
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private auth = inject(AuthService);

  readonly factonetUrl = environment.factonetUrl;
  readonly online = signal<OnlinePaymentsStatus | null>(null);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly avatarBusy = signal(false);
  readonly avatarError = signal<string | null>(null);
  displayName = '';
  phone = '';
  city = '';

  constructor() {
    this.api.onlinePayments().subscribe({ next: (s) => this.online.set(s), error: () => undefined });
    // El perfil puede llegar después de abrir la pantalla.
    effect(() => {
      const t = this.profile.technician();
      if (t && !this.displayName) {
        this.displayName = t.displayName;
        this.phone = t.phone ?? '';
        this.city = t.city ?? '';
      }
    });
  }

  ngOnInit() {
    this.profile.load();
    // La vigente: pudo cambiarla en otra app con esta sesión abierta.
    this.avatar.load(true);
  }

  async pickAvatar(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.avatarError.set(null);
    if (!file.type.startsWith('image/')) {
      this.avatarError.set('Elija una foto.');
      return;
    }
    this.avatarBusy.set(true);
    try {
      await this.avatar.upload(file);
      this.notice.done('Cambiamos su foto.');
    } catch (err) {
      this.avatarError.set(errorMessage(err, 'No se pudo cambiar la foto. Intente de nuevo.'));
    } finally {
      this.avatarBusy.set(false);
    }
  }

  account(n: number) {
    return String(n).padStart(3, '0');
  }

  async save() {
    if (this.displayName.trim().length < 2) {
      this.error.set('Escriba su nombre.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      const t = await firstValueFrom(
        this.api.updateMe({ displayName: this.displayName.trim(), phone: this.phone.trim() || null, city: this.city.trim() || null }),
      );
      this.profile.set(t);
      this.notice.done('Guardamos sus datos.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  async logout() {
    const n = this.offline.pending().length;
    if (n && !(await this.notice.confirm({
      title: '¿Desea cerrar sesión?', ok: 'Sí, cerrar sesión',
      text: `Tiene ${n === 1 ? '1 cambio' : n + ' cambios'} sin enviar. ${n === 1 ? 'Se enviará' : 'Se enviarán'} cuando vuelva a ingresar con esta cuenta en este teléfono.`,
    }))) return;
    // Lo guardado para trabajar sin conexión no queda en el teléfono (la cola sí, para enviarla).
    await this.offline.clearCache();
    this.profile.clear();
    this.avatar.clear();
    this.auth.logout();
  }
}
