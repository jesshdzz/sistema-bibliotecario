# Datos anexos en la captura y en la búsqueda: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** capturar los 10 datos anexos de un título y que las búsquedas los encuentren, junto con las materias y el contenido, también en el acervo migrado.

**Architecture:** 10 columnas de texto en `titulo`. Una tabla `titulo_busqueda` guarda un texto normalizado por título, que mantienen disparadores de la base. La caja general busca ahí y los filtros la usan como primer paso indexado. La migración de libros llena las columnas y se repite en la base local.

**Tech Stack:** Next.js 16, React 19, Drizzle 0.45 + PostgreSQL 17 (`unaccent`, `pg_trgm`), vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-12-15-datos-anexos-y-busqueda-design.md`

## Global Constraints

- No hacer commits ni agregar dependencias (`CLAUDE.md`). Usar `pnpm`.
- Nunca editar una migración aplicada: las nuevas son `0013` y `0014`.
- Solo primitivas de `src/components/ui/` y tokens de DaisyUI; textos en español de México.
- La búsqueda pública descarta los criterios del personal; los filtros nuevos son públicos.
- Las 10 columnas, en este orden: `coautor`, `traductor`, `editor`, `compilador`, `coordinador`, `asesor`, `ilustrador`, `prologo`, `prefacio`, `introduccion`.
- Las pruebas del repositorio no tocan la base. Lo que la necesite se comprueba en una base temporal `biblioteca_prueba`, que se borra al terminar.

## Review Focus

1. Cambiar el número de tomos o copias con UTM ya escritos: los que siguen en pantalla no se pierden (tarea 2).
2. Pulsar Enter en el número de copias: aplica el número, no envía el formulario (tarea 2).
3. Editar un título cambia sus materias con borrar e insertar en la misma transacción: el texto de búsqueda queda con las nuevas y sin las viejas (tarea 1).
4. Eliminar un título con materias: la cascada dispara el refresco de un título que ya no existe y no debe fallar (tarea 1).
5. Una inicial que parece número romano («Fomin, S. V.», «Luerssen, George V. II. …») no parte el nombre (tarea 4).

---

### Task 1: Spec, columnas y texto de búsqueda en la base

**Files:**
- Modify: `docs/spec/01-dominio.md`, `docs/spec/02-catalogo-busqueda.md`, `docs/spec/06-preguntas-abiertas.md`
- Modify: `src/db/schema/dominio.ts` (`titulo`, tabla nueva `tituloBusqueda`)
- Create: `drizzle/0013_*.sql` (generada), `drizzle/0014_texto_busqueda.sql` (a mano)

**Interfaces:**
- Produces: `schema.titulo.{coautor…introduccion}` (`text`, opcionales); `schema.tituloBusqueda` con `tituloId` (PK, FK a `titulo` con `onDelete: "cascade"`) y `texto` (`text`, no nulo).

- [ ] **Step 1: actualizar la spec.** En `02`: campos 23 a 32 (datos anexos) en la tabla de captura, «número de libros y de copias» en la sección 3, criterios nuevos en la sección 4 y datos anexos en la ficha (sección 5). En `01`: columnas y `titulo_busqueda`. En `06`: fila de decisión del 2026-12-15 (un campo por función; temas y encabezamientos son una sola lista).
- [ ] **Step 2: esquema.** Agregar las columnas y `tituloBusqueda` con dos índices GIN: `texto gin_trgm_ops` y `to_tsvector('spanish', texto)`. Quitar `titulo_busqueda_trgm_idx` y `titulo_busqueda_fts_idx` de `titulo`: ya nadie los usa.
- [ ] **Step 3: generar.** `pnpm db:generate`, y después `pnpm drizzle-kit generate --custom --name=texto_busqueda`.
- [ ] **Step 4: escribir `0014`:**

```sql
CREATE FUNCTION refrescar_busqueda(id_titulo uuid) RETURNS void LANGUAGE sql AS $$
  INSERT INTO titulo_busqueda (titulo_id, texto)
  SELECT t.id, normalizar(concat_ws(' ', t.titulo, t.autor_principal, t.mencion_responsabilidad,
    t.coautor, t.traductor, t.editor, t.compilador, t.coordinador, t.asesor, t.ilustrador,
    t.prologo, t.prefacio, t.introduccion,
    (SELECT string_agg(m.materia, ' ') FROM titulo_materia m WHERE m.titulo_id = t.id), t.contenido))
  FROM titulo t WHERE t.id = id_titulo
  ON CONFLICT (titulo_id) DO UPDATE SET texto = excluded.texto;
$$;
```

  Más dos funciones de disparador: `AFTER INSERT OR UPDATE ON titulo` (con `NEW.id`) y `AFTER INSERT OR UPDATE OR DELETE ON titulo_materia` (con `COALESCE(NEW.titulo_id, OLD.titulo_id)`), ambas `FOR EACH ROW`. Al final, `SELECT refrescar_busqueda(id) FROM titulo;` para lo que ya existe.
- [ ] **Step 5: comprobar en `biblioteca_prueba`** (crear, `DATABASE_URL=… pnpm db:migrate`, script de una sola vez en el scratchpad). Aserciones: insertar un título con coautor y materia deja ambos en `texto`; cambiar el traductor lo actualiza; borrar e insertar materias en una transacción deja solo las nuevas; borrar el título no falla y quita su fila.
- [ ] **Step 6:** `pnpm db:generate` responde que no hay cambios. `pnpm typecheck` pasa.

### Task 2: Captura y fichas

**Files:**
- Modify: `src/lib/biblioteca.ts`, `src/lib/catalogo.ts` (`TEXTOS`), `src/lib/parametros.ts` (`CAMPOS_EXIGIBLES`)
- Modify: `src/app/admin/catalogo/[id]/{formulario-titulo,ficha-titulo,formularios-ejemplar,page}.tsx`, `src/app/(usuario)/catalogo/[id]/page.tsx`
- Test: `src/lib/biblioteca.test.ts`, `src/lib/catalogo.test.ts`, `src/lib/parametros.test.ts`

**Interfaces:**
- Produces: `DATOS_ANEXOS` (`as const`, columna → etiqueta: Coautor, Traductor, Editor, Compilador, Coordinador, Asesor, Ilustrador, Prólogo, Prefacio, Introducción), `type DatoAnexo = keyof typeof DATOS_ANEXOS` y `filasEjemplares(libros: number, copias: number): { volumen: string; copia: string }[]`, todo en `src/lib/biblioteca.ts`.

- [ ] **Step 1: pruebas que fallan**

```ts
it("filasEjemplares: una fila por tomo y copia; el dato único queda vacío", () => {
  expect(filasEjemplares(1, 1)).toEqual([{ volumen: "", copia: "" }]);
  expect(filasEjemplares(1, 2).map((f) => f.copia)).toEqual(["1", "2"]);
  expect(filasEjemplares(2, 2)).toEqual([
    { volumen: "1", copia: "1" }, { volumen: "1", copia: "2" },
    { volumen: "2", copia: "1" }, { volumen: "2", copia: "2" },
  ]);
  expect(filasEjemplares(0, 3)).toEqual([]);
  expect(filasEjemplares(200, 200)).toHaveLength(200);
});
// catalogo.test.ts
it("valida los datos anexos como los demás textos", () => {
  const { datos, errores } = ficha({ coautor: " Brown, Jerry ", editor: " ", asesor: "NINGUNO" });
  expect(datos.coautor).toBe("Brown, Jerry");
  expect(datos.editor).toBeNull();
  expect(errores.asesor).toBe("Valor de relleno no válido.");
  expect(ficha({}, ["traductor"]).errores.traductor).toBe("Este campo es obligatorio.");
});
// parametros.test.ts
it("los datos anexos se pueden exigir", () => {
  for (const campo of Object.keys(DATOS_ANEXOS)) expect(CAMPOS_EXIGIBLES).toHaveProperty(campo);
});
```

- [ ] **Step 2:** `pnpm test src/lib` falla por lo que falta.
- [ ] **Step 3: implementar** la constante, la función (tope de 200 filas, con comentario `shortcut:`), `TEXTOS` y `CAMPOS_EXIGIBLES` a partir de `DATOS_ANEXOS`. `pnpm test src/lib` pasa.
- [ ] **Step 4: formulario.** Sección «Datos anexos» entre «Publicación» y «Notas»: una `Entrada` por columna y el texto «Si son varias personas, sepáralas con punto y coma.». Etiquetas «Encabezamiento de materia (tema)» y «Tomo o volumen».
- [ ] **Step 5: ejemplares del alta.** `Entrada type="number"` «Número de libros (tomos)» (0 a 200) y «Copias de cada uno» (1 a 200), sin `name`. Se aplican al salir del campo y con Enter (`preventDefault`); un valor vacío o fuera de rango se ignora. Las filas salen de `filasEjemplares` con `key` de tomo y copia, para conservar lo escrito. Reemplazan a «Agregar ejemplar» y «Quitar».
- [ ] **Step 6: fichas.** Sección «Datos anexos» en `FichaTitulo`; en la pública, después de «Título y mención de responsabilidad». En las tablas de ejemplares, «Tomo / copia» y `Tomo N`.
- [ ] **Step 7:** `pnpm typecheck`, `pnpm lint` y `pnpm test` pasan.

### Task 3: Búsqueda y filtros

**Files:**
- Modify: `src/lib/busqueda.ts`, `src/components/filtros-catalogo.tsx`
- Test: `src/lib/busqueda.test.ts`

**Interfaces:**
- Consumes: `schema.tituloBusqueda` (tarea 1), `DATOS_ANEXOS` (tarea 2).
- Produces: criterios públicos en la URL: `coautor`, `colaborador`, `traductor`, `editor`, `coordinador`, `materia`, `editorial`.

- [ ] **Step 1: prueba que falla**

```ts
it("los filtros de personas, materia y editorial son públicos y ordenan por relevancia", () => {
  for (const c of ["coautor", "colaborador", "traductor", "editor", "coordinador", "materia", "editorial"]) {
    const b = leerBusqueda({ [c]: " x " }, false);
    expect(b).toMatchObject({ [c]: "x" });
    expect(ordenEfectivo(b)).toBe("relevancia");
  }
});
```

- [ ] **Step 2: implementar.**
  - `enTexto(texto, aproximada)`: subconsulta de `tituloBusqueda.tituloId` con `coincide(texto, tituloBusqueda.texto, aproximada)`. Sustituye a `DOCUMENTO` en `general` y como primer paso de `campo`.
  - `DOCUMENTO` se queda solo para calcular la relevancia: las coincidencias de título y autor salen primero.
  - `AUTOR` suma `coautor`. `colaborador` busca en compilador, asesor, ilustrador, prólogo, prefacio e introducción juntos.
  - `materia`: `exists` en `titulo_materia` con todas las palabras en el mismo encabezamiento, más `enTexto`.
  - `editorial`: editorial, lugar y pie de imprenta, sin `enTexto` porque ese texto no los incluye.
  - `textoBuscado` incluye los siete criterios, para que también toleren errores de escritura.
- [ ] **Step 3: filtros en pantalla**, en «Búsqueda avanzada» después de «Autor»: Coautor, Colaboradores, Traductor, Editor, Coordinador, Materia, Editorial o pie de imprenta. Agregarlos a `AVANZADOS`.
- [ ] **Step 4:** `pnpm test src/lib/busqueda.test.ts`, `pnpm typecheck` y `pnpm lint` pasan.

### Task 4: Migración de libros

**Files:**
- Modify: `scripts/migracion/texto.ts`, `scripts/migracion/libros.ts` (`mapear`, `COLUMNAS_TITULO`)
- Test: `scripts/migracion/texto.test.ts`

**Interfaces:**
- Produces: `separarPersonas(texto: string): string | null` (nombres separados por `"; "`, todavía en mayúsculas; `null` si no queda ninguno).

- [ ] **Step 1: prueba que falla**, con valores reales del acervo:

```ts
it.each([
  ["II. SANCHEZ-CORDERO, VICTOR. III. FIGUEROA, FERNANDA.", "SANCHEZ-CORDERO, VICTOR; FIGUEROA, FERNANDA"],
  ["LOWY, P. II. GIROD, C. III. IRLANDE, J. IV. KEMPF, A. V. MARTIN, FRANCISCO, TR.", "LOWY, P.; GIROD, C.; IRLANDE, J.; KEMPF, A.; MARTIN, FRANCISCO"],
  ["LUERSSEN, GEORGE V. II. PENDLETON, JOSEPH S.", "LUERSSEN, GEORGE V.; PENDLETON, JOSEPH S."],
  ["FOMIN, S. V.", "FOMIN, S. V."],
  ["ROSEN, KENNETH H. / FARBER, JAMES M.", "ROSEN, KENNETH H.; FARBER, JAMES M."],
  ["BRUNO, M. \\ TELLA, G. DI", "BRUNO, M.; TELLA, G. DI"],
  ["CHAVEZ, MA. FLOR, COAUT.  GARCIA C., MA. BEATRIZ, COAUT.", "CHAVEZ, MA. FLOR; GARCIA C., MA. BEATRIZ"],
  ["CALIX DE DIOS, HECTOR, RODRIGUEZ  CANTO, ADOLFO", "CALIX DE DIOS, HECTOR, RODRIGUEZ CANTO, ADOLFO"],
  [".", null],
])("separarPersonas(%s)", (texto, esperado) => expect(separarPersonas(texto)).toBe(esperado));
```

- [ ] **Step 2: implementar.** Las marcas `, COAUT.`, `, COLAB.`, `, COMP.`, `, COORD.`, `, ED.`, `, TR.`, `, IL.` y `, PROL.` son separadores. Un número romano seguido de punto separa solo si continúa la numeración (el anterior más uno); el primero vale si abre el texto o tiene más de una letra. También separan `;`, `/` y `\`. A cada nombre se le quitan los espacios repetidos, los signos sobrantes y el punto final, salvo el de una inicial.
- [ ] **Step 3: `mapear`.** Agregar las 10 columnas al final de `fila` y de `COLUMNAS_TITULO` (el código usa `fila[2]`, `[7]` y `[11]`: esos índices no se mueven), con `separarPersonas` y después `aNombre`. `compilador` une `compilador` y `compositor`. Quitar «Asesor: …» de las notas de tesis. La mención de responsabilidad no cambia.
- [ ] **Step 4:** `pnpm test scripts/migracion` pasa.
- [ ] **Step 5: correr en `biblioteca_prueba`** con el dump y la lista de exclusión (las 12 filas `ficha_excluida` de `~/Descargas/biblioteca_20261119.conflictos.csv`), sobre una copia del dump para no sobrescribir ese CSV. Esperado: 14 763 títulos, 22 820 ejemplares y 28 284 materias, igual que hoy; unos 3 250 títulos con coautor y 3 050 con traductor.

### Task 5: Base local, verificación y documentación

**Files:**
- Modify: `docs/spec/05-requerimientos.md` (RF-44, RF-49 a RF-51), `docs/spec/01-dominio.md` (fila de la migración), `CLAUDE.md`

- [ ] **Step 1: búsquedas en `biblioteca_prueba`** con `buscarTitulos`: «redes de computadoras» pasa de 12 a más de 96 títulos; «flannery» encuentra 4; «redes tanenbaum», 3; cada filtro nuevo devuelve títulos; ninguna consulta pasa de 1 s.
- [ ] **Step 2: base local.** Comprobar otra vez que no hay préstamos ni cambios en `bitacora` posteriores a la importación; respaldar con `pg_dump`; `pnpm db:migrate`; repetir la migración con `--reemplazar --excluir`. Si hay cambios nuevos, parar y avisar.
- [ ] **Step 3: en el navegador** (`pnpm dev`): alta con 2 tomos y 2 copias, cambiar los números con UTM ya escritos, Enter en el número de copias, edición, ficha pública y cada filtro. Borrar el título de prueba al final.
- [ ] **Step 4: documentación.**
- [ ] **Step 5:** `pnpm lint`, `pnpm typecheck`, `pnpm test` y `pnpm build` pasan. Borrar `biblioteca_prueba`.
