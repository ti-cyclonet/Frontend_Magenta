/**
 * Invitación abierta sin sesión: se recuerda en el teléfono para volver a ella
 * después de crear la cuenta y verificar el correo (que abre otra página).
 */
const KEY = 'mg.invitacion';
const FORMAT = /^[A-Za-z0-9_-]{43}$/;

export function rememberInvitation(token: string) {
  try {
    if (FORMAT.test(token)) localStorage.setItem(KEY, token);
  } catch {
    /* sin almacenamiento: puede abrir el enlace otra vez */
  }
}

export function pendingInvitation(): string | null {
  try {
    const t = localStorage.getItem(KEY);
    return t && FORMAT.test(t) ? t : null;
  } catch {
    return null;
  }
}

export function clearInvitation(token: string) {
  if (pendingInvitation() !== token) return;
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nada que borrar */
  }
}
