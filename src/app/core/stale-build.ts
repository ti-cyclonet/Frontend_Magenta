/**
 * Versión vieja abierta tras un despliegue. Amplify reemplaza los archivos
 * con hash en cada build; una pestaña abierta desde antes pide los de su
 * versión, ya borrados, y la carga diferida de una pantalla falla. En ese caso
 * se recarga la página en la ruta de destino, que trae la versión nueva.
 */
const STALE_BUILD = /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError|Loading chunk/i;
const RELOADED_KEY = 'mg.reloadedAt';

export function isStaleBuildError(err: unknown): boolean {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err ?? '');
  return STALE_BUILD.test(msg);
}

/**
 * Recarga en `url`. Devuelve false si ya se recargó hace menos de 30 s, para
 * no quedar en un ciclo si el archivo falta por otra razón.
 */
export function reloadForNewVersion(url: string): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOADED_KEY) || 0);
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  } catch {
    /* sin sessionStorage: se recarga igual */
  }
  location.assign(url);
  return true;
}
