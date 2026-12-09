import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LogoComponent } from '../shared/logo.component';
import { ProfileStore } from '../core/profile.store';
import { AvatarStore } from '../core/avatar.store';
import { AvatarComponent } from '../shared/avatar.component';
import { SyncStatusComponent } from '../shared/sync-status.component';
import { OfflineService } from '../core/offline/offline.service';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

/**
 * Armazón de la app. En el celular: barra superior con el logo y navegación
 * inferior al alcance del pulgar. Desde 900 px: navegación lateral.
 */
@Component({
  selector: 'mg-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LogoComponent, AvatarComponent, SyncStatusComponent],
  template: `
    <a class="skip" href="#contenido">Saltar al contenido</a>
    <header class="top">
      <a routerLink="/inicio" class="top-brand" aria-label="Magenta, ir al inicio"><mg-logo [height]="52" /></a>
      <a routerLink="/cuenta" class="top-user" aria-label="Mi cuenta">
        <mg-avatar [size]="36" />
      </a>
    </header>

    <nav class="nav" aria-label="Principal">
      <a routerLink="/inicio" class="nav-brand" aria-label="Magenta, ir al inicio"><mg-logo [height]="56" /></a>
      @for (item of nav; track item.path) {
        <a [routerLink]="item.path" routerLinkActive="is-active" #rla="routerLinkActive"
           [attr.aria-current]="rla.isActive ? 'page' : null">
          <i class="bi" [class]="item.icon" aria-hidden="true"></i>
          <span>{{ item.label }}</span>
        </a>
      }
    </nav>

    <main id="contenido" class="main" tabindex="-1">
      <mg-sync-status />
      <router-outlet />
    </main>
  `,
  styleUrl: './shell.component.css',
})
export class ShellComponent implements OnInit {
  private profile = inject(ProfileStore);
  private avatar = inject(AvatarStore);
  private offline = inject(OfflineService);

  readonly nav: NavItem[] = [
    { path: '/inicio', label: 'Inicio', icon: 'bi-house-door' },
    { path: '/ordenes', label: 'Órdenes', icon: 'bi-clipboard-check' },
    { path: '/agenda', label: 'Agenda', icon: 'bi-calendar3' },
    { path: '/clientes', label: 'Clientes', icon: 'bi-people' },
    { path: '/equipos', label: 'Equipos', icon: 'bi-gear-wide-connected' },
    { path: '/cuenta', label: 'Cuenta', icon: 'bi-person-circle' },
  ];

  ngOnInit() {
    this.profile.load();
    this.avatar.load();
    // Deja en el teléfono las órdenes abiertas, por si luego no hay señal.
    void this.offline.prefetch();
  }
}
