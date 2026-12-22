# Magenta: Frontend

**Magenta** (*Maintenance General Tasks*) es la app de gestión de mantenimiento del ecosistema de aplicaciones **CycloNet**.

- Carpeta del proyecto: `C:\xampp\htdocs\CycloNet\Magenta`. Aquí van este repositorio y los demás del producto.
- Repositorio: https://github.com/ti-cyclonet/Frontend_Magenta
- Stack: Angular 18 standalone (SPA, sin SSR) y Bootstrap Icons. Sin Bootstrap CSS ni Font Awesome: estilos propios en `src/styles.css` con los tokens `--mg-*`.

## Identidad de marca: léala antes de tocar la interfaz

La fuente de verdad es **`docs/marca/MAGENTA_MARCA.md`**. El logo está aprobado y las decisiones están cerradas. Lo esencial:

- **Público:** empresas de servicios técnicos y **sus técnicos de campo**. Se diseña primero para el celular: objetivos táctiles de mínimo 44 × 44 px, alto contraste y flujos cortos. Conviene contemplar el trabajo con mala señal.
- **Voz:** cercana y sencilla, **siempre de USTED** ("Tome una foto", "¿Desea terminar la tarea?"). Nunca tutear.
- **Idioma:** la interfaz va en español. El lema *Maintenance General Tasks* se deja en inglés.
- **Colores:** use los tokens de `src/styles/magenta-tokens.css` (variables `--mg-*`). No escriba valores hex sueltos en los componentes.
  - `--mg-azul` `#2E90DB` es el color de marca. **No lleva texto blanco encima** (3.43:1).
  - `--mg-azul-ui` `#1D74AE` es para botones y enlaces con texto blanco.
  - La oliva `#9A9A00` es solo decorativa. Para texto oliva use `--mg-oliva-texto`.
  - El modo oscuro se activa con `[data-theme="dark"]`.
- **Tipografía:** **Fredoka** (500/600) solo para la marca y los títulos; **Nunito Sans** (400/600/700) para todo lo demás. Si el ecosistema CycloNet fija otra fuente común para el cuerpo, prima esa.
- **Logo e ícono:** están en `public/brand/`, con los originales en `docs/marca/assets/`. No los recolore ni los deforme.
  - ⏳ Los SVG del logo todavía traen "age" y "nta" como `<text>`. Hasta que se entreguen las versiones en trazos, cargue Fredoka 600 donde se muestre el logo.

## Arquitectura (frontend v1, diciembre de 2026)

La plantilla de Shotra se reemplazó por completo. Comandos, conexión con Authoriza y el backend, y estructura de carpetas: `README.md`.

- **Componentes:** standalone, con señales y el control de flujo `@if`/`@for`. Se cargan con `loadComponent` en `src/app/app.routes.ts` (rutas en español).
- **Estilos:** casi todo es global (`src/styles.css`, clases `mg-*`: `mg-page`, `mg-card`, `mg-item`, `mg-btn`, `mg-field`, `mg-badge`...). Los estilos de componente tienen un tope de 4 kB (`angular.json`). Los colores propios de la app que no son de la marca (estados ok/alerta/error, superficies del modo oscuro) están en `magenta-tokens.css`, marcados como propuestos.
- **Logo:** `src/app/shared/logo.component.ts` es el SVG de `public/brand/logo-magenta-claro.svg` en línea, con los colores de los tokens. Así usa la Fredoka de la página y en modo oscuro queda igual al logo oscuro. Respete el ancho mínimo de 120 px (alto ≥ 52).
- **Trato y estados:** todo de usted. Cada estado lleva ícono y texto además del color (`core/labels.ts`).
- **Mensajes:** `core/notice.service.ts`. `done('…')` avisa que algo quedó hecho (sin señal aclara que falta enviarlo) y `await confirm({ title, text, ok, danger })` pregunta antes de una acción delicada; no use `confirm()` ni `alert()` del navegador. Los errores se quedan en la pantalla con `mg-error`. Los avisos de Inicio están en `core/home-alerts.ts`.
- **Fechas:** siempre en hora de Colombia (`core/format.ts`), como el backend.
- **Altas:** con un UUID generado en el cliente (`newId()`), para que reintentar no duplique.
- **Pantallas de acceso:** el correo y los avisos pasan por el estado de navegación (`auth/nav-state.ts`), no por la URL.
- **Textos legales:** `core/legal.ts`. Los términos de Magenta son un borrador pendiente de revisión legal; la autorización de datos es copia exacta de la versión `cyclonet-datos-2026-09-25` (no la edite aquí).

## Despliegue

AWS Amplify con `amplify.yml` (artefactos en `dist/frontend-magenta/browser`). En la consola de Amplify hacen falta la regla de reescritura de SPA (`</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webp)$)([^.]+$)/>` → `/index.html`, 200) y el dominio `magenta.cyclonet.com.co`. Authoriza ya envía a los técnicos a `https://magenta.cyclonet.com.co/login` tras verificar el correo; esa ruta redirige a `/ingresar`.
