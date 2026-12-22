import { Component, ElementRef, HostListener, ViewChild, effect, inject } from '@angular/core';
import { NoticeService } from '../core/notice.service';

/** Aviso breve y ventana de confirmación, una sola vez para toda la app. */
@Component({
  selector: 'mg-notices',
  standalone: true,
  template: `
    <div class="mg-toast-area" role="status" aria-live="polite">
      @for (t of notice.toast() ? [notice.toast()!] : []; track t.id) {
        <div class="mg-toast">
          <i class="bi bi-check-circle-fill" aria-hidden="true"></i>
          <span>{{ t.text }}</span>
          <button type="button" class="mg-icon-btn" aria-label="Cerrar aviso" (click)="notice.dismiss()"><i class="bi bi-x-lg" aria-hidden="true"></i></button>
        </div>
      }
    </div>

    <dialog #dialog class="mg-dialog" aria-labelledby="notice-title" aria-describedby="notice-text"
            (cancel)="$event.preventDefault(); notice.reply(false)" (click)="$event.target === dialog && notice.reply(false)">
      @if (notice.question(); as q) {
        <div class="mg-confirm">
          <span class="mg-confirm-icon" [class.is-danger]="q.danger"><i class="bi" [class]="q.danger ? 'bi-exclamation-triangle' : 'bi-question-circle'" aria-hidden="true"></i></span>
          <h2 id="notice-title">{{ q.title }}</h2>
          <p id="notice-text" class="mg-muted">{{ q.text }}</p>
          <div class="mg-actions">
            <button type="button" class="mg-btn mg-btn-sec" (click)="notice.reply(false)">No, volver</button>
            <button type="button" class="mg-btn" [class.mg-btn-danger]="q.danger" (click)="notice.reply(true)">{{ q.ok }}</button>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class NoticesComponent {
  readonly notice = inject(NoticeService);
  @ViewChild('dialog', { static: true }) private dialog!: ElementRef<HTMLDialogElement>;

  constructor() {
    effect(() => {
      const open = !!this.notice.question();
      const d = this.dialog.nativeElement;
      // Después de pintar la pregunta, para que el foco caiga en "No, volver".
      if (open) queueMicrotask(() => this.notice.question() && !d.open && d.showModal());
      else if (d.open) d.close();
    });
  }

  /** Atrás del teléfono: la pregunta era de la pantalla que se deja. */
  @HostListener('window:popstate')
  back() {
    this.notice.reply(false);
  }
}
