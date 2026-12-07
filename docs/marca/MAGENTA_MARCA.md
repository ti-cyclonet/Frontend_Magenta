# Magenta: decisiones de marca para el desarrollo

> Documento de traspaso desde el diseño de marca hacia el desarrollo de la app.
> Fuente de diseño: lienzo "Logo Magenta" (Claude Design). Fecha: 2 de diciembre de 2026.
> Estado: **logo aprobado**. Decisiones 1 a 4 de la sección 7 **resueltas** el 2 de diciembre de 2026.

## 1. Producto

- **Nombre:** Magenta
- **Qué es:** app de gestión de mantenimiento (órdenes de trabajo y tareas de mantenimiento).
- **Ecosistema:** forma parte del ecosistema de aplicaciones **CycloNet**. Cuando un lineamiento del ecosistema CycloNet (autenticación, navegación compartida, estructura de repos, componentes comunes) entre en conflicto con este documento, **manda el ecosistema** en lo funcional y estructural; este documento manda en lo visual y la voz de Magenta.
- **Lema (tagline):** **Maintenance General Tasks**
  - Se escribe en inglés porque forma el acrónimo del nombre: **Ma**-**Gen**-**Ta**.
  - En el logo, cada sílaba del acrónimo lleva su color: "Ma" azul, "Gen" tinta y "Ta" oliva.

## 2. Público y voz

- **Público principal:** empresas de servicios técnicos y **sus técnicos de campo**.
  - Implicaciones para la app: se usa mucho en el celular, en la calle o en planta, a veces con guantes, con sol directo o con mala señal.
  - Por eso: objetivos táctiles de **mínimo 44 × 44 px**, alto contraste, flujos cortos y acciones principales a un toque. Conviene contemplar el trabajo sin conexión.
- **Tono:** **cercano y sencillo.**
  - Frases cortas, verbos de acción y nada de jerga innecesaria.
  - Ejemplos de botones: "Iniciar tarea", "Terminar", "Agregar foto". Evitar "Ejecutar procedimiento de cierre".
  - Mensajes de error que digan qué pasó y qué hacer: "No hay señal. Guardamos la tarea y la enviamos cuando vuelva la conexión."
- **Idioma de la interfaz:** **español** (el lema queda en inglés, ver arriba).
- **Trato: de USTED**, en toda la interfaz, los correos, las notificaciones y las tiendas, sin excepción.
  - Así sí: "Tome una foto del equipo", "¿Desea terminar la tarea?", "Su orden fue asignada".
  - Así no: "Toma una foto", "¿Quieres terminar?", "Tu orden".
  - Cercano y usted no se contradicen: la cercanía viene de las frases cortas y claras, no del tuteo.

## 3. Logo

Archivos en `docs/marca/assets/` (copia para la app en `public/brand/`):

| Archivo | Uso |
|---|---|
| `logo-magenta-claro.svg` | Logo principal sobre fondos claros |
| `logo-magenta-oscuro.svg` | Logo sobre fondos oscuros (#17151C) |
| `icono-app.svg` | Ícono de app, favicon y avatar |

**Construcción del logo:**
- Una **M** de trazo redondeado cuya pata derecha baja y sigue como **línea base** bajo el texto.
- La línea base termina en un **engranaje** que enmarca "nta". Es la referencia al mantenimiento.
- Texto "age" en tinta y "nta" en oliva, en **Fredoka SemiBold (600)**.

**Ícono de app:**
- Cuadrado redondeado en azul de marca **#2E90DB**, radio ≈ 22 % del lado (116 sobre 520).
- **M** y engranaje en blanco, con un punto amarillo **#E3E63F** bajo la M.

**Reglas de uso:**
- No cambiar los colores del logo, no deformarlo, no ponerle sombras ni degradados.
- *(Propuesta)* Área de protección: dejar alrededor un espacio libre de al menos la altura de la "M".
- *(Propuesta)* Tamaño mínimo del logo completo: 120 px de ancho en pantalla. Por debajo de eso se usa el ícono.
- ⚠️ **Nota técnica:** en los SVG, los textos "age" y "nta" son `<text>` con la fuente Fredoka. **Para producción hay que convertirlos a trazos (outlines)**, por ejemplo con Figma, Inkscape o Illustrator. Si no se convierten, se verán con otra fuente donde Fredoka no esté cargada.

## 4. Color

### Paleta de marca

| Token | Hex | Uso |
|---|---|---|
| `--mg-azul` | `#2E90DB` | Color principal de marca: logo, ícono, acentos, ilustraciones, íconos grandes |
| `--mg-azul-ui` | `#1D74AE` | **Aprobado.** Botones, enlaces y texto azul (5.05:1 con blanco) |
| `--mg-tinta` | `#1B1B1F` | Texto principal, "age" y "Gen" del logo |
| `--mg-oliva` | `#9A9A00` | Acento secundario: "nta" del logo, elementos decorativos |
| `--mg-gris` | `#5B5B66` | Texto secundario |
| `--mg-borde` | `#E6E6EA` | Bordes y divisores |
| `--mg-fondo` | `#FFFFFF` | Fondo claro |
| `--mg-fondo-suave` | `#F4F3F6` | Fondo alterno o de tarjetas |
| `--mg-amarillo` | `#E3E63F` | Punto del ícono, detalles puntuales |

### Modo oscuro

| Token | Hex | Uso |
|---|---|---|
| `--mg-oscuro-fondo` | `#17151C` | Fondo |
| `--mg-oscuro-azul` | `#5CC0F2` | Azul de marca sobre fondo oscuro |
| `--mg-oscuro-oliva` | `#D8DC3A` | Oliva o amarillo sobre fondo oscuro |
| `--mg-oscuro-texto` | `#FFFFFF` | Texto principal |
| `--mg-oscuro-texto-2` | `#B9B6C2` | Texto secundario |

### ⚠️ Accesibilidad (importante para la interfaz)

Contrastes medidos (WCAG AA pide 4.5:1 para texto normal y 3:1 para texto grande o íconos):

- Blanco sobre `#2E90DB` da **3.43:1**. **No sirve para botones con texto blanco** de tamaño normal (solo para íconos o texto ≥ 24 px).
  → Botones, enlaces y texto azul usan **`--mg-azul-ui: #1D74AE`** (5.05:1 con blanco). **Aprobado.**
  → `--mg-azul` queda para el logo, el ícono, las ilustraciones y los acentos sin texto encima.
- `#9A9A00` (oliva) sobre blanco da **3.0:1**. Úselo solo en decoración o en texto muy grande.
  → Para texto oliva use `#7F7F00` (4.25:1, solo texto ≥ 18 px) o `#6B6B00` (5.63:1, cualquier tamaño).
- Gris `#5B5B66` sobre blanco: 6.7:1 ✅. Tinta sobre blanco: 17:1 ✅.
- En modo oscuro todos los pares de la tabla pasan con holgura (≥ 8.8:1) ✅.
- No use el color como única señal de estado (pendiente, en curso, hecho): acompáñelo de un ícono o un texto.

**Azul unificado:** logo e ícono usan el mismo azul, `#2E90DB`. El valor anterior `#2E9BDB` queda descartado; si aparece en algún archivo, reemplácelo.

### Tokens listos (CSS)

```css
:root {
  --mg-azul: #2E90DB;          /* marca: logo, ícono, acentos */
  --mg-azul-ui: #1D74AE;       /* botones y enlaces con texto blanco */
  --mg-tinta: #1B1B1F;
  --mg-oliva: #9A9A00;
  --mg-oliva-texto: #6B6B00;
  --mg-gris: #5B5B66;
  --mg-borde: #E6E6EA;
  --mg-fondo: #FFFFFF;
  --mg-fondo-suave: #F4F3F6;
  --mg-amarillo: #E3E63F;
}
[data-theme="dark"] {
  --mg-fondo: #17151C;
  --mg-azul: #5CC0F2;
  --mg-oliva: #D8DC3A;
  --mg-tinta: #FFFFFF;
  --mg-gris: #B9B6C2;
  --mg-azul-ui: #5CC0F2;       /* en oscuro: azul claro con texto #17151C (8.86:1) */
}
```

## 5. Tipografía

- **Marca, títulos y encabezados:** **Fredoka**, pesos 500 y 600 (Google Fonts, licencia OFL).
  `https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&display=swap`
- **Lema y etiquetas de marca:** Fredoka 500, con espaciado de letra de 0.04em.
- **Texto de interfaz (cuerpo, tablas, formularios):** **Nunito Sans**, pesos 400, 600 y 700 (Google Fonts, licencia OFL). Es redondeada como Fredoka, pero legible en texto largo y en tablas.
  `https://fonts.googleapis.com/css2?family=Nunito+Sans:wght@400;600;700&display=swap`
  - Si el ecosistema CycloNet ya fija una fuente para el cuerpo de todas sus apps, prima la del ecosistema; Fredoka se mantiene para la marca.
  - Fredoka **no** se usa para el cuerpo de texto ni para las tablas.
- Tamaño mínimo de texto de interfaz en móvil: 16 px para el cuerpo y 14 px para las etiquetas.

## 6. Piezas de marca acordadas (por producir)

Se acordó producir estas piezas:
1. **Manual de marca**, a partir de este documento.
2. **Ícono de app y fichas de tienda** (App Store y Google Play: ícono, capturas y textos).
3. **Landing page del producto.**

Implicaciones para el desarrollo:
- Generar los íconos a partir de `icono-app.svg` en todos los tamaños requeridos: iOS 1024 px sin transparencia; Android adaptativo con capa de fondo #2E90DB y capa frontal con la M y el engranaje; favicon de 32 y 16 px; PWA de 192 y 512 px.
- La landing y la app deben compartir los tokens de la sección 4.

## 7. Registro de decisiones

| # | Decisión | Resultado |
|---|---|---|
| 1 | Trato en los textos | ✅ **Usted** |
| 2 | Unificar el azul de logo e ícono | ✅ Unificado en **#2E90DB** |
| 3 | Fuente de texto de interfaz | ✅ **Nunito Sans** (salvo que CycloNet fije otra) |
| 4 | Azul de interacción | ✅ **#1D74AE** aprobado |
| 5 | Logo con textos convertidos a trazos | ✅ Aprobado. ⏳ **En curso:** los SVG de `assets/` aún traen "age" y "nta" como `<text>`. Mientras se entregan las versiones en trazos, cargue Fredoka 600 donde se muestre el logo. |
