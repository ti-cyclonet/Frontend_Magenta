import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LogoComponent } from '../shared/logo.component';
import { ProfileStore } from '../core/profile.store';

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
  imports: [RouterOutlet, RouterLink, RouterLinkActive, LogoComponent],
  template: `
    <a class="skip" href="#contenido">Saltar al contenido</a>
    <header class="top">
      <a routerLink="/inicio" class="top-brand" aria-label="Magenta, ir al inicio"><mg-logo [height]="52" /></a>
      <a routerLink="/cuenta" class="top-user" aria-label="Mi cuenta">
        <span class="avatar" aria-hidden="true">{{ initials() }}</span>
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
      <router-outlet />
    </main>
  `,
  styleUrl: './shell.component.css',
})
export class ShellComponent implements OnInit {
  private profile = inject(ProfileStore);

  readonly nav: NavItem[] = [
    { path: '/inicio', label: 'Inicio', icon: 'bi-house-door' },
    { path: '/ordenes', label: 'Órdenes', icon: 'bi-clipboard-check' },
    { path: '/clientes', label: 'Clientes', icon: 'bi-people' },
    { path: '/equipos', label: 'Equipos', icon: 'bi-gear-wide-connected' },
    { path: '/cuenta', label: 'Cuenta', icon: 'bi-person-circle' },
  ];

  ngOnInit() {
    this.profile.load();
  }

  initials(): string {
    const name = this.profile.technician()?.displayName || '';
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'M';
  }
}
