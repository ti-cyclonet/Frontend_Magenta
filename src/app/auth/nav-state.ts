/**
 * Datos que pasan entre las pantallas de acceso por el estado de navegación
 * (history.state), no por la URL: el correo no queda en el historial ni en
 * los registros, y el aviso del login es uno de estos textos fijos (un enlace
 * no puede mostrar un mensaje arbitrario en Magenta).
 */
export const AVISOS = {
  verificada: 'Su cuenta quedó verificada. Ingrese con su correo y contraseña.',
  activada: 'Magenta quedó activa en su cuenta. Ingrese con su contraseña.',
  clave: 'Guardamos su contraseña nueva. Ingrese con ella.',
} as const;

export type Aviso = keyof typeof AVISOS;

export interface AuthNavState {
  correo?: string;
  aviso?: Aviso;
}

export function readAuthState(): AuthNavState {
  const s = (typeof history !== 'undefined' ? history.state : null) as AuthNavState | null;
  return {
    correo: typeof s?.correo === 'string' ? s.correo : undefined,
    aviso: s?.aviso && s.aviso in AVISOS ? s.aviso : undefined,
  };
}
