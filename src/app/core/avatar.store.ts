import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';
import { compressPhoto } from './photos';

/**
 * Foto de perfil del ecosistema. Vive en Authoriza (una sola por persona): la
 * que el técnico puso en Shotra, Kiri u otra app de CycloNet es la misma aquí,
 * y si la cambia en Magenta, cambia en todas.
 */
export const AVATAR_URL = `${environment.authorizaUrl}/users/me/avatar`;

/** Lado de la foto que se sube (se muestra a 36-96 px). */
const AVATAR_SIDE = 512;

@Injectable({ providedIn: 'root' })
export class AvatarStore {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  readonly url = signal<string | null>(null);
  private loadedFor: string | null = null;

  /**
   * Mientras Authoriza responde se usa la del token, que se congela al ingresar;
   * luego la vigente (pudo cambiarla en otra app con la sesión abierta).
   */
  load(force = false) {
    const sub = this.auth.payload()?.sub;
    if (!sub || (!force && this.loadedFor === sub)) return;
    if (this.loadedFor !== sub) {
      // Otra persona (o la primera carga): nada de la foto anterior.
      const image = this.auth.payload()?.image;
      // Authoriza manda una imagen de iniciales cuando no hay foto: esas las pone Magenta.
      this.url.set(image && !image.includes('ui-avatars.com') ? image : null);
    }
    this.loadedFor = sub;
    this.http.get<{ url: string | null }>(AVATAR_URL).subscribe({
      next: (res) => this.url.set(res?.url || null),
      error: () => undefined,
    });
  }

  /** Sube la foto nueva (reducida en el teléfono) y la deja para todo el ecosistema. */
  async upload(file: File): Promise<void> {
    const blob = await compressPhoto(file, AVATAR_SIDE);
    const form = new FormData();
    form.append('file', blob, blob.type === 'image/jpeg' ? 'avatar.jpg' : file.name);
    const res = await firstValueFrom(this.http.post<{ url: string }>(AVATAR_URL, form));
    this.url.set(res.url);
  }

  clear() {
    this.url.set(null);
    this.loadedFor = null;
  }
}

/** Versión pequeña de Cloudinary, centrada en la cara. */
export function avatarThumb(url: string, px: number): string {
  const size = Math.round(px * 2);
  return url.includes('/image/upload/')
    ? url.replace('/image/upload/', `/image/upload/c_fill,g_face,w_${size},h_${size},q_auto,f_auto/`)
    : url;
}
