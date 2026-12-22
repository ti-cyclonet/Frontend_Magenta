import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { NoticeService } from '../../core/notice.service';
import { errorMessage } from '../../core/errors';
import { FechaPipe, newId, whatsappLink } from '../../core/format';
import { Team, TeamInvitation, TeamMember } from '../../core/models';
import { OfflineService } from '../../core/offline/offline.service';
import { ProfileStore } from '../../core/profile.store';
import { ErrorComponent, LoadingComponent } from '../../shared/ui';

/**
 * Equipo de trabajo. Tres casos: técnico independiente (puede activarlo),
 * empresa (invita y retira técnicos) o técnico de una empresa (puede retirarse).
 */
@Component({
  selector: 'mg-team',
  standalone: true,
  imports: [FormsModule, RouterLink, FechaPipe, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page">
      <div class="mg-page-head">
        <a class="mg-back" routerLink="/cuenta" aria-label="Volver a mi cuenta"><i class="bi bi-arrow-left" aria-hidden="true"></i></a>
        <h1>Equipo de trabajo</h1>
      </div>
      <mg-error [message]="error()" />

      @if (team(); as t) {
        @if (t.company; as c) {
          <div class="mg-card">
            <h2>{{ c.name }}</h2>
            <p class="mg-muted">Usted está en este equipo desde el {{ c.joinedAt | fecha }}.</p>
            <p>Las órdenes que le asigne la empresa aparecen en su agenda, con su nombre. La empresa no ve sus clientes propios ni sus trabajos por fuera.</p>
            <a class="mg-btn mg-btn-sec mg-btn-block" routerLink="/cuenta/mis-pagos"><i class="bi bi-wallet2" aria-hidden="true"></i>Ver mis pagos</a>
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" [disabled]="busy()" (click)="leave(c.name)">Retirarme del equipo</button>
          </div>
        } @else {
          @if (!t.name) {
            <div class="mg-card">
              <h2>¿Trabaja con otros técnicos?</h2>
              <p>Invítelos a su equipo y asígneles órdenes desde su cuenta.</p>
              <ul class="mg-small">
                <li>Cada técnico entra con su propia cuenta y ve solo las órdenes que usted le asigna.</li>
                <li>No ve la utilidad, la comisión ni sus demás clientes.</li>
                <li>Usted paga la comisión de Magenta de todas las órdenes de su empresa. Los técnicos no pagan por ellas.</li>
              </ul>
            </div>
          }
          <form class="mg-card mg-form" (ngSubmit)="saveName()" novalidate>
            <div class="mg-field">
              <label for="teamName">Nombre de la empresa</label>
              <input id="teamName" name="teamName" class="mg-input" maxlength="120" [(ngModel)]="name" autocomplete="organization" />
              <span class="mg-hint">Lo verán sus técnicos, y sus clientes en los informes.</span>
            </div>
            <button type="submit" class="mg-btn" [disabled]="busy()">{{ t.name ? 'Guardar nombre' : 'Crear mi equipo' }}</button>
          </form>
        }

        @if (t.name) {
          <a class="mg-btn mg-btn-sec mg-btn-block" routerLink="/cuenta/pago-tecnicos"><i class="bi bi-wallet2" aria-hidden="true"></i>Pago a técnicos</a>
          <div class="mg-section"><h2>Técnicos</h2></div>
          @if (t.members.length) {
            <ul class="mg-list">
              @for (m of t.members; track m.id) {
                <li class="mg-item">
                  <span class="mg-item-icon"><i class="bi bi-person" aria-hidden="true"></i></span>
                  <span class="mg-item-body">
                    <span class="mg-item-title">{{ m.displayName }}</span>
                    <span class="mg-item-sub">{{ m.email }}@if (m.phone) { · {{ m.phone }} }</span>
                    <span class="mg-item-sub">{{ m.openOrders === 1 ? '1 orden abierta' : m.openOrders + ' órdenes abiertas' }}</span>
                  </span>
                  <button type="button" class="mg-icon-btn" [attr.aria-label]="'Retirar a ' + m.displayName" [disabled]="busy()" (click)="remove(m)">
                    <i class="bi bi-person-dash" aria-hidden="true"></i></button>
                </li>
              }
            </ul>
          } @else {
            <div class="mg-empty"><i class="bi bi-people" aria-hidden="true"></i>Todavía no hay técnicos en su equipo.</div>
          }

          <div class="mg-section"><h2>Invitar a un técnico</h2></div>
          <form class="mg-card mg-form" (ngSubmit)="invite()" novalidate>
            <div class="mg-field">
              <label for="note">¿A quién invita? <span class="mg-muted">(opcional)</span></label>
              <input id="note" name="note" class="mg-input" maxlength="80" [(ngModel)]="note" placeholder="Ej.: Andrés" />
              <span class="mg-hint">Le damos un enlace para enviarle. Sirve una sola vez y vence a los 7 días.</span>
            </div>
            <button type="submit" class="mg-btn" [disabled]="busy()"><i class="bi bi-link-45deg" aria-hidden="true"></i>Crear invitación</button>
          </form>

          @for (i of t.invitations; track i.id) {
            <div class="mg-card">
              <strong>{{ i.note || 'Invitación' }}</strong>
              <p class="mg-small mg-muted" style="margin:.25rem 0 0">Sin usar. Vence el {{ i.expiresAt | fecha }}.</p>
              <div class="mg-actions">
                <a class="mg-btn mg-btn-sm" [href]="whatsapp(i, t.name)" target="_blank" rel="noopener"><i class="bi bi-whatsapp" aria-hidden="true"></i>Enviar</a>
                <button type="button" class="mg-btn mg-btn-sec mg-btn-sm" (click)="copy(i)">{{ copied() === i.id ? 'Enlace copiado' : 'Copiar enlace' }}</button>
                <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" [disabled]="busy()" (click)="revoke(i)">Anular</button>
              </div>
              @if (manual() === i.id) {
                <input class="mg-input" readonly [value]="url(i)" aria-label="Enlace de la invitación" (focus)="$any($event.target).select()" />
              }
            </div>
          }

          @if (!t.members.length) {
            <button type="button" class="mg-btn mg-btn-ghost mg-btn-block" [disabled]="busy()" (click)="close()">Cerrar el equipo y volver a trabajar solo</button>
          }
        }
        @if (!t.company && pastPay()) {
          <a class="mg-btn mg-btn-ghost mg-btn-block" routerLink="/cuenta/mis-pagos">Ver lo que me pagó una empresa</a>
        }
      } @else if (loading()) {
        <mg-loading />
      }
    </div>
  `,
})
export class TeamPage implements OnInit {
  private api = inject(ApiService);
  private notice = inject(NoticeService);
  private profile = inject(ProfileStore);
  private offline = inject(OfflineService);

  readonly team = signal<Team | null>(null);
  readonly loading = signal(true);
  readonly pastPay = signal(false);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly copied = signal<string | null>(null);
  readonly manual = signal<string | null>(null);
  name = '';
  note = '';
  /** Id de la próxima invitación: reintentar por mala señal no crea dos. */
  private invitationId = newId();

  async ngOnInit() {
    await this.run(this.api.team(), 'No pudimos cargar su equipo.');
    this.loading.set(false);
    this.loadPast();
  }

  /** Quien salió de una empresa conserva a la vista lo que le deben o le pagaron. */
  private loadPast() {
    if (this.team() && !this.team()!.company) this.api.myPay().subscribe({ next: (list) => this.pastPay.set(list.length > 0), error: () => undefined });
  }

  /** Hace la petición, muestra el equipo que quedó y dice si salió bien. */
  private async run(req: Observable<Team>, fallback?: string): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const t = await firstValueFrom(req);
      this.team.set(t);
      this.name = t.name ?? '';
      return true;
    } catch (err) {
      this.error.set(errorMessage(err, fallback));
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  async saveName() {
    if (this.name.trim().length < 2) {
      this.error.set('Escriba el nombre de su empresa.');
      return;
    }
    if (await this.run(this.api.saveTeam(this.name.trim()))) {
      this.notice.done('Guardamos el nombre.');
      void this.profile.load(true);
    }
  }

  async invite() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const inv = await firstValueFrom(this.api.inviteTechnician(this.invitationId, this.note.trim() || undefined));
      this.invitationId = newId();
      this.note = '';
      this.team.update((t) => (t ? { ...t, invitations: [inv, ...t.invitations.filter((i) => i.id !== inv.id)] } : t));
      this.notice.done('Invitación lista. Compártala con el técnico.');
    } catch (err) {
      this.error.set(errorMessage(err));
    } finally {
      this.busy.set(false);
    }
  }

  url(i: TeamInvitation) {
    return `${location.origin}/invitacion/${i.token}`;
  }

  whatsapp(i: TeamInvitation, company: string) {
    const text = `Hola${i.note ? ', ' + i.note : ''}. Le invito al equipo de ${company} en Magenta, para asignarle órdenes de trabajo. Acepte aquí: ${this.url(i)}`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  async copy(i: TeamInvitation) {
    try {
      await navigator.clipboard.writeText(this.url(i));
      this.copied.set(i.id);
      setTimeout(() => this.copied.set(null), 2500);
    } catch {
      this.manual.set(i.id);
    }
  }

  async revoke(i: TeamInvitation) {
    if (!(await this.notice.confirm({ title: '¿Desea anular esta invitación?', text: 'El enlace dejará de funcionar.', ok: 'Sí, anular', danger: true }))) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.revokeInvitation(i.id));
    } catch (err) {
      this.error.set(errorMessage(err));
      return;
    } finally {
      this.busy.set(false);
    }
    this.notice.done('Invitación anulada.');
    // Si justo la usaron, aquí aparece el técnico nuevo.
    await this.run(this.api.team());
  }

  async remove(m: TeamMember) {
    if (!(await this.notice.confirm({ title: `¿Desea retirar a ${m.displayName} de su equipo?`, text: 'Sus órdenes programadas y sus mantenimientos recurrentes quedan sin asignar.', ok: 'Sí, retirar', danger: true }))) return;
    if (await this.run(this.api.removeTeamMember(m.id))) this.notice.done(`${m.displayName} ya no está en su equipo.`);
  }

  async leave(company: string | null) {
    if (!(await this.notice.confirm({ title: `¿Desea retirarse de ${company ?? 'este equipo'}?`, text: 'Ya no verá sus órdenes.', ok: 'Sí, retirarme', danger: true }))) return;
    if (await this.run(this.api.leaveTeam())) {
      this.notice.done('Se retiró del equipo.');
      void this.offline.pruneAssigned(false, new Set());
      this.loadPast();
    }
  }

  async close() {
    if (!(await this.notice.confirm({ title: '¿Desea cerrar el equipo?', text: 'Sus clientes y órdenes no cambian.', ok: 'Sí, cerrar', danger: true }))) return;
    if (await this.run(this.api.closeTeam())) {
      this.notice.done('Equipo cerrado.');
      void this.profile.load(true);
    }
  }
}
