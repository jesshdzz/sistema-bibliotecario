# Cuenta inicial del administrador y permisos del catálogo: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que alguien con acceso al servidor promueva una cuenta registrada a `administrador`, y que el rol `bibliotecario` pueda crear títulos, agregar ejemplares, eliminar títulos y dar de baja ejemplares, sin poder editar.

**Architecture:** Un permiso nuevo `catalogo` en la lista blanca de `src/lib/permisos.ts` lo exigen las acciones de alta y baja del catálogo; `gestion` queda para editar. Las páginas solo reflejan los permisos (el formulario del título se vuelve de solo lectura). Un script en `scripts/cuentas/` cambia el rol con `pg`, en una transacción con su registro en `bitacora`, igual que el ETL de `scripts/migracion/`.

**Tech Stack:** Next.js 16 (server actions), TypeScript, `pg`, Vitest, Biome, PostgreSQL 17 (contenedor `sistema-bibliotecario-db-1`).

**Spec:** `docs/superpowers/specs/2026-12-14-cuenta-administrador-y-permisos-catalogo-design.md`

## Global Constraints

- Usa pnpm, nunca npm; no agregues dependencias. Si `pnpm` no está en el PATH, usa `node_modules/.bin/<herramienta>`.
- Texto de interfaz y mensajes en español de México; tablas y columnas en `snake_case` en español.
- Antes de tocar una vista, lee `.claude/skills/ui-design-system/SKILL.md`: solo tokens semánticos de DaisyUI, sin colores fijos, `font-mono` para códigos.
- Autoriza en el servidor: cada acción y cada página de `/admin` llama a `exigir(permiso)`; la interfaz oculta no protege.
- Contraseñas solo las maneja better-auth: el script no lee, escribe ni registra contraseñas.
- No hagas commits: el usuario los hace. No toques `.env`.
- La spec va antes que el código (`CLAUDE.md`): la tarea 1 actualiza la spec.

## Review Focus

- Un bibliotecario envía a mano el formulario de editar título o ejemplar: el servidor lo rechaza. Lo cubre `acciones.test.ts` (tarea 2).
- El rol `consulta` no obtiene `catalogo`. Lo cubre `permisos.test.ts` (tarea 1).
- El correo se escribe con mayúsculas o espacios: el script encuentra la cuenta igual. Paso de verificación de la tarea 3.
- El script se corre sobre alguien que ya es administrador: no cambia nada ni escribe en la bitácora, y sale con 0. Paso de verificación de la tarea 3.
- El correo no existe, o falta el argumento: sale con 1 sin cambiar nada. Paso de verificación de la tarea 3.

---

### Task 1: Permiso `catalogo` y spec

**Files:**
- Modify: `src/lib/permisos.ts`
- Test: `src/lib/permisos.test.ts`
- Modify: `docs/spec/06-preguntas-abiertas.md`, `docs/spec/02-catalogo-busqueda.md` (sección 1, primer párrafo), `docs/spec/05-requerimientos.md` (texto de RF-03), `docs/spec/01-dominio.md` (fila de permisos), `CLAUDE.md` (regla «Authorize on the server by role»)

**Interfaces:**
- Produces: `Permiso` incluye `"catalogo"`; `puede(rol, "catalogo")` es verdadero para `bibliotecario`, `administrador_bibliotecario` y `administrador`.

- [ ] **Step 1: Actualiza la spec**
  - `06-preguntas-abiertas.md`: primera fila de «Resueltas»: `| 2026-12-14 | Permisos del catálogo (reemplaza en parte la fila de roles del 2026-11-30) | El bibliotecario también da de alta títulos y ejemplares, elimina títulos (con las mismas reglas) y da de baja ejemplares. Editar títulos y ejemplares, la configuración y condonar sanciones siguen siendo del administrador bibliotecario y del administrador |`
  - `02-catalogo-busqueda.md`: la primera oración de la sección 1 pasa a «Dar de alta títulos y ejemplares, eliminar títulos y dar de baja ejemplares lo hace el personal (bibliotecario, administrador bibliotecario y administrador); editarlos es exclusivo del administrador bibliotecario y del administrador (2026-12-14).»
  - `05-requerimientos.md`, RF-03: «bibliotecario (lee y consulta), administrador bibliotecario (carga, edición y baja de libros; configuración)» pasa a «bibliotecario (consulta; da de alta y elimina en el catálogo), administrador bibliotecario (además edita libros; configuración)».
  - `01-dominio.md`, fila del rol `administrador_bibliotecario`: la lista de permisos pasa a `personal`, `catalogo`, `gestion`, `informes`.
  - `CLAUDE.md`: «`bibliotecario` = reads and consults, `administrador_bibliotecario` = catalogue writes and configuration» pasa a «`bibliotecario` = consults and adds or removes catalogue entries (create titles and copies, delete titles, retire copies), `administrador_bibliotecario` = also edits the catalogue and the configuration».

- [ ] **Step 2: Escribe la prueba que falla**

En `src/lib/permisos.test.ts`, `PERMISOS` pasa a `["personal", "catalogo", "gestion", "informes"]` y `MATRIZ` a:

```ts
bibliotecario: ["personal", "catalogo", "informes"],
administrador_bibliotecario: ["personal", "catalogo", "gestion", "informes"],
administrador: ["personal", "catalogo", "gestion", "informes"],
consulta: ["informes"],
```

(`usuario` y `otro` siguen sin permisos.)

- [ ] **Step 3: Verifica que falla**

Run: `node_modules/.bin/vitest run src/lib/permisos.test.ts`
Expected: FAIL (`puede(..., "catalogo")` lanza o devuelve falso).

- [ ] **Step 4: Agrega `catalogo: PERSONAL` a `PERMISOS` en `src/lib/permisos.ts`**

Comentario de una línea: «Alta de títulos y ejemplares, eliminar títulos y baja de ejemplares». El comentario de `gestion` pasa a «Editar títulos y ejemplares, configuración y condonar sanciones».

- [ ] **Step 5: Verifica que pasa**

Run: `node_modules/.bin/vitest run src/lib/permisos.test.ts`
Expected: PASS.

### Task 2: Aplicar los permisos en el catálogo

**Files:**
- Modify: `src/app/admin/catalogo/acciones.ts`
- Test: `src/app/admin/catalogo/acciones.test.ts` (nuevo)
- Modify: `src/app/admin/catalogo/page.tsx`, `src/app/admin/catalogo/[id]/page.tsx`, `src/app/admin/catalogo/[id]/formulario-titulo.tsx`, `src/app/admin/catalogo/[id]/eliminar/page.tsx`, `src/app/admin/catalogo/[id]/ejemplares/[ejemplarId]/page.tsx`

**Interfaces:**
- Consumes: permiso `"catalogo"` (tarea 1).
- Produces: `FormularioTitulo({ inicial, opciones, nuevo, soloLectura }: { …; soloLectura: boolean })`.

- [ ] **Step 1: Escribe la prueba que falla**

`src/app/admin/catalogo/acciones.test.ts`: con `vi.mock` de `@/lib/sesion` (`exigir: vi.fn(async (p) => { throw new Error(\`exigir:${p}\`) })`), `@/lib/catalogo`, `next/cache` y `next/navigation`, importa `./acciones` y, para cada fila, verifica que la acción pide ese permiso antes de hacer nada:

```ts
const TABLA = [
  ["crearTitulo", "catalogo"],
  ["agregarEjemplar", "catalogo"],
  ["eliminarTitulo", "catalogo"],
  ["darDeBajaEjemplar", "catalogo"],
  ["actualizarTitulo", "gestion"],
  ["actualizarEjemplar", "gestion"],
] as const;
// it.each(TABLA)("%s exige %s", …):
await expect(acciones[nombre](undefined, new FormData())).rejects.toThrow(`exigir:${permiso}`);
```

- [ ] **Step 2: Verifica que falla**

Run: `node_modules/.bin/vitest run src/app/admin/catalogo/acciones.test.ts`
Expected: FAIL en las cuatro filas de `catalogo` (hoy piden `gestion`); PASS en las dos de `gestion`.

- [ ] **Step 3: En `acciones.ts`, `crearTitulo`, `eliminarTitulo`, `agregarEjemplar` y `darDeBajaEjemplar` llaman a `exigir("catalogo")`**

`actualizarTitulo` y `actualizarEjemplar` siguen con `exigir("gestion")`.

- [ ] **Step 4: Verifica que pasa**

Run: `node_modules/.bin/vitest run src/app/admin/catalogo/acciones.test.ts`
Expected: PASS (6 pruebas).

- [ ] **Step 5: Ajusta las páginas**
  - `catalogo/page.tsx`: `gestiona` se reemplaza por `escribe = puede(rol, "catalogo")` (botón «Nuevo título» y columna «Acciones») y `edita = puede(rol, "gestion")`; el botón de cada fila dice «Editar» si `edita`, si no «Ver».
  - `[id]/page.tsx`: `exigir("catalogo")` y `edita = puede(usuario.rol, "gestion")`. Encabezado: «Nuevo título», «Editar título» o, sin `edita`, «Título». Pasa `soloLectura={!nuevo && !edita}` al formulario. En la tabla de ejemplares, «Editar» solo si `edita`; «Dar de baja», «Eliminar título» y `AltaEjemplar` se quedan para todos.
  - `formulario-titulo.tsx`: prop `soloLectura`. Los campos van dentro de `<fieldset disabled={soloLectura}>` (nativo, sin estilos nuevos); con `soloLectura`, la fila de botones muestra solo `<Boton href="/admin/catalogo" variante="texto">Volver</Boton>`.
  - `[id]/eliminar/page.tsx`: `exigir("catalogo")`.
  - `[id]/ejemplares/[ejemplarId]/page.tsx`: `exigir("catalogo")`; la `Tarjeta` con `EdicionEjemplar` solo si `puede(usuario.rol, "gestion")`; la de baja para todos.

- [ ] **Step 6: Verifica el conjunto**

Run: `node_modules/.bin/vitest run && node_modules/.bin/tsc --noEmit -p . && node_modules/.bin/biome check src/app/admin/catalogo src/lib/permisos.ts src/lib/permisos.test.ts`
Expected: todas las pruebas pasan, `tsc` sin salida, Biome sin errores en esos archivos (los 4 archivos de `src/` con imports sin ordenar ya fallaban antes y no son de esta tarea).

### Task 3: Script `pnpm cuenta:administrador`

**Files:**
- Create: `scripts/cuentas/administrador.ts`
- Modify: `package.json` (script), `docs/spec/01-dominio.md` (fila «Cuenta inicial del personal (administrador)»), `CLAUDE.md` (bloque de comandos)

**Interfaces:**
- Produces: comando `pnpm cuenta:administrador <correo>`; salida 0 si promovió o si ya era administrador, 1 si falta el argumento o el correo no existe.

- [ ] **Step 1: Escribe `scripts/cuentas/administrador.ts`**

Mismo estilo que `scripts/migracion/libros.ts` (`pg.Client` con `process.env.DATABASE_URL`, `try/finally` con `db.end()`, errores a `console.error` con `process.exitCode = 1`):
  - Sin argumento: «Uso: pnpm cuenta:administrador <correo>», salida 1.
  - `SELECT id, rol FROM "user" WHERE email = $1` con el correo recortado y en minúsculas. Sin fila: «No hay una cuenta con el correo <correo>: regístrala primero en /registro», salida 1.
  - `rol = 'administrador'`: «<correo> ya es administrador», salida 0, sin escribir nada.
  - Si no: `BEGIN`; `UPDATE "user" SET rol = 'administrador', updated_at = now() WHERE id = $1`; `INSERT INTO bitacora (accion, entidad, entidad_id, antes, despues) VALUES ('cambiar_rol', 'user', $1, $2, $3)` con `{"rol": <anterior>}` y `{"rol": "administrador"}`; `COMMIT` (`ROLLBACK` si falla). Mensaje: «<correo> ahora es administrador (antes: <rol anterior>)».
  - Comentario de cabecera: uso y que la persona se registra antes en `/registro` (la contraseña la maneja better-auth).

- [ ] **Step 2: Agrega a `package.json`**

`"cuenta:administrador": "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env scripts/cuentas/administrador.ts"`

- [ ] **Step 3: Verifica contra una base temporal**

Crea `cuenta_prueba` en el contenedor, aplica las migraciones con `DATABASE_URL=<url con /cuenta_prueba> node_modules/.bin/drizzle-kit migrate` e inserta un usuario de prueba (`id 'u1'`, `name 'Prueba'`, `email 'admin@prueba.mx'`). Corre el script con `DATABASE_URL` de esa base (sin `--env-file`) y comprueba:
  - Sin argumento: mensaje de uso, salida 1.
  - `nadie@prueba.mx`: mensaje de cuenta inexistente, salida 1.
  - `'  Admin@Prueba.MX '`: «ahora es administrador (antes: usuario)», salida 0; `rol = administrador` y una fila en `bitacora` con `accion = 'cambiar_rol'` y `usuario_id` nulo.
  - Otra vez con `admin@prueba.mx`: «ya es administrador», salida 0; sigue habiendo una sola fila en `bitacora`.

Al terminar, borra `cuenta_prueba`.

- [ ] **Step 4: Documenta**
  - `01-dominio.md`: la fila «Cuenta inicial del personal (administrador) | Pendiente» pasa a «Hecho (2026-12-14): la persona se registra en `/registro` y alguien con acceso al servidor corre `pnpm cuenta:administrador <correo>`; el cambio queda en `bitacora`. Las demás cuentas del personal, con RF-05».
  - `CLAUDE.md`, bloque de comandos: `pnpm cuenta:administrador <email>  # promote a registered account to administrador (initial account; logs to bitacora)`.

- [ ] **Step 5: Verificación final**

Run: `node_modules/.bin/biome check scripts/ && node_modules/.bin/tsc --noEmit -p .`
Expected: sin errores.
