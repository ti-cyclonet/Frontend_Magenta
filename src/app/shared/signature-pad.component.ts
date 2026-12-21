import { AfterViewInit, Component, ElementRef, Input, OnDestroy, ViewChild, signal } from '@angular/core';

/**
 * Firma con el dedo (del cliente, o del técnico en sus datos para cobrar) (o el mouse). Se exporta como PNG sobre fondo
 * blanco, para que se vea igual en el informe con tema claro u oscuro.
 */
@Component({
  selector: 'mg-signature-pad',
  standalone: true,
  template: `
    <div class="mg-sign">
      <canvas #canvas [attr.aria-label]="label"
              (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)"
              (pointercancel)="up($event)" (pointerleave)="up($event)"></canvas>
      @if (!hasInk()) { <span class="mg-sign-hint" aria-hidden="true">Firme aquí</span> }
    </div>
    <div class="mg-sign-foot">
      <span class="mg-small mg-muted">{{ hasInk() ? 'Firma lista.' : hint }}</span>
      @if (hasInk()) {
        <button type="button" class="mg-btn mg-btn-ghost mg-btn-sm" (click)="clear()">
          <i class="bi bi-eraser" aria-hidden="true"></i>Borrar firma</button>
      }
    </div>
  `,
})
export class SignaturePadComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() label = 'Recuadro para la firma del cliente. Firme con el dedo.';
  @Input() hint = 'Pídale al cliente que firme con el dedo.';

  readonly hasInk = signal(false);
  private ctx: CanvasRenderingContext2D | null = null;
  private drawing = false;
  private last: { x: number; y: number } | null = null;
  private resizeObserver?: ResizeObserver;
  /** Colores de los tokens --mg-tinta-firma y --mg-papel (iguales en ambos temas). */
  private ink = '';
  private paper = '';

  ngAfterViewInit() {
    this.setup();
    // Si cambia el ancho (giro del teléfono), se reinicia el lienzo.
    this.resizeObserver = new ResizeObserver(() => {
      const c = this.canvasRef.nativeElement;
      if (Math.round(c.getBoundingClientRect().width * devicePixelRatio) !== c.width) this.setup();
    });
    this.resizeObserver.observe(this.canvasRef.nativeElement);
  }

  ngOnDestroy() {
    this.resizeObserver?.disconnect();
  }

  private setup() {
    const c = this.canvasRef.nativeElement;
    const css = getComputedStyle(c);
    this.ink = css.getPropertyValue('--mg-tinta-firma').trim() || 'black';
    this.paper = css.getPropertyValue('--mg-papel').trim() || 'white';
    const rect = c.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(rect.width * ratio));
    c.height = Math.max(1, Math.round(rect.height * ratio));
    this.ctx = c.getContext('2d');
    if (!this.ctx) return;
    this.ctx.scale(ratio, ratio);
    this.ctx.lineWidth = 2.5;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    this.ctx.strokeStyle = this.ink;
    this.hasInk.set(false);
  }

  private point(e: PointerEvent) {
    const rect = this.canvasRef.nativeElement.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  down(e: PointerEvent) {
    if (!this.ctx) return;
    e.preventDefault();
    this.canvasRef.nativeElement.setPointerCapture?.(e.pointerId);
    this.drawing = true;
    this.last = this.point(e);
    // Un toque sin arrastrar deja un punto.
    this.ctx.beginPath();
    this.ctx.arc(this.last.x, this.last.y, 1.2, 0, Math.PI * 2);
    this.ctx.fillStyle = this.ink;
    this.ctx.fill();
  }

  move(e: PointerEvent) {
    if (!this.drawing || !this.ctx || !this.last) return;
    e.preventDefault();
    const p = this.point(e);
    this.ctx.beginPath();
    this.ctx.moveTo(this.last.x, this.last.y);
    this.ctx.lineTo(p.x, p.y);
    this.ctx.stroke();
    this.last = p;
    if (!this.hasInk()) this.hasInk.set(true);
  }

  up(e: PointerEvent) {
    if (!this.drawing) return;
    this.drawing = false;
    this.last = null;
    this.canvasRef.nativeElement.releasePointerCapture?.(e.pointerId);
  }

  clear() {
    const c = this.canvasRef.nativeElement;
    this.ctx?.clearRect(0, 0, c.width, c.height);
    this.hasInk.set(false);
  }

  /** PNG con fondo blanco; null si no hay firma. */
  async toPng(): Promise<Blob | null> {
    if (!this.hasInk()) return null;
    const src = this.canvasRef.nativeElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = this.paper;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    return new Promise((resolve) => out.toBlob(resolve, 'image/png'));
  }
}
