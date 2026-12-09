import { Component, Input, computed, inject, signal } from '@angular/core';
import { AvatarStore, avatarThumb } from '../core/avatar.store';
import { ProfileStore } from '../core/profile.store';

/** Foto del técnico (la del ecosistema) o, si no tiene, sus iniciales. */
@Component({
  selector: 'mg-avatar',
  standalone: true,
  template: `
    <span class="mg-avatar" [style.--mg-avatar-size.px]="size" aria-hidden="true">
      @if (src(); as s) {
        <img [src]="s" alt="" (error)="failed.set(avatar.url())" />
      } @else {
        {{ initials() }}
      }
    </span>
  `,
})
export class AvatarComponent {
  readonly avatar = inject(AvatarStore);
  private profile = inject(ProfileStore);

  @Input() size = 36;

  /** URL que no cargó (borrada o sin red): se muestran las iniciales. */
  readonly failed = signal<string | null>(null);

  readonly src = computed(() => {
    const url = this.avatar.url();
    return url && url !== this.failed() ? avatarThumb(url, this.size) : null;
  });

  readonly initials = computed(() => {
    const name = this.profile.technician()?.displayName || '';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'M';
  });
}
