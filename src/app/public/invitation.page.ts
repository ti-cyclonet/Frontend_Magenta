import { Component, Input, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/errors';
import { FechaPipe } from '../core/format';
import { clearInvitation, rememberInvitation } from '../core/pending-invitation';
import { LogoComponent } from '../shared/logo.component';
import { ErrorComponent, LoadingComponent } from '../shared/ui';

/** Invitación al equipo de una empresa: se ve sin sesión y se acepta con la cuenta propia. */
@Component({
  selector: 'mg-invitation',
  standalone: true,
  imports: [RouterLink, FechaPipe, LogoComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-auth">
      <div class="mg-auth-box">
        <div class="mg-auth-brand"><mg-logo [height]="72" /></div>
        @if (loading()) { <mg-loading /> }
        @if (failure(); as f) {
          <div class="mg-card">
            <h1>No pudimos abrir la invitación</h1>
            <p>{{ f }}</p>
            <a class="mg-btn mg-btn-sec mg-btn-block" routerLink="/inicio">Ir a Magenta</a>
          </div>
        }
        @if (invitation(); as i) {
          <div class="mg-card">
            <h1>{{ i.companyName }} le invita a su equipo</h1>
            <p>Recibirá en Magenta las órdenes de trabajo que la empresa le asigne.</p>
            <ul class="mg-small">
              <li>Entra con <strong>su propia cuenta</strong>. Puede seguir con sus clientes propios: la empresa no los ve.</li>
              <li>La empresa verá su nombre, correo y celular, y lo que haga en las órdenes que le asigne.</li>
              <li>Por esas órdenes la comisión la paga la empresa, no usted.</li>
              <li>Puede retirarse cuando quiera desde su cuenta.</li>
            </ul>
            <mg-error [message]="error()" />
            @if (auth.isLoggedIn()) {
              <button type="button" class="mg-btn mg-btn-block" [disabled]="busy()" (click)="accept()">{{ busy() ? 'Aceptando…' : 'Aceptar y entrar al equipo' }}</button>
              <p class="mg-small mg-muted" style="text-align:center">Acepta con {{ auth.payload()?.email }}.</p>
              <a class="mg-btn mg-btn-ghost mg-btn-block" routerLink="/inicio" (click)="forget()">Ahora no</a>
            } @else {
              <a class="mg-btn mg-btn-block" routerLink="/ingresar" [queryParams]="{ volver: '/invitacion/' + token }">Ingresar para aceptar</a>
              <a class="mg-btn mg-btn-sec mg-btn-block" style="margin:.75rem 0" routerLink="/registro">Crear mi cuenta</a>
              <p class="mg-small mg-muted">Si crea la cuenta ahora, al ingresar por primera vez en este teléfono volverá a esta invitación.</p>
            }
            <p class="mg-small mg-muted">La invitación vence el {{ i.expiresAt | fecha }}.</p>
          </div>
        }
      </div>
    </div>
  `,
})
export class InvitationPage implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  readonly auth = inject(AuthService);

  @Input() token = '';
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly failure = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly invitation = signal<{ companyName: string; expiresAt: string } | null>(null);

  async ngOnInit() {
    try {
      this.invitation.set(await firstValueFrom(this.api.invitation(this.token)));
      rememberInvitation(this.token);
    } catch (err) {
      clearInvitation(this.token);
      this.failure.set(errorMessage(err, 'Revise su conexión e intente de nuevo.'));
    } finally {
      this.loading.set(false);
    }
  }

  forget() {
    clearInvitation(this.token);
  }

  async accept() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.joinTeam(this.token));
      clearInvitation(this.token);
      await this.router.navigateByUrl('/cuenta/equipo', { replaceUrl: true });
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }
}
