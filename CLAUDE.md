# CLAUDE.md

## Project

University library loan system, built as a social-service project at the vice-rectorate (2 developers, 3 librarians). The client's official name is "Departamento de Servicios Bibliotecarios, Documentales y Archivo Histórico de Minería" (the site name stays as is). Students request books from their own devices and pick them up at the desk within 30 minutes; librarians manage the catalogue (MARC 21 structure, LCC classification), the desk, sanctions and reports. Users register and sign in with email and password, like on any website; people outside the university can register too (Google-only access is not confirmed and is not a requirement). A new account is `publico`; librarians promote it to student or staff after validating the credential.

**Current state:** mostly a UI prototype (views built to show the design to the client). Wired to real data: authentication, the admin catalogue (`src/lib/catalogo.ts` + `src/app/admin/catalogo/`: create, edit and delete titles; add, edit and retire copies; in transactions, logged to `bitacora`; `src/lib/numeracion.ts` lists the free ficha and UTM numbers, leaving out those in `numero_apartado`, which only the legacy migration fills; `src/lib/open-library.ts` fetches the data of a book by ISBN to fill the empty fields of a new title, and saves nothing), the users screen (`src/lib/usuarios.ts` + `src/app/admin/usuarios/`: staff validate and correct the declared user type; only `administrador` changes roles), the configuration screens (`src/lib/parametros.ts` is the single registry of keys, `src/lib/configuracion.ts` saves them, the editable catalogues and the non-working days (`dia_no_habil`) + `src/app/admin/configuracion/`), the search and public record (`src/lib/busqueda.ts`, shared by `/catalogo` and `/admin/catalogo`; it relies on the SQL functions of `drizzle/0011_busqueda.sql` and on the `titulo_busqueda` table, kept up to date by the triggers of `drizzle/0014_texto_busqueda.sql`), the statistics (`src/app/admin/estadisticas/`, filters in the URL: holdings in `src/lib/estadisticas.ts`; loans in `src/lib/circulacion.ts`, whose `librosPrestados` is the only union of `prestamo` and `prestamo_heredado`, one row per lent book, always as a subquery and never in a `with`, which PostgreSQL would scan once per title) and the legacy migration, phases 1 (books) and 2a (loan history without personal data, in `prestamo_heredado`: only the ETL writes it, and it never belongs to a user). `src/lib/prestamos.ts` is the loan service (deliver, return, held credential, recalculation of due dates): `cambiarEstado`, private to it, is the only code that writes loan states, and `vencido` is never stored, so read, filter and count states with `estadoVisible()`, never with the column. Online requests work end to end (design in `docs/superpowers/specs/2026-12-27-solicitud-en-linea-design.md`). The person gathers title and volume pairs from the public record into a device cookie, sets nothing aside until confirming in `/solicitud`, and cancels in `/perfil`: `src/lib/solicitudes.ts` holds the cookie and `situacion()`, the single source of what stops someone from requesting, shown before they choose books; `solicitar` checks it all again and returns the existing request when the same one is repeated. The new-loan screen opens the request of the person or folio and hands it over (`entregar` with `apartado`, `cancelar`). An expired request may still be stored as `pre_prestamo`, because there is no scheduled job: to show or filter a copy use `estadoEjemplarVisible()`, and every operation that writes loans or copies starts with `cerrarVencidas()`. The desk works: direct loans (`/admin/prestamos/nuevo`; `src/lib/sugerencias.ts` suggests people and copies while typing, and the student card is a QR whose text is not known yet, see `leerCredencial` and spec Q22) and returns (`/admin/devoluciones`), both wrapped in `Mostrador` (`src/app/admin/prestamos/mostrador.tsx`), and every loan view reads from `listarPrestamos`. A delivered loan keeps the user type, `carrera` and `semestre` the person had that day: statistics read those, never the ones in `user`. Sanctions and the other reports are not wired yet; the sanction parameters can be edited but nothing reads them. `prestamo.ventana_recogida_min` is one value for every day, edited with the opening hours. `src/lib/horario.ts` holds the pure operations on the opening hours (one block per day) and `src/lib/atencion.ts` what the home page says about them. `src/lib/plazos.ts` computes pickup limits and due dates (pure functions). Adding a non-working day or saving the opening hours moves the due dates of delivered loans and cancels the requests that can no longer be picked up, in the same transaction (spec 03, Plazos).

## Commands

```bash
pnpm test:db  # integration tests against PostgreSQL (needs the compose.yaml container); drops and recreates the `biblioteca_test` database on every run
pnpm test:navegador  # Playwright on the installed Chrome: builds the app, serves it on port 3217 and drops and recreates `biblioteca_navegador_test`. Not in CI
pnpm migracion:libros <dump> [--reemplazar] [--excluir=<file>]  # legacy library migration, phase 1 (books); loads the dump into schema `legacy`, then fills titulo/ejemplar and writes <dump>.conflictos.csv next to the dump. --excluir: one ficha number per line to leave out (Q36)
pnpm migracion:prestamos <dump> [--reemplazar]  # legacy migration, phase 2a (loan history); run it after migracion:libros, which empties it with --reemplazar. Fills prestamo_heredado and writes <dump>.prestamos.conflictos.csv. While that table is empty, no migrated title can be deleted
pnpm cuenta:administrador <email>  # promote a registered account to administrador (initial staff account; logs to bitacora)
```

Tests: vitest, unit tests next to the code they cover. `acciones.test.ts`, next to the server actions in `src/app/admin/*/`, mocks `exigir` to check that each action asks for the right permission. `pnpm test` never touches the database. `pnpm test:db` (`tests/db/`, config in `vitest.db.config.mts`) covers what only PostgreSQL can prove: constraints, triggers and concurrent operations. It applies every migration from scratch, ignores `DATABASE_URL` (override with `DATABASE_URL_TEST`) and refuses to run if the database name does not end in `_test`. Add a case there when you add or change a constraint, a trigger or a lock. `libros.ts` and `prestamos.ts` in `scripts/migracion/` (the ETLs themselves) have no tests. `tests/navegador/` covers the desk screens as a barcode scanner uses them (add a case there when you add a control to them) and the online request at 375 px, from the person's phone to the desk.

Drizzle: after changing `src/db/schema/`, run `pnpm db:generate` and commit the SQL in `drizzle/`. Never edit an applied migration. CI fails if schema and migrations differ.

## Stack

- Next.js 16 (App Router) — read `node_modules/next/dist/docs/` before writing Next.js code; this version may differ from training data

## Architecture

**Database** (`src/db/`):

- `src/db/schema/auth.ts`: edit by hand (the better-auth CLI is not installed) and keep it in sync with `user.additionalFields` in `src/lib/auth.ts`
- `src/db/schema/dominio.ts`: the "datos anexos" columns of titulo (`DATOS_ANEXOS` in `src/lib/biblioteca.ts`) are one text field per role, several people separated by `;`. Only the triggers write `titulo_busqueda`, so a new searchable field must be added to `refrescar_busqueda` in a new migration

**Env**: `.env.example` (dev) and `.env.prod.example` (production) are templates: keep them in sync when adding vars.

## Specification (read before building)

The functional specification lives in `docs/spec/` (written in Spanish). Start with `docs/spec/README.md`, then read the file for your area before writing code.

- The spec is the source of truth for the domain. The initial schema predates it: where `src/db/schema/dominio.ts` disagrees with `docs/spec/01-dominio.md`, follow the spec and propose the schema change (with a migration) instead of bending the spec to the code. Ask before dropping tables that hold data.
- `docs/spec/06-preguntas-abiertas.md` lists open questions, each with a default proposal. If your task depends on one, use the default, keep it isolated and configurable, and say so in your reply. If there is no default, ask.
- Do not fill gaps with assumptions and do not invent APIs, methods, libraries or settings. If you are unsure about Next.js 16, Drizzle or better-auth, check the installed docs or the official documentation.
- If a client decision changes, update `docs/spec/` first, then the code.

## Project rules

- Use pnpm, never npm. Pin exact versions (`pnpm add <package>`) and do not upgrade dependencies on your own.
- A deactivated catalogue value is never offered again but whoever already has it keeps it: use `OpcionesCatalogo` in selects, and pass the previous value when validating an edit.
- Nothing from the library regulation is hardcoded. Business values (pickup window, max books per loan, hours, sanction table, categories, languages…) live in the `parametro` table and editable catalogue tables, managed from a configuration screen by the librarians. See `docs/spec/04-informes-configuracion.md`.
- Enforce critical invariants in the database (unique and partial indexes, constraints) and the rest in the service layer inside a transaction.
- Authorize on the server by role (`usuario`, `bibliotecario` = consults and adds or removes catalogue entries (create titles and copies, delete titles, retire copies), `administrador_bibliotecario` = also edits the catalogue and the configuration, `administrador` = everything, `consulta` = read-only viewer; see spec Q38). Permissions are a whitelist in `src/lib/permisos.ts`; call `exigir(permiso)` from `src/lib/sesion.ts` at the top of every admin page and every server action, never only in a layout (layouts do not protect their pages) and by user type (`alumno`, `empleado`, `profesor`, `publico`: public users never take books home). Role and user type are assigned by staff, never by the user at sign-up (the user only declares the requested type in `tipo_solicitado`; the account stays `publico` until validated). Never rely on hidden UI.
- There is no SMTP yet (spec Q23): do not make sign-up, email verification or password reset depend on sending email. Passwords are handled only by better-auth; never store or log them. Rate-limit sign-in and sign-up.
- Store timestamps in UTC and display them in `America/Mexico_City`.
- UI copy is in Mexican Spanish. Domain tables and columns use Spanish `snake_case` names (`numero_ficha`), as in the spec.
- The prototype views are the visual reference approved for the client: when wiring them to real data, keep their layout and design-system rules unless asked to change them.
- Do not commit unless asked. Never commit `.env` or secrets.

## Glossary (do not confuse these)

- **Título** (title): the work, one bibliographic record. It has a **número de ficha**: unique per title, assigned by the system or picked from the free ones when the title is created, immutable afterwards.
- **Ejemplar** (copy): a physical copy. Each copy has its own **número UTM**, which is also its barcode: assigned by hand by the librarians, editable, unique among live copies, and reusable once freed.
- **Clasificación (LCC)**: the Library of Congress Classification call number, e.g. `PQ2226 .C65 D8`. Not the same as the category.
- **Categoría** (category): one of Consulta, Tesis, Posgrado, INEGI, Libros y revistas (an editable list). "Consulta" is for in-library use only.
- **Préstamo vivo** (live loan): `pre_prestamo` or `activo`. A user can have only one. `vencido` is how an `activo` past its due date is shown, not a stored state.
- **Tipo de usuario** (user type): `alumno`, `empleado` (non-teaching staff), `profesor` or `publico`. Empleado and profesor (`esTrabajador` in `src/lib/biblioteca.ts`) share the número de trabajador, unique across both. Distinct from the role (what the person can do in the system).

## UI & Design System Enforcement (CRITICAL)

Whenever you create, edit, or refactor any UI component, page, or layout, you MUST read and strictly follow `.claude/skills/ui-design-system/SKILL.md` before writing code.

### Non-Negotiable UI Rules:

1. **Zero Hardcoded Colors:** NEVER use Tailwind palette utilities like `bg-red-500`, `text-gray-800`, `border-slate-200`, or raw hex codes in JSX/TSX. Always use DaisyUI v5 semantic tokens (`bg-base-100`, `text-base-content`, `btn-primary`, `border-base-300`, etc.).
2. **Typography Discipline:** `Playfair Display` (`font-serif`) is strictly forbidden for body copy, tables, inputs, buttons, and catalog metadata (ISBN, call numbers). Use `Source Serif 4` (`font-sans`) for UI/reading and `JetBrains Mono` (`font-mono`) for library classification codes.
3. **Single Theme:** `biblioteca-light` is the only theme. There is no dark theme (removed on 2026-12-14): do not add one, nor a theme switch, nor `dark:` classes.
