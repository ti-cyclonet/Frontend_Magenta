/** Destinos internos a los que se puede volver después de guardar (evita redirecciones abiertas). */
export const safeReturn = (v?: string): string | null => (v && v.startsWith('/') && !v.startsWith('//') ? v : null);
