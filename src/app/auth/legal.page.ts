import { Component, Input, computed, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { legalDocument } from '../core/legal';

@Component({
  selector: 'mg-legal',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="mg-page mg-legal-doc">
      <div class="mg-page-head">
        <button type="button" class="mg-back" aria-label="Volver" (click)="back()"><i class="bi bi-arrow-left" aria-hidden="true"></i></button>
        <h1>{{ docu()?.title ?? 'Documento no encontrado' }}</h1>
      </div>
      @if (docu(); as d) {
        <div class="mg-card">
          <p class="mg-small mg-muted">Versión {{ d.version }}</p>
          <p>{{ d.intro }}</p>
          @for (s of d.sections; track s.heading) {
            <h2>{{ s.heading }}</h2>
            @for (p of s.paragraphs ?? []; track $index) { <p>{{ p }}</p> }
            @if (s.items?.length) {
              <ul>@for (i of s.items; track $index) { <li>{{ i }}</li> }</ul>
            }
          }
        </div>
      } @else {
        <p><a routerLink="/ingresar">Ir a Magenta</a></p>
      }
    </div>
  `,
})
export class LegalPage {
  private key = signal<string | null>(null);
  @Input() set doc(v: string) {
    this.key.set(v);
  }
  readonly docu = computed(() => legalDocument(this.key()));

  back() {
    if (history.length > 1) history.back();
    else location.assign('/ingresar');
  }
}
