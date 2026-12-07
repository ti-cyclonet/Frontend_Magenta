# MAGENTA: Frontend

App web de **Magenta** (*Maintenance General Tasks*) para técnicos de mantenimiento: órdenes de trabajo, clientes, equipos (hoja de vida), cierre con lista de revisión y estado de cuenta de la comisión. Pensada primero para el celular.

Angular 18 (standalone, SPA sin SSR) + Bootstrap Icons. Sin Bootstrap CSS: los estilos son propios, con los tokens de marca `--mg-*` (`src/styles/magenta-tokens.css`, `docs/marca/MAGENTA_MARCA.md`).

## Comandos

```bash
npm install
npm start        # http://localhost:4200, contra Authoriza (3000) y Backend_Magenta (4300) locales
npm run build    # producción: dist/frontend-magenta/browser
```

## Cómo se conecta

| Qué | Desarrollo (`environment.ts`) | Producción (`environment.prod.ts`) |
|---|---|---|
| Authoriza (login, registro, renovación) | `http://localhost:3000/api` | `https://api.cyclonet.com.co/api/auth` |
| Backend de Magenta | `http://localhost:4300/api` | `https://api.cyclonet.com.co/api/magenta` |
| FactoNet (pago de facturas) | `http://localhost:4202` | `https://billing.cyclonet.com.co` |

- **Sesión:** `POST /auth/login` con `applicationName: 'Magenta'` (rol `tecnicoMagenta`). El token dura 1 hora: el interceptor lo renueva con `/auth/renew` antes de que venza, o una vez tras un 401. Si Authoriza no lo renueva, se cierra la sesión.
- **Registro:** `register-magenta` + código de verificación (`verify-magenta`). Una cuenta CycloNet existente activa Magenta con `activate-magenta`. Ambos envían la aceptación de términos y de datos con su versión (`src/app/core/legal.ts`).
- **Altas sin duplicados:** clientes, equipos, órdenes y costos se crean con un UUID generado en el teléfono; si se reintenta por mala señal, el backend devuelve el mismo registro.

## Estructura

- `src/app/core/`: sesión (`auth.service`, `auth.interceptor`, `guards`), API (`api.service`, `models`), textos de estados (`labels`), formato en hora de Colombia (`format`), documentos legales (`legal`).
- `src/app/auth/`: ingresar, registro y verificación, activar Magenta, documentos legales.
- `src/app/shell/`: armazón (barra superior y navegación inferior en el celular, lateral desde 900 px).
- `src/app/pages/`: inicio, órdenes (lista, formulario, detalle con costos, terminar), clientes, equipos y cuenta (perfil, estado de cuenta).

Rutas en español: `/ingresar`, `/registro`, `/inicio`, `/ordenes`, `/clientes`, `/equipos`, `/cuenta`.

## Despliegue (AWS Amplify)

`amplify.yml` compila y publica `dist/frontend-magenta/browser`. En la consola de Amplify, la app necesita la regla de reescritura de SPA (todas las rutas sin extensión → `/index.html`, 200) y el dominio `magenta.cyclonet.com.co`. Ver la sección de despliegue en `CLAUDE.md`.

Pendiente: evidencias (fotos y firma), trabajo sin conexión y puente con Shotra.
