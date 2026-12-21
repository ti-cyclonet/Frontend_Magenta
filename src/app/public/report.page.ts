import { HttpErrorResponse } from '@angular/common/http';
import { Component, Input, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Meta } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../core/api.service';
import { errorMessage } from '../core/errors';
import { BiPipe, FechaPipe, whatsappLink } from '../core/format';
import { EQUIPMENT_STATUS, EVIDENCE_STAGE, WORK_ORDER_KIND } from '../core/labels';
import { PublicReport, PublicReportPhoto } from '../core/models';
import { LogoComponent } from '../shared/logo.component';
import { BadgeComponent, ErrorComponent, LoadingComponent } from '../shared/ui';

/**
 * Informe del trabajo para el cliente del técnico. Público: se abre con el
 * enlace que el técnico le envía (sin cuenta). No muestra el valor cobrado.
 * "Descargar en PDF" usa la impresión del navegador (Guardar como PDF).
 */
@Component({
  selector: 'mg-public-report',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, FechaPipe, BiPipe, LogoComponent, BadgeComponent, ErrorComponent, LoadingComponent],
  template: `
    <div class="mg-page mg-report">
      <header class="mg-report-head">
        <mg-logo [height]="44" />
        @if (report()) {
          <button type="button" class="mg-btn mg-btn-sm mg-no-print" (click)="print()">
            <i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>Descargar PDF</button>
        } @else {
          <span class="mg-small mg-muted">Informe del trabajo</span>
        }
      </header>

      @if (loading()) {
        <mg-loading text="Cargando el informe…" />
      } @else {
      @if (failure(); as f) {
        <div class="mg-card mg-report-empty">
          <i class="bi bi-file-earmark-x" aria-hidden="true"></i>
          <h1>No pudimos abrir el informe</h1>
          <p>{{ f }}</p>
        </div>
      }
      @if (report(); as r) {
        <div class="mg-card">
          <p class="mg-report-kicker">Informe del trabajo</p>
          <p class="mg-small mg-muted mg-num" style="margin:0">{{ r.code }} · {{ kind(r) }}</p>
          <h1 class="mg-report-title">{{ r.title }}</h1>
          <dl class="mg-dl">
            <dt>Cliente</dt><dd>{{ r.client.name }}</dd>
            @if (r.address) { <dt>Dirección</dt><dd>{{ r.address }}</dd> }
            <dt>Terminado</dt><dd>{{ r.completedAt | fecha: 'completa' }}</dd>
            @if (r.performedBy) { <dt>Empresa</dt><dd>{{ r.technician.name }}</dd><dt>Técnico</dt><dd>{{ r.performedBy }}</dd> }
            @else { <dt>Técnico</dt><dd>{{ r.technician.name }}</dd> }
          </dl>
          @if (r.technician.phone) {
            <div class="mg-actions mg-no-print">
              <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="'tel:' + r.technician.phone"><i class="bi bi-telephone" aria-hidden="true"></i>{{ r.performedBy ? 'Llamar a la empresa' : 'Llamar al técnico' }}</a>
              @if (whatsapp(); as wa) {
                <a class="mg-btn mg-btn-sec mg-btn-sm" [href]="wa" target="_blank" rel="noopener noreferrer"><i class="bi bi-whatsapp" aria-hidden="true"></i>WhatsApp</a>
              }
            </div>
          }
        </div>

        @if (r.equipment; as eq) {
          <div class="mg-section"><h2>Equipo</h2></div>
          <div class="mg-card">
            <div class="mg-report-eq">
              <span class="mg-item-icon"><i class="bi" [class]="eq.icon | bi" aria-hidden="true"></i></span>
              <span>
                <strong>{{ eq.name }}</strong>
                <span class="mg-small mg-muted" style="display:block">{{ eqLine(r) }}</span>
              </span>
            </div>
            <dl class="mg-dl" style="margin-top:.75rem">
              <dt>Cómo quedó</dt><dd><mg-badge [tone]="equipmentStatus[eq.status]" /></dd>
              @if (eq.nextMaintenanceAt) { <dt>Próximo mantenimiento</dt><dd>{{ eq.nextMaintenanceAt | fecha }}</dd> }
            </dl>
          </div>
        }

        @if (r.checklist.length || r.checklistPhotos.length) {
          <div class="mg-section"><h2>Lista de revisión</h2></div>
          <div class="mg-card">
            @if (r.checklist.length) {
              <dl class="mg-dl">
                @for (c of r.checklist; track c.key) {
                  <dt>{{ c.label }}</dt><dd>{{ answer(c) }}</dd>
                }
              </dl>
            }
            @for (g of r.checklistPhotos; track g.key) {
              <p class="mg-label" style="margin:.9rem 0 0">{{ g.label }}</p>
              <div class="mg-photos">
                @for (p of g.photos; track p.id) { <ng-container *ngTemplateOutlet="photo; context: { $implicit: p, label: false }" /> }
              </div>
            }
          </div>
        }

        @if (r.findings || r.recommendations) {
          <div class="mg-section"><h2>Lo que se encontró y se hizo</h2></div>
          <div class="mg-card">
            @if (r.findings) { <p class="mg-pre" style="margin:0">{{ r.findings }}</p> }
            @if (r.recommendations) {
              <p class="mg-label" style="margin:.9rem 0 .25rem">Recomendaciones</p>
              <p class="mg-pre" style="margin:0">{{ r.recommendations }}</p>
            }
          </div>
        }

        @if (r.photos.length) {
          <div class="mg-section"><h2>Fotos</h2></div>
          <div class="mg-photos">
            @for (p of r.photos; track p.id) { <ng-container *ngTemplateOutlet="photo; context: { $implicit: p, label: true }" /> }
          </div>
        }

        @if (r.signedByName || r.signatureUrl) {
          <div class="mg-section"><h2>Recibió</h2></div>
          <div class="mg-card">
            @if (r.signedByName) { <p style="margin:0 0 .5rem"><strong>{{ r.signedByName }}</strong></p> }
            @if (r.signatureUrl) { <img class="mg-signature" [src]="r.signatureUrl" [alt]="'Firma de ' + (r.signedByName || 'quien recibió')" /> }
          </div>
        }

        @if (r.rating; as rt) {
          <div class="mg-section"><h2>Su calificación</h2></div>
          <div class="mg-card">
            <p class="mg-stars" [attr.aria-label]="rt.score + ' de 5 estrellas'">
              @for (n of stars; track n) { <i class="bi" [class.bi-star-fill]="n <= rt.score" [class.bi-star]="n > rt.score" aria-hidden="true"></i> }
            </p>
            @if (rt.comment) { <p class="mg-pre" style="margin:.5rem 0 0">“{{ rt.comment }}”</p> }
            @if (thanks()) { <p class="mg-small mg-muted" style="margin:.5rem 0 0" role="status">¡Gracias! Su opinión le ayuda a {{ r.technician.name }}.</p> }
          </div>
        } @else if (r.canRate) {
          <div class="mg-section mg-no-print"><h2>¿Cómo le pareció el trabajo?</h2></div>
          <form class="mg-card mg-form mg-no-print" (ngSubmit)="rate()" novalidate>
            <div class="mg-stars-input" role="radiogroup" aria-label="Calificación de 1 a 5 estrellas">
              @for (n of stars; track n) {
                <button type="button" role="radio" [attr.aria-checked]="score() === n" [attr.aria-label]="n + (n === 1 ? ' estrella' : ' estrellas')"
                        (click)="score.set(n)">
                  <i class="bi" [class.bi-star-fill]="n <= score()" [class.bi-star]="n > score()" aria-hidden="true"></i>
                </button>
              }
            </div>
            <div class="mg-field">
              <label for="comment">Comentario <span class="mg-muted">(opcional)</span></label>
              <textarea id="comment" name="comment" class="mg-textarea" maxlength="500" [(ngModel)]="comment"></textarea>
            </div>
            <mg-error [message]="rateError()" />
            <button type="submit" class="mg-btn" [disabled]="!score() || rating()">{{ rating() ? 'Enviando…' : 'Enviar calificación' }}</button>
          </form>
        }

        <div class="mg-actions mg-no-print" style="margin-top:1.5rem">
          <button type="button" class="mg-btn mg-btn-sec" (click)="print()"><i class="bi bi-file-earmark-pdf" aria-hidden="true"></i>Descargar en PDF</button>
        </div>
        <p class="mg-small mg-muted mg-no-print" style="margin-top:.5rem">Para el PDF, elija <strong>Guardar como PDF</strong> en la ventana de impresión.</p>

        <p class="mg-small mg-muted mg-report-foot">
          Informe hecho con Magenta, la app de mantenimiento de CycloNet · magenta.cyclonet.com.co<br />
          Este enlace funciona hasta el {{ r.expiresAt | fecha }}.
        </p>
      }
      }
    </div>

    <ng-template #photo let-p let-label="label">
      <figure class="mg-photo">
        <a [href]="p.url" target="_blank" rel="noopener noreferrer" [attr.aria-label]="'Ver foto' + (label ? ' de ' + stage(p) : '') + ' en tamaño completo'">
          <img [src]="thumb(p.url)" alt="" loading="lazy" />
        </a>
        @if (label && stage(p)) { <figcaption>{{ stage(p) }}</figcaption> }
      </figure>
    </ng-template>
  `,
})
export class PublicReportPage implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private meta = inject(Meta);

  @Input() token = '';

  readonly report = signal<PublicReport | null>(null);
  readonly loading = signal(true);
  readonly failure = signal<string | null>(null);
  readonly score = signal(0);
  readonly rating = signal(false);
  readonly rateError = signal<string | null>(null);
  readonly thanks = signal(false);
  readonly stars = [1, 2, 3, 4, 5];
  readonly equipmentStatus = EQUIPMENT_STATUS;
  comment = '';

  readonly whatsapp = computed(() => whatsappLink(this.report()?.technician.phone));

  /**
   * El informe es un documento para el cliente: siempre en tema claro (en
   * pantalla y en el PDF), sin importar el tema que el técnico eligió en este
   * equipo. Al salir se le devuelve el suyo.
   */
  private themeBefore: string | null = null;

  async ngOnInit() {
    // Enlace privado: que no lo indexen ni viaje en el Referer.
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    this.meta.updateTag({ name: 'referrer', content: 'no-referrer' });
    this.themeBefore = document.documentElement.getAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme');
    try {
      this.report.set(await firstValueFrom(this.api.publicReport(this.token)));
    } catch (err) {
      const status = err instanceof HttpErrorResponse ? err.status : 0;
      this.failure.set(
        status === 404
          ? 'Este informe no existe o el técnico desactivó el enlace. Pídale uno nuevo.'
          : errorMessage(err, 'Revise su conexión e intente de nuevo.'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  ngOnDestroy() {
    if (this.themeBefore) document.documentElement.setAttribute('data-theme', this.themeBefore);
    this.meta.removeTag('name="robots"');
    this.meta.removeTag('name="referrer"');
  }

  kind(r: PublicReport) {
    return WORK_ORDER_KIND[r.kind] ?? '';
  }

  eqLine(r: PublicReport) {
    const eq = r.equipment!;
    return [eq.type, [eq.brand, eq.model].filter(Boolean).join(' '), eq.location].filter(Boolean).join(' · ');
  }

  answer(c: PublicReport['checklist'][number]) {
    if (c.type === 'check') return c.value === true ? 'Sí' : 'No';
    return `${c.value}${c.unit ? ' ' + c.unit : ''}`;
  }

  stage(p: PublicReportPhoto) {
    return (EVIDENCE_STAGE as Record<string, string>)[p.stage] ?? '';
  }

  thumb(url: string) {
    return url.includes('/image/upload/') ? url.replace('/image/upload/', '/image/upload/c_fill,w_300,h_300,q_auto,f_auto/') : url;
  }

  print() {
    print();
  }

  async rate() {
    if (!this.score()) return;
    this.rating.set(true);
    this.rateError.set(null);
    try {
      const res = await firstValueFrom(this.api.rateReport(this.token, { score: this.score(), comment: this.comment.trim() || undefined }));
      this.report.update((r) => (r ? { ...r, rating: res, canRate: false } : r));
      this.thanks.set(true);
    } catch (err) {
      this.rateError.set(errorMessage(err, 'No se pudo enviar la calificación. Intente de nuevo.'));
    } finally {
      this.rating.set(false);
    }
  }
}
