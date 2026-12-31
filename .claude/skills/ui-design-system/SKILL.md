---
name: ui-design-system
description: Design system rules, DaisyUI v5 semantic tokens, typography hierarchy, and component standards for the University Library web application.
model: sonnet
---

# University Library Design System (DaisyUI v5 + Tailwind v4)

## 1. Semantic Color Usage (Strict Mapping)

Never use raw Tailwind colors (`gray-*`, `red-*`, `amber-*`). Map every visual element to its semantic role:

- **Surfaces:**
  - `bg-base-200`: Main page canvas (`#F4F4F4`).
  - `bg-base-100`: Elevated cards, modals, search bars, inputs (`#FFFFFF`).
  - `bg-base-300`: Subtle hover states, table headers, skeleton loaders, dividers (`#E4E4E7`).
  - `text-base-content`: Primary readable text. Use `text-base-content/70` for secondary metadata (authors, publication year).

- **Brand & Actions:**
  - `primary` (`#6F060A`): Primary CTAs ("Buscar", "Solicitar Préstamo"), active navigation indicators, checked checkboxes/radios, and the main Navbar and auth side panel surfaces. Pair with `text-primary-content`; use `btn-secondary` for CTAs placed on a `primary` surface.
  - `secondary` (`#C3934F`): Institutional accents, special collection badges, top/bottom structural borders (`border-secondary`). **CRITICAL:** Because contrast against white is low, NEVER use `text-secondary` for small body text. Always pair `bg-secondary` with `text-secondary-content` (dark ink).
  - `accent` (`#1E6F50`): Digital access actions ("Leer en línea", "Descargar PDF") and physical availability status ("Disponible en sala"). Pair with `text-accent-content`.
  - `neutral` (`#0A1426`): Footer and high-contrast classification headers. Pair with `text-neutral-content`.
  - `hero-background` (`#0A1B3D`): Home hero and the search band of `/catalogo`, nowhere else. Pair with `text-neutral-content` and `btn-secondary`.

- **Semantic States (System Feedback):**
  - `info`: Library hours, reservation rules, search tips.
  - `success`: Loan confirmed, book returned, renewal successful.
  - `warning`: Due date approaching, pending library fine, high-demand item.
  - `error`: Item unavailable/checked out, overdue fine block, auth error. (Never confuse `error` with `primary`).

## 2. Typography Rules (`next/font/google`)

Configure fonts in `app/layout.tsx` via CSS variables (`--font-serif`, `--font-sans`, `--font-mono`).

- **`font-serif` (`Playfair Display`):**
  - **Allowed ONLY on:** Hero Display (`text-4xl` to `text-5xl`), Page Titles `<h1>` (`text-3xl`/`text-4xl`), Section Headings `<h2>` (`text-2xl`/`text-3xl`), and curated editorial quotes.
  - **Forbidden on:** Book titles inside search results, cards, tables, buttons, form labels, or numbers.
- **`font-sans` (`Source Serif 4`, with the `opsz` axis):**
  - **Default for everything else:** Body text (`text-base` / `16px`, `leading-relaxed`), card titles (`text-lg font-semibold`), metadata (`text-sm`), navigation, buttons, and inputs.
- **`font-mono` (`JetBrains Mono`):**
  - **Mandatory for:** Library Call Numbers / Signaturas topográficas (e.g., `QA76.73 .P98 2026`), ISBN/ISSN codes, loan folio IDs, and pagination counters (`text-[13px] font-medium`).

## 3. Geometry, Borders & Elevation

Maintain an authoritative, academic aesthetic. Avoid overly rounded "pill" shapes on interactive controls.

- **Radii (handled by DaisyUI theme vars):**
  - Cards & Modals: `rounded-box` (`8px`).
  - Buttons, Inputs, Selects: `rounded-field` (`6px`).
  - Checkboxes, Radios, Tag Badges: `rounded-selector` (`4px`).
  - Status Pills (e.g., "Disponible" dot badge): `rounded-full` is permitted ONLY for small status indicators.
- **Borders & Theme:**
  - Always add `border border-base-300` to `bg-base-100` cards, to separate them from the `bg-base-200` canvas.
  - `biblioteca-light` is the only theme. Never add a dark theme, a theme switch or `dark:` prefixes.

## 4. Layout & Component Blueprints

- **Max Container Width:** `max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8`.
- **Prose / Reading Width:** `max-w-[68ch]` for library regulations, thesis abstracts, and institutional history.
- **Navbar:** `bg-primary text-primary-content border-b-2 border-secondary min-h-[72px]`.
- **Catalog Search Layout:** no sidebar. `Buscador` on top, with the advanced search in a `<details>` below it (public page: `lg`, over the `bg-hero-background` band of the home hero; admin: `md`, inside a `tarjeta p-4` like every other admin search form), then `BarraResultados` (category tabs, result count, one-click filters, sort menu, removable active filters) and the results. Both live in `src/components/filtros-catalogo.tsx` and are shared by `/catalogo` and `/admin/catalogo`.
- **Buttons & Inputs Alignment:** Standard interactive controls must use default `md` sizing (`h-10` / `40px`). Only two places use `input-lg` + `btn-lg` (`h-12` / `48px`): the public search bars over `bg-hero-background` (home and `/catalogo`), and the scan field and «Entregar» of `/admin/prestamos/nuevo`.
- **Filter tabs:** `tabs tabs-border` inside a `-mx-3` wrapper; active `tab-active font-semibold text-primary`, the rest `text-base-content/70`.
- **Result count:** body size, number in `font-semibold`.
- **Public record (`/catalogo/[id]`):** title, then the availability card, then the record; from `lg` the card is a sticky right column. Links to it carry `volver` so «← Volver» returns to the same search.
- **Accessibility (WCAG 2.1 AA, required by the spec):** field borders, placeholders and disabled button text get their contrast in `globals.css`; do not lighten them per component. Every layout with the `Navbar` puts `id="contenido"` on its content, the target of «Saltar al contenido».
- **Column charts:** all columns must fit on desktop; a hidden tallest column makes the scale misleading.

## 5. Component Usage

Views compose the primitives in `src/components/ui/`; they never write DaisyUI control classes (`btn`, `input`, `select`, `textarea`, `badge`, `alert`, `fieldset`, empty-state `tarjeta p-6`) directly.

- `Boton` (`variante` solido|contorno|texto, `color`, `tamano`, `anchoCompleto`, `pista`, `bloqueo`, `ocupado`; `href` renders a Link), `clasesBoton` (button look on a non-button element).
- Tooltips (`src/components/ui/pista.tsx`): `pista` on a `Boton` whose label is not enough; `ConPista` around text or a badge (it adds a tab stop, so never on something repeated in every row); `Pista` for any other control. One short sentence that adds something the screen does not say. Never `title` nor DaisyUI `tooltip` (clipped inside tables, no keyboard or touch). Help needed to fill a field is visible text (`ayuda`), not a tooltip.
- Blocked actions: pass the reason as `bloqueo` (why, and when it will be possible); it disables the button and shows the reason in a tooltip. Never a bare `disabled` for a rule the user cannot see; `BotonEnviar` already does it.
- Work in progress: pass what is being done as `ocupado` ("Guardando…") while it lasts; it disables the button and replaces its label, with a spinner. `BotonEnviar` already does it (`ocupado` changes the text: "Eliminando…"). Outside a button, `Cargando` (`src/components/ui/cargando.tsx`) next to a text. If the request fails, the button must be usable again.
- `Campo` (`ayuda`, `error`, `obligatorio`), `Entrada`, `Selector`, `AreaTexto`, `Grupo` (`error`, `nombre`) + `Opcion` (radio/checkbox; `tarjeta`: framed and clickable all over, for a choice that carries an explanation), `Segmentado` (pick one), `Interruptores` (joined toggles, each on or off).
- `EntradaContrasena` (client component, `src/components/ui/entrada-contrasena.tsx`): every password field, inside `Campo`, with `aria-label` repeating its label (otherwise the button's name is added to it); never `Entrada type="password"`. It has a show/hide button and turns off spellcheck, autocapitalize and autocorrect. Setting a new password uses `CamposContrasenaNueva` (`src/components/campos-contrasena-nueva.tsx`): the password and its confirmation, with a live checklist of the rules in `src/lib/contrasena.ts` and of the match.
- `EntradaRestringida` (client component, `src/components/ui/entrada-restringida.tsx`): any field that only takes some characters, with `admite` (`digitos`, `isbn`, `anio`, `nombre`, `sinDigitos`; `src/lib/formatos.ts`). It drops the rest while typing or pasting, also in `type="number"`; the server still validates with the same rules. Fields that hold numbers legitimately (author, publisher, edition, subject) stay as `Entrada`.
- `EntradaNumero` (client component, `src/components/entrada-numero.tsx`): ficha or UTM number, inside `Campo`, with `aria-label` repeating its label. Empty it is the dashed slot of a label; filled, the label itself, with a button to take it off.
- `ConPlancha` (`src/components/plancha-etiquetas.tsx`): wraps the `numeroUtm` fields of one or more copies. Entering one opens the label sheet below, in the flow of the page (never a floating menu): the new label on the left, the free numbers on the right, consecutive ones joined in a strip with a `secondary` edge. Picking a label moves it to its field and goes on to the next empty one. With more than 4 copies it sticks to the bottom of the screen.
- `RevisionUtm` (same file as `ConPlancha`): inside `CampoAccion`, below each UTM `EntradaNumero`; says whether the typed number is free (`success`), taken (`error`) or needs confirmation (`warning`), 400 ms after typing stops. `CampoFicha` already includes its own.
- `Semana` (`src/app/admin/configuracion/semana.tsx`): the opening hours as one bar per day. Drag the bar or its edges; the edges of the chosen day are sliders for the keyboard, and the exact times are fields below. Solid `primary` is open for requests, `rayado` is pickup and return only.
- `HorarioAtencion` (`src/components/horario-atencion.tsx`): the home card. Today in large type, open or closed, and this week as a strip where consecutive days with the same hours share a segment. The dot never carries the state alone.
- `Calendario` (`src/app/admin/configuracion/dias-no-habiles/calendario.tsx`): two months (one on phones) to mark a range by dragging or with two clicks. It writes into the date fields, which stay as the keyboard path and the only source of the range. Each kind of day carries its color and a letter, never the color alone. Solid is saved; the range being marked is a light tint with an outline, in the color of the chosen kind («Otro» by default); today is a round number with «Hoy».
- `CampoFicha` (`src/components/campo-ficha.tsx`): the ficha of a new title, as catalogue cards, always in view. Never a native `<datalist>` nor a dropdown for these numbers.
- `FormularioAccion`: success messages and warnings (`avisos`) go away as soon as something else is captured; while a warning is in view, `BotonEnviar` is blocked and only the confirm button works. `avisarSinGuardar` asks before leaving with unsaved changes. `ocultarMensaje` when the page itself shows the message, in one place for all its actions: never leave two on screen.
- `Mostrador`, `CampoEscaneo`, `BotonMostrador` (`src/app/admin/prestamos/mostrador.tsx`): the desk screens, used with a barcode scanner that types and ends with Enter. Inside `Mostrador`, Enter only works in the scan field: it never submits from another control nor presses a button (click or Space do), and after marking a radio or checkbox the cursor goes back to the scan field. The button that lends or returns is always `BotonMostrador`.
- New loan (`src/app/admin/prestamos/nuevo/`): one question at a time on the left (`Paso`: `abierto`, folded when `hecho`, only announced when `pendiente`) and the slip that fills in on the right (`PapeletaNueva`, with a dashed `Hueco` for whatever is missing). `CampoBusqueda` is the scan field that also suggests while typing (`Sugerencia` inside `Sugerencias`, arrows to move); it has `form=""` so its Enter can never submit the form around it. `Resultado` says what happened with the last scan and carries the buttons that solve it; `suena` says it with sound.
- Handing over an online request (same screen): `ListaApartados` (`apartados.tsx`) goes below the scan field, never in the slip, where the sticky «Entregar» would cover it on a low screen. Each book is scanned or says what happened to it («No lo lleva», «No se encontró», both with «Deshacer»); while one is pending nothing can be handed over. When none is taken the same `BotonMostrador` cancels.
- `ActualizarSolo` (`src/components/actualizar-solo.tsx`): brings the data of a page every minute while it is visible, for lists that change on their own («Por recoger»). It keeps what is being typed and the cursor.
- `useFalta` / `Quedan` (`src/components/tiempo-restante.tsx`): time left until a limit, counted from the server's clock (`ahora` is the time when the page was drawn); at zero it refreshes the page. The limit itself is always written next to it. `CuentaRegresiva` (same file) is the person's version, with minutes and seconds and a bar; `Papeleta` already uses it for a request to pick up.
- «Mi solicitud» (`src/app/(usuario)/solicitud/`), used mostly on phones: check it at 375 px. What stops the person from requesting (`NoPuede`) replaces the button before they choose books. When a book runs out, the alert names it and «Quitar ese libro» replaces «Solicitar», so there is one thing to do. With books in the list, the navbar shows «Mi solicitud» outside the menu and hides the site name on phones.
- `Alerta` (`tono`), `Insignia` (`color`), `InsigniaEstado`/`InsigniaMulta`, `Tarjeta` (`acento`), `Vacio`, `Cifra`.
- `PestanasFormulario` (`src/components/pestanas-formulario.tsx`): sections of a long `FormularioAccion` as tabs; marks the tabs with missing required fields or errors and opens them when the server rejects something.
- `Encabezado` (`volver`: "← Volver" above the title, flush with the content; never on the right nor beside the title, which would indent it), `Seccion`, `Dato`, `Tabla` (`estrecha`: few short columns that must all fit on a phone), `Mono`, `Desplegable`, `Modal` (`ref`, `titulo`, `encabezado` to replace the visible title, `exito` for something already done, `acciones`, left out when the buttons belong to a form inside; open with `showModal()`, never `window.confirm`).

`className` on a primitive is for layout only (margins, width, grid/flex, `join-item`, responsive visibility). Color, size and typography go through props. DaisyUI classes inside primitives are full literal strings in maps (never `btn-${x}`).

| Case | Button |
| --- | --- |
| Primary action | `solido` `primary`, `md`; `anchoCompleto` only in narrow cards/columns |
| Final destructive confirmation | `solido` `error` |
| Header button that opens a destructive action | `contorno` `error` |
| Row action | `tamano="xs"`: `contorno` if it opens a page to edit or view, `solido` if it performs the main task of the screen (Entregar, Registrar devolución); destructive: `texto` `error`. Leave out a row action that most rows cannot use; if only some rows cannot, keep it with `bloqueo` |
| Cancel / Clear | `texto`, same size as the primary button next to it; clearing filters always reads "Limpiar" |
| Navigation | `href`; form submit: `type="submit"` |

## 6. Motion

Motion is part of the design: use it to answer an action, show that the system is working, connect two states, guide the eye or give a page its entrance. If an animation does none of these, leave it out.

- **Duration:** 100-200 ms for hover, press and color; 200-300 ms for something that appears or leaves; 300-450 ms for pages, panels and elements that travel; up to 700 ms for page entrances (including the stagger, 40-60 ms per item) and charts. Exits are shorter than entrances. Easing: `ease-suave`.
- **Entrances (load or scroll):** welcome on public pages, once per visit. On staff screens keep them short: they are seen all day. Never make the user wait: text and controls work from the first frame, and the main heading and the search box are never hidden at the start.
- **Hover:** cards may react only if the whole card is a link.
- **Loops:** only while something is loading or being saved.
- **Performance:** animate `opacity`, `translate`, `scale` and `rotate`, not `width`, `height` or `top` (`despliega` and `Fila` are the exceptions: what is below must follow).
- **`prefers-reduced-motion`:** `globals.css` already removes the movement from transitions and view transitions and keeps their fades and color changes. It does not cover CSS `animation` (put it inside `@media (prefers-reduced-motion: no-preference)`) nor `element.animate()` (check `matchMedia`, as `entrada-numero.tsx` does). The element's own style is its final, visible state: without animation nothing stays hidden.
- **Tools, in this order:** the utilities in `globals.css`, CSS, React `<ViewTransition>`, and an animation library when those cannot do it (springs, gestures, interruptible sequences).

What already exists:

| Case | Use |
| --- | --- |
| Page change | Automatic: `TransicionPagina`, in the layouts, crossfades |
| Waiting for a page (link, search, `router.push`) | Automatic: `BarraCarga`, in the root layout, after 150 ms. No `loading.tsx` where `EtiquetaLomo` travels: the fallback breaks the pair |
| Link that enters a detail page | `data-sentido="adelante"`; `Volver` already carries `atras`. Never `transitionTypes` on links: React 19.3 loses them in production |
| Results that change in place (filters, sort, page) | `Fundido` with `clave` = the criteria, around the empty state too |
| Active tab or nav link | `Indicador`: the underline slides; its `nombre` is unique per page |
| Same title in a list and in its record | `EtiquetaLomo` with `titulo={id}`: the spine label travels between them. Any other element: `Viaje` |
| Something appears after an action (message, fields) | class `aparece` |
| Bar of a chart | class `crece` with its origin and `--desde` (`origin-left [--desde:0_1]`), inside a `Fundido` if it has filters |
| Icon stroke that marks something as done | class `dibuja` on the `path`, with `pathLength={1}` |
| `<details>` | class `despliega`; as a menu, `Desplegable` (it already fades in and out) |
| Rows that are added and removed in a form | `useFilas` + `Fila` (`src/components/filas.tsx`): they open and close in place |
| Entrance of the home page | `estante` (spine labels settle one after another, only on the first load) and `asoma` (children appear as they scroll into view), both with `escalonado` for the order |
| Months of `Calendario` | They slide to the side chosen: `ViewTransition` + `addTransitionType` |
