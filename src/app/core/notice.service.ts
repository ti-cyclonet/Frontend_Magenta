import { Injectable, inject, signal } from '@angular/core';
import { OfflineService } from './offline/offline.service';

export interface Toast {
  id: number;
  text: string;
}

export interface ConfirmRequest {
  title: string;
  text?: string;
  /** Botón que hace la acción, con su verbo: "Sí, archivar". */
  ok: string;
  /** Acción que quita o anula algo: el botón va en rojo. */
  danger?: boolean;
}

const TOAST_MS = 4000;

/**
 * Mensajes de la app: el aviso breve de que algo quedó hecho y la pregunta
 * antes de una acción delicada (en vez de la ventana del navegador). Los
 * errores no van aquí: se quedan en la pantalla, junto a lo que falló.
 */
@Injectable({ providedIn: 'root' })
export class NoticeService {
  private offline = inject(OfflineService);
  private seq = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private answer?: (yes: boolean) => void;

  readonly toast = signal<Toast | null>(null);
  readonly question = signal<ConfirmRequest | null>(null);

  /** Quedó hecho. Sin señal aclara que falta enviarlo. */
  done(text: string) {
    clearTimeout(this.timer);
    this.toast.set({ id: ++this.seq, text: this.offline.online() ? text : `${text} Se enviará cuando vuelva la señal.` });
    this.timer = setTimeout(() => this.toast.set(null), TOAST_MS);
  }

  dismiss() {
    clearTimeout(this.timer);
    this.toast.set(null);
  }

  /** Pregunta y espera la respuesta. Cerrar la ventana es decir que no. */
  confirm(q: ConfirmRequest): Promise<boolean> {
    this.reply(false);
    return new Promise((resolve) => {
      this.answer = resolve;
      this.question.set(q);
    });
  }

  reply(yes: boolean) {
    const answer = this.answer;
    this.answer = undefined;
    this.question.set(null);
    answer?.(yes);
  }
}
