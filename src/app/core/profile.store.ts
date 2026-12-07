import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { Technician } from './models';

/**
 * Perfil del técnico en Magenta. La primera llamada a /technicians/me lo crea
 * con el correo como nombre; si el técnico se acaba de registrar en este
 * teléfono, se le pone el nombre que escribió en el registro.
 */
@Injectable({ providedIn: 'root' })
export class ProfileStore {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  readonly technician = signal<Technician | null>(null);
  private loading: Promise<Technician | null> | null = null;

  load(force = false): Promise<Technician | null> {
    if (!force && this.technician()) return Promise.resolve(this.technician());
    if (!this.loading) {
      this.loading = (async () => {
        try {
          let tech = await firstValueFrom(this.api.me());
          const pending = this.auth.takePendingName();
          if (pending && tech.displayName === tech.email.split('@')[0]) {
            tech = await firstValueFrom(this.api.updateMe({ displayName: pending }));
          }
          this.technician.set(tech);
          return tech;
        } catch {
          return null;
        } finally {
          this.loading = null;
        }
      })();
    }
    return this.loading;
  }

  set(tech: Technician) {
    this.technician.set(tech);
  }

  clear() {
    this.technician.set(null);
  }
}

/** Tema claro u oscuro ([data-theme="dark"]), recordado en este equipo. */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  readonly dark = signal(document.documentElement.getAttribute('data-theme') === 'dark');

  toggle() {
    const dark = !this.dark();
    this.dark.set(dark);
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    try {
      localStorage.setItem('mg.theme', dark ? 'dark' : 'light');
    } catch {
      /* sin almacenamiento: dura hasta recargar */
    }
  }
}
