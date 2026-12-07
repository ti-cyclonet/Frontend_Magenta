/**
 * Desarrollo: Authoriza (3000) y el backend de Magenta (4300) en local.
 * `authorizaUrl` termina antes de "/auth": las rutas se piden como
 * `${authorizaUrl}/auth/login`, igual que en InOut (en producción nginx
 * quita el primer "/auth" de /api/auth/auth/...).
 */
export const environment = {
  production: false,
  authorizaUrl: 'http://localhost:3000/api',
  apiUrl: 'http://localhost:4300/api',
  /** Donde el técnico paga las facturas de comisión. */
  factonetUrl: 'http://localhost:4202',
  applicationName: 'Magenta',
};
