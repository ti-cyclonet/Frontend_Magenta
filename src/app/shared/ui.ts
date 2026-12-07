import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { Tone } from '../core/labels';

/** Estado con color, ícono y texto (el color nunca va solo). */
@Component({
  selector: 'mg-badge',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (tone) {
    <span class="mg-badge mg-badge-{{ tone.tone }}"><i class="bi {{ tone.icon }}" aria-hidden="true"></i>{{ tone.label }}</span>
  }`,
})
export class BadgeComponent {
  @Input() tone: Tone | null | undefined;
}

@Component({
  selector: 'mg-loading',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="mg-loading" role="status"><span class="mg-spinner" aria-hidden="true"></span>{{ text }}</div>`,
})
export class LoadingComponent {
  @Input() text = 'Cargando…';
}

@Component({
  selector: 'mg-error',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (message) {
    <div class="mg-alert mg-alert-error" role="alert"><i class="bi bi-exclamation-circle" aria-hidden="true"></i><span>{{ message }}</span></div>
  }`,
})
export class ErrorComponent {
  @Input() message: string | null | undefined;
}
