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
- **Altas sin duplicados:** clientes, equipos, órdenes, costos y fotos se crean con un UUID generado en el teléfono; si se reintenta por mala señal, el backend devuelve el mismo registro.
- **Evidencias:** las fotos se reducen en el teléfono (máx. 1600 px, JPEG) y se suben de a una a `POST /work-orders/:id/evidence` (multipart); van a Cloudinary. Cada foto es de antes, durante o después, o de un ítem *foto* del checklist. La firma del cliente se dibuja en pantalla y se sube como PNG (`PUT /work-orders/:id/signature`) justo antes de terminar la orden. Componentes: `shared/evidence-photos.component.ts` y `shared/signature-pad.component.ts`.
- **Órdenes de Shotra:** un contrato firmado en Shotra llega como orden (`source=SHOTRA`, insignia "Shotra SHO-…"). Al terminarla, el valor es el acordado en Shotra (no se escribe) y Magenta le avisa a Shotra la entrega con el enlace del informe; la orden muestra si ya se avisó.
- **Fotos al portafolio de Shotra:** en una orden terminada, cada foto tiene un botón para llevarla al portafolio del técnico en Shotra (con confirmación, porque el portafolio es público). Viaja la misma imagen con el título de la orden y el equipo, sin datos del cliente; la foto queda marcada "En Shotra". Necesita señal.
- **Mantenimiento recurrente** (`shared/maintenance-plan.component.ts`, en la hoja de vida del equipo): cada N meses o semanas, próxima visita (fecha y hora), duración, con cuántos días de anticipación se crea la orden y título. El backend crea sola la orden preventiva (insignia *Recurrente*) y la pone en la agenda; el plan se puede editar, pausar o quitar.
- **Cobro en línea** (orden terminada → *Cobrar en línea*, y Mi cuenta → *Pagos en línea*): QR o enlace de Mercado Pago. Se enciende desde el backend; mientras tanto dice «Próximamente».
- **Indicadores** (`/indicadores`, desde Inicio → *Ver indicadores* y Mi cuenta): ganancia o pérdida y de dónde sale, órdenes terminadas, % a tiempo, respuesta en reparaciones, calificación y abiertas/atrasadas; utilidad por mes (barras de una serie, con tabla), clientes que más le dejan y fallas repetidas (2+ reparaciones del mismo equipo en 90 días). Periodo de 3, 6 o 12 meses; se actualiza solo.
- **Visitas planeadas en la Agenda:** junto a las órdenes, la Agenda pide `GET /maintenance-plans/visits` y muestra las fechas futuras de los mantenimientos recurrentes que aún no tienen orden, con borde punteado e insignia *Planeada*; llevan a la hoja de vida del equipo. Si no cargan (sin señal), la Agenda sigue con las órdenes.
- **Mis precios** (`/cuenta/precios`, `pages/account/prices.page.ts`): valores que el técnico usa a menudo (mano de obra, repuestos, desplazamiento, otros), en `GET/POST/PATCH/DELETE /cost-presets`. Al agregar un costo a una orden, *De mis precios* llena tipo, descripción, cantidad y valor, que se pueden ajustar; si escribe uno nuevo, *Guardar en mis precios* lo deja para la próxima. Editar un precio no cambia los costos ya registrados. Sin señal se eligen los precios guardados; crear o editar precios necesita señal.
- **Repuestos** (`/ordenes/:id/repuestos`, `pages/work-orders/parts.page.ts` y `part-orders.component.ts`): buscar, confirmar y seguir la compra a un almacén de InOut. El botón aparece solo si `GET /parts/availability` lo permite y hay señal. El precio lo pone el almacén en cada cambio, así que estas rutas no se guardan en el teléfono ni van a la cola; los pedidos ya hechos se ven sin señal dentro de la orden.
- **Refresco automático** (`core/refresh.service.ts`): Agenda, Inicio y Órdenes se vuelven a leer cada minuto mientras la app está a la vista, al volver a ella y al recuperar la señal, sin recargar la página ni borrar lo que se ve si falla. Así aparecen solas las órdenes que llegan de Shotra o se crean en otro equipo.
- **Agenda** (`/agenda`, `pages/agenda/`): las órdenes programadas por día, semana o mes, en hora de Colombia (semana de lunes a domingo). Día y semana van en una cuadrícula por horas (de 6 a. m. a 8 p. m., más si hay trabajos por fuera; los que se cruzan comparten el ancho); en el celular la semana es una lista por día. En el mes, tocar un día lo abre en la vista de día; tocar una hora libre crea una orden con esa fecha (`/ordenes/nueva?fecha=AAAA-MM-DDTHH:mm`). La vista y la fecha van en la URL (`?vista=semana&fecha=…`) y la vista elegida se recuerda en el teléfono. Usa `GET /work-orders?from&to` (hasta 200), que también queda guardado para ver la agenda sin señal.
- **Mapa del día** (`/agenda/mapa`, `pages/agenda/map.page.ts`): las órdenes de un día en el mapa, numeradas por hora y con su técnico; la empresa las asigna desde ahí. Las que no tienen punto salen aparte, con un enlace para marcarlo. El punto se marca en el cliente o en la orden (`shared/location-field.component.ts`). Leaflet se descarga solo al abrir un mapa (`core/map.ts`); las imágenes son del servidor público de OpenStreetMap, que exige mostrar la atribución y es para uso moderado: si crece el tráfico, contrate un proveedor de mapas y cambie ahí la dirección. Sin señal, la lista sigue funcionando.
- **Sin conexión** (`core/offline/`):
  - **Lecturas:** `offline.interceptor.ts` guarda en IndexedDB cada respuesta GET del backend (por usuario y URL) y, sin señal (o si no responde en 15 s), responde con lo guardado. Con señal, `OfflineService.prefetch()` deja en el teléfono las órdenes abiertas con su detalle, los tipos de equipo y el perfil. Las URL de las consultas deben ser estables para que sirva lo guardado (p. ej. fechas redondeadas al día).
  - **Cambios:** iniciar, pausar o cancelar, fotos, checklist, costos, firma y terminar pasan por `OfflineService.mutate()`: con señal se envían; sin ella se guardan en orden en la cola (`outbox`, con las fotos en `blobs`), la orden guardada se actualiza para verlos y se envían solos al volver la señal. El backend acepta los reenvíos (ids del teléfono) y toma la hora del teléfono para iniciar y terminar.
  - Si el backend rechaza un cambio, queda en el aviso de `shared/sync-status.component.ts` con *Descartar*, y se frenan los demás cambios de esa orden. Sin señal no se cierra la sesión; al cerrarla, se borra lo guardado (la cola se conserva para ese usuario).
  - **Altas sin señal:** crear clientes, equipos y órdenes también va por la cola (detrás de lo que esté pendiente, porque una orden puede depender de un cliente nuevo). Lo creado se guarda como detalle y se agrega a las listas guardadas que le correspondan; la orden muestra *Por enviar* hasta que el servidor le pone el código. La Agenda de un periodo nunca abierto con señal se arma con las órdenes guardadas en el teléfono.
- **Informe para el cliente:** en una orden terminada, *Enviar al cliente* crea un enlace (`POST /work-orders/:id/report-link`, vence a los 90 días) y lo manda por WhatsApp al celular del cliente, o lo copia. El cliente lo abre sin cuenta en `/informe/:token` (`public/report.page.ts`): lista de revisión, fotos, hallazgos, equipo y firma, y lo guarda en PDF con la impresión del navegador. **No muestra el valor cobrado, los costos ni la descripción interna.** Los clientes propios califican el trabajo una vez (1 a 5 estrellas y comentario); el técnico lo ve en la orden. El técnico puede desactivar el enlace. La página no se indexa y no envía el enlace como Referer; el interceptor no le pone token a `/public/`.
- **Foto de perfil del ecosistema:** vive en Authoriza (`GET`/`POST {authorizaUrl}/users/me/avatar`, con el token del técnico), así que la que tenga en Shotra u otra app de CycloNet sale aquí, y si la cambia en Magenta (Mi cuenta → *Cambiar foto*, reducida a 512 px) cambia en todas. Sin foto, o si no carga, se ven las iniciales. `core/avatar.store.ts` y `shared/avatar.component.ts`; el interceptor le pone el token solo a esa URL de Authoriza.
- **PWA:** se instala en la pantalla de inicio (`public/manifest.json`, íconos en `public/icons/`, sacados de `public/brand/icono-app.svg`). El service worker de Angular (`ngsw-config.json`, solo en el build de producción) guarda la app en el teléfono: abre rápido, con mala señal o sin ella, y una pestaña vieja ya no se queda sin sus archivos tras un despliegue. No guarda las respuestas del API (otro dominio). Cuando hay versión nueva, `shared/update-banner.component.ts` avisa y el técnico decide cuándo recargar (busca al volver a la app y cada 30 min).
  - El manifest se llama `.json`, no `.webmanifest`, porque la regla de reescritura de Amplify solo deja pasar esas extensiones.
  - Para probar el service worker en local: `npm run build` y servir `dist/frontend-magenta/browser` con fallback SPA en `localhost` (en `npm start` está apagado).

## Estructura

- `src/app/core/`: sesión (`auth.service`, `auth.interceptor`, `guards`), API (`api.service`, `models`), textos de estados (`labels`), formato en hora de Colombia (`format`), documentos legales (`legal`).
- `src/app/auth/`: ingresar, registro y verificación, activar Magenta, documentos legales.
- `src/app/shell/`: armazón (barra superior y navegación inferior en el celular, lateral desde 900 px).
- `src/app/pages/`: inicio, órdenes (lista, formulario, detalle con costos, terminar), clientes, equipos y cuenta (perfil, estado de cuenta).

Rutas en español: `/ingresar`, `/registro`, `/informe/:token` (pública), `/agenda`, `/agenda/mapa`, `/inicio`, `/ordenes`, `/clientes`, `/equipos`, `/cuenta`.

## Despliegue (AWS Amplify)

`amplify.yml` compila y publica `dist/frontend-magenta/browser`. En la consola de Amplify, la app necesita la regla de reescritura de SPA (todas las rutas sin extensión → `/index.html`, 200) y el dominio `magenta.cyclonet.com.co`. Ver la sección de despliegue en `CLAUDE.md`.

