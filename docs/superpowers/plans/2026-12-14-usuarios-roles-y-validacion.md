# Pantalla de Usuarios (RF-05 y RF-57): plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Conectar `/admin/usuarios` y su detalle a la tabla `user`: el personal valida y corrige el tipo declarado; el administrador cambia roles.

**Architecture:** Servicio `src/lib/usuarios.ts` con el patrón de `src/lib/catalogo.ts`: reglas puras arriba (probadas sin base), funciones con base en transacción con su fila en `bitacora`. Acciones de servidor en `src/app/admin/usuarios/acciones.ts` que llaman a `exigir`. Las páginas del prototipo se conectan al servicio sin cambiar su diseño.

**Tech Stack:** Next.js 16 (App Router, server actions), React 19, Drizzle ORM + `pg`, Zod, Vitest, Biome, DaisyUI 5.

**Spec:** `docs/superpowers/specs/2026-12-14-usuarios-roles-y-validacion-design.md`

## Global Constraints

- `exigir(permiso)` al inicio de cada página y cada acción; la interfaz oculta no protege. Ver y validar: `personal`. Cambiar rol: `roles` (solo `administrador`).
- Todo cambio en una transacción con su fila en `bitacora` (`entidad` `user`, `entidad_id` el id de la cuenta, `usuario_id` quien actúa); si no cambia nada, no se escribe.
- Textos en español de México. Etiquetas: roles «Usuario», «Bibliotecario», «Administrador bibliotecario», «Administrador», «Consulta»; tipos «Alumno», «Trabajador», «Público».
- Vistas: lee `.claude/skills/ui-design-system/SKILL.md`; solo primitivas de `src/components/ui/`, tokens semánticos, `Mono` para matrícula y número de trabajador; conserva el diseño del prototipo.
- Sin dependencias nuevas; usa `node_modules/.bin/<herramienta>` si `pnpm` no está en el PATH. Sin commits: los hace el usuario.
- La spec va antes que el código (tarea 1).

## Review Focus

- Alguien del personal se valida a sí mismo enviando el formulario a mano: el servidor lo rechaza. Paso 6 de la tarea 3.
- La matrícula o el número de trabajador ya están validados en otra cuenta: error en el campo que nombra esa cuenta, sin error 500. Paso 6 de la tarea 3.
- Un bibliotecario envía a mano el cambio de rol: se rechaza. `acciones.test.ts`, tarea 3.
- El último administrador se degrada, o lo degrada otro: se rechaza. Pruebas de `reglaRol` (tarea 2) y paso 6 de la tarea 3.
- Semestre vacío o no numérico («cinco») al validar un alumno: mensaje claro, nunca `NaN` guardado. Pruebas de `datosTipo`, tarea 2.

---

### Task 1: Spec y permiso `roles`

**Files:**
- Modify: `docs/spec/06-preguntas-abiertas.md`, `docs/spec/01-dominio.md`
- Modify: `src/lib/permisos.ts`
- Test: `src/lib/permisos.test.ts`

**Interfaces:**
- Produces: `Permiso` incluye `"roles"`; `puede(rol, "roles")` solo es verdadero para `administrador`.

- [ ] **Step 1: Actualiza la spec**
  - `06`: primera fila de «Resueltas»: `| 2026-12-14 | Validación del tipo de usuario (Q38, RF-57) | El bibliotecario valida el tipo en ventanilla y corrige lo declarado contra la credencial (matrícula, carrera, semestre o número de trabajador, y el tipo mismo). Nadie valida su propia cuenta. Cambiar roles es solo del administrador (RF-05) |`
  - `01-dominio`: en la fila de permisos, la lista pasa a `personal`, `catalogo`, `gestion`, `roles`, `informes`.
- [ ] **Step 2: Prueba que falla.** En `permisos.test.ts`, agrega `"roles"` a `PERMISOS` y a la lista de `administrador` en `MATRIZ` (ningún otro rol).
- [ ] **Step 3:** Run `node_modules/.bin/vitest run src/lib/permisos.test.ts`. Expected: FAIL.
- [ ] **Step 4:** En `permisos.ts`, `roles: ["administrador"]` con el comentario «Cambiar el rol de una cuenta (RF-05)».
- [ ] **Step 5:** Run `node_modules/.bin/vitest run src/lib/permisos.test.ts`. Expected: PASS.

### Task 2: Reglas puras: tipo y rol

**Files:**
- Modify: `src/lib/registro.ts`, `src/lib/auth.ts` (sin cambio de comportamiento)
- Create: `src/lib/usuarios.ts` (sección «Validación pura (sin BD)»)
- Test: `src/lib/registro.test.ts`, `src/lib/usuarios.test.ts`

**Interfaces:**
- Produces:
  - `datosRegistro(entrada, { dominios, carreras }: { dominios: Dominios | null; carreras: Carreras })`: con `dominios: null` no aplica la regla del dominio del correo. El registro (`auth.ts`) sigue pasando los dominios.
  - `type Rol = (typeof schema.rolUsuario.enumValues)[number]` y `type TipoUsuario = (typeof schema.tipoUsuario.enumValues)[number]`, exportados de `usuarios.ts`.
  - `datosTipo(entrada: Record<string, unknown>, carreras: Carreras): { datos: DatosTipo } | { error: string }`, donde `DatosTipo = { tipoSolicitado: TipoUsuario; matricula: string | null; carrera: string | null; semestre: number | null; numeroTrabajador: string | null }`. Recibe valores de `FormData` (texto): `semestre` vacío pasa como ausente y uno no numérico como `NaN`, para que el esquema del registro lo rechace. Usa `datosRegistro` con `dominios: null`.
  - `reglaRol(p: { actorId: string; objetivoId: string; rolActual: Rol; rolNuevo: Rol; administradores: number }): string | null`.

- [ ] **Step 1: Pruebas que fallan**
  - `registro.test.ts`: `test("sin dominios no exige correo institucional")`: alumno con `email: "a@gmail.com"` y `{ dominios: null, carreras }` devuelve `datos`; la prueba actual con dominios sigue rechazando el mismo correo.
  - `usuarios.test.ts`, `describe("datosTipo")`:
    - `{ tipoSolicitado: "alumno", matricula: "2021001101", carrera: "ICO", semestre: "5", email: "a@gmail.com" }` → `datos` con `semestre: 5`.
    - `semestre: ""` y `semestre: "cinco"` → `error` (sin `datos`).
    - `{ tipoSolicitado: "publico", matricula: "2021001101" }` → `datos` con `matricula`, `carrera`, `semestre` y `numeroTrabajador` en `null`.
  - `usuarios.test.ts`, `describe("reglaRol")`:
    - actor = objetivo, de `administrador` a `bibliotecario` → `"No puedes quitarte tu propio rol de administrador."`
    - otro administrador a `usuario` con `administradores: 1` → `"Debe quedar al menos un administrador."`
    - con `administradores: 2` → `null`; de `usuario` a `bibliotecario` → `null`.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/lib/registro.test.ts src/lib/usuarios.test.ts`. Expected: FAIL (`datosTipo` y `reglaRol` no existen; la prueba sin dominios falla).
- [ ] **Step 3:** Implementa los cambios de las Interfaces.
- [ ] **Step 4:** Run el mismo comando. Expected: PASS.

### Task 3: Servicio con base y acciones

**Files:**
- Modify: `src/lib/usuarios.ts` (sección «Servicio (BD)»)
- Create: `src/app/admin/usuarios/acciones.ts`
- Test: `src/app/admin/usuarios/acciones.test.ts`; verificación temporal `src/lib/usuarios.verifica.test.ts` (se borra al final de la tarea)

**Interfaces:**
- Consumes: `datosTipo`, `reglaRol`, `Rol`, `TipoUsuario` (tarea 2); `getCarreras()` (`src/lib/carreras.ts`); `type Errores` (`src/lib/catalogo.ts`); permisos `personal` y `roles`.
- Produces:
  - `type FilaUsuario = { id: string; nombre: string; correo: string; rol: Rol; tipoUsuario: TipoUsuario; tipoSolicitado: TipoUsuario; matricula: string | null; numeroTrabajador: string | null }`.
  - `type DetalleUsuario = FilaUsuario & { carrera: string | null; semestre: number | null }`.
  - `buscarUsuarios({ q, rol, pendientes, pagina, porPagina = 50 }: { q?: string; rol?: string; pendientes: boolean; pagina: number; porPagina?: number }): Promise<{ filas: FilaUsuario[]; total: number }>`.
  - `obtenerUsuario(id: string): Promise<DetalleUsuario | undefined>`.
  - `validarTipo({ id, entrada, usuarioId }: { id: string; entrada: Record<string, unknown>; usuarioId: string }): Promise<{ id: string } | { errores: Errores }>`.
  - `cambiarRol({ id, rol, usuarioId }: { id: string; rol: string; usuarioId: string }): Promise<{ id: string } | { errores: Errores }>`.
  - Acciones `validarTipo(estado: EstadoAccion, f: FormData)` y `cambiarRol(estado: EstadoAccion, f: FormData)` (`EstadoAccion` de `@/app/admin/catalogo/acciones`). Campos del formulario: `id`, `tipoSolicitado`, `matricula`, `carrera`, `semestre`, `numeroTrabajador`; y `id`, `rol`. Si sale bien: `revalidatePath` de la lista y del detalle, y `{ mensaje: "Tipo validado." }` o `{ mensaje: "Rol actualizado." }`.

- [ ] **Step 1: Prueba que falla.** `acciones.test.ts`, con el mismo patrón que `src/app/admin/catalogo/acciones.test.ts` (simula `exigir` lanzando `exigir:<permiso>`; también simula `@/lib/usuarios`, `next/cache` y `next/navigation`): `validarTipo` exige `personal` y `cambiarRol` exige `roles`.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/app/admin/usuarios/acciones.test.ts`. Expected: FAIL (no existe `./acciones`).
- [ ] **Step 3: Implementa el servicio y las acciones.**
  - `buscarUsuarios`: `ilike` sobre nombre, correo, matrícula y número de trabajador, escapando `\ % _` como `buscarTitulos`; `rol` solo si es un valor del enum; `pendientes` → `tipo_solicitado <> tipo_usuario`; orden por nombre; `total` con el mismo filtro.
  - `validarTipo`, en este orden:
    1. `id === usuarioId` → `{ errores: { form: "Otra persona del personal debe validar tu cuenta." } }`, sin tocar la base.
    2. `datosTipo` con `getCarreras()`; si da error → `{ errores: { form: <mensaje> } }`.
    3. En transacción: cuenta `FOR UPDATE` (si no existe, `{ errores: { form: "La cuenta no existe." } }`). Si los seis campos (`tipo_usuario`, `tipo_solicitado` y los cuatro datos) no cambian, termina sin escribir. Si no, `UPDATE` con `tipo_usuario` = `tipo_solicitado` = el tipo elegido, más los datos, y fila en `bitacora` (`accion` `validar_tipo`, antes y después de los seis campos).
    4. Violación `23505` de `user_matricula_alumno_uidx` o `user_numero_trabajador_uidx` → `errores.matricula` o `errores.numeroTrabajador`: «Ya está validada en la cuenta de <nombre> (<correo>).», buscando esa otra cuenta. Lee el `constraint` del error como en `errorUtm` de `catalogo.ts` (Drizzle lo envuelve en `.cause`).
  - `cambiarRol`: `rol` fuera del enum → `errores.rol` «Elige un rol válido.». En transacción: cuenta `FOR UPDATE`; si el rol es el mismo, termina sin escribir; si se quita un rol de administrador, `SELECT id … WHERE rol = 'administrador' FOR UPDATE` y cuenta las filas; `reglaRol` → `errores.rol`. Si pasa, `UPDATE` y fila en `bitacora` (`accion` `cambiar_rol`, antes y después del rol).
- [ ] **Step 4:** Run `node_modules/.bin/vitest run src/app/admin/usuarios/acciones.test.ts`. Expected: PASS.
- [ ] **Step 5: Escribe la verificación temporal** `src/lib/usuarios.verifica.test.ts`, que solo corre con `DATABASE_URL` de una base temporal `usuarios_prueba` (créala y aplica las migraciones con `drizzle-kit migrate`, como en el plan anterior). Inserta cuentas `admin1` y `admin2` (`administrador`), `bib1` (`bibliotecario`) y `ana` y `beto` (`publico`, con `tipo_solicitado` `alumno`). Casos:
  - `buscarUsuarios({ pendientes: true, pagina: 1 })` → `ana` y `beto`; `q: "%"` → ninguna.
  - `bib1` valida a `ana` como alumno con matrícula `2021001101` → `rol` intacto, `tipo_usuario` `alumno`, una fila `validar_tipo`. Repetirlo no agrega filas.
  - `bib1` valida a `beto` con la misma matrícula → `errores.matricula` contiene el nombre de `ana`.
  - `bib1` se valida a sí mismo → `errores.form`.
  - `admin1` pasa a `bib1` a `administrador_bibliotecario` → aplicado, con una fila `cambiar_rol`.
  - `admin1` degrada a `admin2` → aplicado; luego `admin1` se degrada a sí mismo → error y sigue siendo `administrador`.
- [ ] **Step 6:** Run `DATABASE_URL=<url de usuarios_prueba> node_modules/.bin/vitest run src/lib/usuarios.verifica.test.ts`. Expected: PASS. Después borra el archivo y la base `usuarios_prueba`.

### Task 4: Pantallas

**Files:**
- Modify: `src/lib/biblioteca.ts` (etiquetas), `src/app/admin/usuarios/page.tsx`, `src/app/admin/usuarios/[id]/page.tsx`
- Create: `src/app/admin/usuarios/[id]/formularios-usuario.tsx` (cliente)
- Modify: `docs/spec/05-requerimientos.md`, `docs/spec/README.md`

**Interfaces:**
- Consumes: `buscarUsuarios`, `obtenerUsuario`, `FilaUsuario`, `DetalleUsuario` (tarea 3); acciones `validarTipo` y `cambiarRol`; `getCarreras()`.
- Produces: `ROLES: Record<Rol, string>` y `TIPOS_USUARIO: Record<TipoUsuario, string>` en `biblioteca.ts`; componentes cliente `ValidarTipo({ usuario, carreras }: { usuario: DetalleUsuario; carreras: Carreras })` y `CambiarRol({ id, rol }: { id: string; rol: Rol })`.

- [ ] **Step 1: Lista.** `exigir("personal")`. Filtros `q`, `rol` (opciones de `ROLES`) y casilla `pendientes=1` (`Grupo`/`Opcion`). Paginación como `src/app/admin/catalogo/page.tsx`. Columnas: Nombre (enlace) y correo · Matrícula / nº trab. (`Mono`, la que haya) · Tipo (`TIPOS_USUARIO`; si está pendiente, «· pide <tipo>») · Rol (`ROLES`) · Préstamo vigente («Ninguno», con `// shortcut: sin préstamos hasta circulación (RF-18)`). Sin columna de multas; descripción «Cuentas registradas: tipo validado, rol y préstamo vigente.».
- [ ] **Step 2: Detalle.** `exigir("personal")`; `notFound()` si no existe. Encabezado con el nombre, sin el botón de bloqueo. `dl` con `Dato`: Correo, Rol, Tipo y «Declaró» (tipo · matrícula · carrera · semestre, o número de trabajador). Sección «Tipo de usuario»: si es la propia cuenta, `Alerta` informativa «Otra persona del personal debe validar tu cuenta.»; si no, `ValidarTipo` (`Segmentado` o `Grupo` para el tipo; muestra los campos de ese tipo; `CampoAccion` para los errores por campo; botón «Validar tipo»). Sección «Rol» solo si `puede(usuario.rol, "roles")`, con `CambiarRol` (`Selector` con `ROLES`; botón «Cambiar rol»). Préstamo vigente e historial con `TablaPrestamos` y listas vacías (mismo `shortcut:`). Sin la sección de multas.
- [ ] **Step 3: Estados en la spec.** `05`: RF-57 «hecho: el personal valida y corrige el tipo en `/admin/usuarios/[id]`; nadie valida su propia cuenta»; RF-05 «en curso: el administrador da y quita roles en `/admin/usuarios/[id]`; el restablecimiento de contraseña queda con RF-56». `README`, paso 1: «faltan RF-04, RF-56 y el restablecimiento de RF-05».
- [ ] **Step 4: Verificación.** Run `node_modules/.bin/next typegen && node_modules/.bin/tsc --noEmit -p . && node_modules/.bin/vitest run && node_modules/.bin/biome check src/app/admin/usuarios src/lib/usuarios.ts src/lib/usuarios.test.ts src/lib/biblioteca.ts src/lib/registro.ts src/lib/registro.test.ts src/lib/permisos.ts src/lib/permisos.test.ts src/lib/auth.ts`. Expected: sin errores y todas las pruebas pasan. Revisar las pantallas en el navegador queda como prueba manual del usuario.
