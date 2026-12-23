# Migración fase 2a: historial de préstamos heredado

Fecha: 2026-12-23. Alcance: la primera parte de la fase 2 de la migración (Q29). Revistas y artículos (2b) y audiovisual (2c) van aparte y esperan respuestas del cliente (Q40, Q48, Q49). Referencias de código contra `main` (`0234d9b`).

## Intención

El cliente decidió conservar el historial de préstamos del sistema anterior **solo con fines estadísticos** y **sin datos personales**, y que no aparezca en el historial de ningún usuario (Q29, RF-41). Además, mientras ese historial no esté migrado, ningún título migrado se puede eliminar (`src/lib/catalogo.ts:737`): no hay forma de saber si tuvo préstamos. Migrarlo permite eliminar los migrados sin historial y deja la base lista para las estadísticas de préstamos, que llegarán con la circulación.

La fase 1 no está en producción (confirmado 2026-12-23): las dos fases corren una tras otra sobre la carga recién hecha, así que el cruce por ficha y UTM es exacto respecto al sistema anterior; no garantiza que la ficha fuera siempre el mismo libro.

## Objetivos

- Migrar las devoluciones heredadas y los préstamos que seguían abiertos al corte a una tabla propia, ligados al título y, cuando se puede, al ejemplar.
- Que ningún dato personal (matrícula, correo, iniciales del personal) entre a la base en ningún momento, ni en el esquema `legacy`.
- Que eliminar un título dependa del historial real (préstamos nuevos y heredados), y que un migrado siga bloqueado mientras el historial heredado no esté cargado.
- Entregar un CSV de conflictos con lo que no se pudo ligar o parece dudoso.

## Fuera del alcance

- La pantalla de estadísticas de préstamos (llega con la circulación; leerá las dos tablas).
- Revistas, artículos y audiovisual (fases 2b y 2c), y los 49 préstamos de material anexo (`madicional`), que van con 2c.
- Sanciones heredadas: ninguna termina después del corte. Tampoco `reser_cancel` ni `cargos`.
- Marcar como extraviados los ejemplares con préstamos nunca devueltos (Q28): entran como historial sin devolución y se reportan, pero su estado no cambia.

## Anti-objetivos

- Un historial ligado al libro equivocado: nunca se cruza solo por UTM (los UTM se reutilizan desde 2026-12-22), siempre por ficha **y** UTM.
- Aflojar las reglas de `prestamo` y `prestamo_item` (usuario obligatorio, fechas coherentes, disparadores de préstamo vivo).
- Datos personales en la base, aunque sea en `legacy` y aunque la corrida falle.

## Datos

Dump `biblioteca_20261119.sql`, cruzado con la fase 1 cargada en desarrollo **con `--excluir`** (16 fichas excluidas por archivo, según la `bitacora` de la carga del 2026-12-23). Con otra lista de exclusión cambian «sin título», «títulos con historial» y, por arrastre, las demás cuentas.

| | Filas | ¿Entran? |
|---|---|---|
| `devoluciones` (2003–2024) | 338 573 | |
| sin título: su ficha no se migró en la fase 1 | 273 (11 fichas) | no |
| fecha y hora de devolución anteriores a las del préstamo | 21 | no |
| repetidas en ficha, UTM, códigos, préstamo y devolución | 546 grupos, 1 206 filas de más (1 grupo sin UTM) | una vez por grupo |
| devoluciones que entran | 337 073: 330 218 con ejemplar y 6 855 solo con título (UTM nulo, inexistente, de otra ficha o excluido en la fase 1 por repetido) | sí |
| prestadas en un año anterior al de publicación del título | 551 (17 fichas) | sí |
| `prestamos` `status` 1: prestado sin devolver (344 de 2006) | 411, todos con título: 402 con ejemplar y 9 solo con título | sí, sin devolución |
| `prestamos` `status` 3: apartado sin recoger (2025–2026) | 16 | no |
| **total que entra** | **337 484** | |
| títulos con historial heredado | 8 728 de 14 763 (271 solo por préstamos abiertos) | |

Ningún préstamo abierto aparece también en `devoluciones` (misma ficha, UTM y fecha de préstamo).

Códigos (Q30, propuesta por defecto): tipo de usuario 1 alumno, 2 profesor, 4 empleado; tipo de préstamo 1 sala, 2 domicilio, 0 sin dato (62 filas, todas de 2004). El tipo de usuario 3 es una sola cuenta institucional («UTM»), con 384 de los 411 préstamos abiertos y 16 devoluciones: no es una persona externa y queda nulo. En el dump no hay otros códigos de tipo de usuario.

Horas: en `devoluciones`, `fechapres + horapres` y `fechadev + horadev` (ninguna nula). En `prestamos`, el préstamo es `fecha_inicio + hora_re` (ninguna nula; `hora_entrega` siempre es nula). Su `fecha_dev` no es una devolución (4 son anteriores al préstamo) y se ignora.

## Enfoques considerados

- **A. Tabla propia `prestamo_heredado` (elegido).** Una fila por libro prestado, sin usuario. No toca las reglas de la circulación y queda fuera del historial de cualquier usuario por construcción. Costo: las estadísticas de préstamos leerán dos tablas.
- **B. Reutilizar `prestamo` y `prestamo_item` con el usuario opcional.** Una sola fuente para las estadísticas, pero obliga a aflojar las restricciones y disparadores de `drizzle/0016` y `0017`, el préstamo nuevo agrupa varios libros y el heredado es uno por libro, y consumiría 337 000 folios. Descartado.
- **C. Solo conteos agregados por mes, título y tipo de usuario.** Lo más anónimo, pero pierde el ejemplar y la hora, y cualquier estadística nueva sobre el pasado deja de ser posible. Descartado.

## Diseño

### Tabla `prestamo_heredado` (`src/db/schema/dominio.ts` + migración con `pnpm db:generate`)

| Columna | Tipo | Nota |
|---|---|---|
| `id` | uuid, llave primaria | como el resto del dominio |
| `titulo_id` | uuid, no nulo, `references titulo` `on delete restrict` | |
| `ejemplar_id` | uuid, nulo, `references ejemplar` `on delete restrict` | nulo en las 6 864 que no casan con un ejemplar |
| `modalidad` | `modalidad_prestamo`, nulo | 1 sala, 2 domicilio, 0 nulo |
| `tipo_usuario` | `tipo_usuario`, nulo | 1 alumno, 2 profesor, 4 empleado; 3 (cuenta institucional «UTM») nulo |
| `prestado_en` | timestamptz, no nulo | hora local de `America/Mexico_City`, guardada en UTC (ver Horas) |
| `devuelto_en` | timestamptz, nulo | igual; nulo en los 411 préstamos abiertos al corte |

- `check (devuelto_en is null or devuelto_en >= prestado_en)`.
- Índices en `titulo_id` y `ejemplar_id` (las llaves foráneas `restrict` los consultan al borrar, y las estadísticas filtran por título).
- Nadie la escribe salvo el ETL. Las `restrict` hacen que la base misma impida borrar un título o un ejemplar con historial heredado.
- Si Q30 cambia, se corrige con un `UPDATE`, sin el dump: 1, 2 y 4 se convierten uno a uno, y el 3 es el único código conocido que queda nulo (`tipo_usuario` nulo equivale a código 3).

### ETL `scripts/migracion/prestamos.ts`, comando `pnpm migracion:prestamos <dump> [--reemplazar]`

1. Se niega a correr si no hay títulos migrados (`titulo.migrado`). Si `prestamo_heredado` ya tiene filas, exige `--reemplazar`.
2. Carga a `legacy` solo `devoluciones` y `prestamos`, **sin** las columnas `codigo`, `correo`, `matper_pres` y `matper_dev`. Para eso, `insertar` y `cargarLegacy` pasan de `libros.ts` a `dump.ts`, con la lista de tablas y las columnas que se omiten como parámetros; `libros.ts` los usa igual que hoy.
3. Abre una transacción. Con `--reemplazar`, lo primero dentro de ella es borrar `prestamo_heredado`: si algo falla después, el `ROLLBACK` deja el historial anterior intacto.
4. `INSERT … SELECT` desde `legacy`, en la misma transacción: título por `titulo.numero_ficha = folio` **y** `titulo.migrado`; ejemplar por ese título **y** `numero_utm = utm` (a lo más uno por fila); códigos por `CASE`; horas convertidas en SQL.
   - Por qué `titulo.migrado`: las fichas se reutilizan (2026-12-22). Un título nuevo puede tomar el número de una ficha heredada que no se migró (las 11 «sin título» están en `numero_apartado`, pero el número se puede confirmar y usar), y sin esa condición recibiría el historial de otro libro.
   - Cada fila leída cae en una sola categoría, en este orden: `status` 3 (solo `prestamos`: no entra), sin título (no entra), fechas invertidas (solo `devoluciones`: no entra), duplicada (las repeticiones de un grupo de filas iguales en ficha, UTM, tipo de préstamo, tipo de usuario, préstamo y devolución, después de la primera: no entran) e insertada.
   - Los `status` 1 de `prestamos` se insertan con `devuelto_en` nulo.
5. Antes del `COMMIT`, comprueba por cada tabla (`devoluciones` y `prestamos`) que filas leídas = insertadas + sin título + fechas invertidas + duplicadas + `status` 3 (las que no aplican a una tabla cuentan cero). Si no cuadra, hace `ROLLBACK`, no escribe el CSV y termina con error y código de salida distinto de cero.
6. Registra en `bitacora` (`accion` `importar`, `entidad` `prestamo_heredado`) el resumen con las cuentas, como la fase 1.
7. `COMMIT`, escribe `<dump>.prestamos.conflictos.csv` junto al dump (con BOM, como el de la fase 1) e imprime el resumen.
8. Al final, falle o no, `DROP SCHEMA legacy CASCADE`.

CSV de conflictos (`tipo,folio,utm,n,detalle`):

| tipo | una fila por | detalle |
|---|---|---|
| `historial_sin_titulo` | ficha | la ficha no se migró en la fase 1; sus `n` préstamos no entran |
| `historial_sin_ejemplar` | par ficha-UTM | los `n` préstamos quedan ligados solo al título |
| `historial_duplicado` | grupo de filas iguales | `n` veces la misma fila; fecha del préstamo; entró una vez |
| `fechas_invertidas` | devolución | fecha del préstamo; no entra |
| `prestamo_antes_de_publicacion` | ficha | `n` préstamos en un año anterior al de publicación; año de publicación y del primer préstamo; sí entraron |
| `prestamo_abierto` | préstamo de `prestamos` | año y si es `status` 1 (prestado sin devolver: entró sin devolución) o 3 (apartado sin recoger: no entró); para el inventario (Q28) |

Año de publicación: el menor año de cuatro dígitos de `titulo.fecha_publicacion` (cubre `1998`, `c1998`, `[1998]` y `1990, 2000`); sin año (`s.f.`) no se revisa. Se compara con el año del préstamo, no con la fecha.

### Cambios en la fase 1 (`scripts/migracion/libros.ts`)

- Con `--reemplazar`, borra `prestamo_heredado` antes que los ejemplares, en la transacción donde ya borra títulos y ejemplares, y avisa en la salida que hay que volver a correr `migracion:prestamos`.
- También borra `legacy` al terminar, falle o no: en producción no debe quedar.

### Eliminar títulos

Una sola función en `src/lib/catalogo.ts` decide si un título se puede eliminar y, si no, por qué. Es pura: recibe si el título es migrado, si tiene historial (en `prestamo_item` o en `prestamo_heredado`) y si `prestamo_heredado` tiene alguna fila, y devuelve el motivo o nada:

1. Migrado y `prestamo_heredado` vacía: «Título migrado del sistema anterior: no se puede eliminar hasta migrar su historial de préstamos.» (el mensaje de hoy). Así, una base con la fase 1 y sin la 2a nunca deja eliminar migrados.
2. Con historial: «El título tiene historial de préstamos: da de baja sus ejemplares.» (el mensaje de hoy).
3. Si no, se puede eliminar.

La usan:

- `eliminarTitulo` (`src/lib/catalogo.ts:727`): calcula los datos dentro de su transacción y reemplaza el bloqueo por `migrado` (`:737`, con su comentario `shortcut:`) y la consulta a `prestamo_item` (`:746`).
- La página de eliminar (`src/app/admin/catalogo/[id]/eliminar/page.tsx`: alerta en `:59` y botón deshabilitado en `:80`), con el motivo que devuelva.
- La ficha (`src/app/admin/catalogo/[id]/page.tsx:82`: `bloqueo` del botón), con el motivo que devuelva.
- La lista (`src/app/admin/catalogo/page.tsx:160`: oculta «Eliminar» si hay motivo; el comentario de `:159` se actualiza).

Los datos los entregan `obtenerTitulo` (`src/lib/catalogo.ts:918`) y la búsqueda del personal (`src/lib/busqueda.ts:421`, que hoy devuelve `migrado`); si `prestamo_heredado` tiene filas se consulta una vez por página. Por ser pura, la lista no hace una consulta por fila.

`titulo.migrado` se queda: decide la regla 1 y si la fecha de captura se muestra con hora.

### Pruebas

- `tests/db/` (junto al caso de `tests/db/integridad.test.ts:211`):
  - migrado, con la tabla vacía: se rechaza;
  - migrado con historial heredado: se rechaza;
  - migrado sin historial, con la tabla cargada: se elimina;
  - el `check` de fechas: acepta `devuelto_en` nulo y rechaza una devolución anterior al préstamo;
  - no se puede borrar un título ni un ejemplar con historial heredado.
- Los `acciones.test.ts` no cambian: el permiso de eliminar es el mismo.
- El ETL, como `libros.ts`, no lleva pruebas; se verifica corriéndolo sobre el dump y revisando que las cuentas cuadren con la tabla de datos de arriba.

### Documentación

- `CLAUDE.md`: el comando nuevo y el estado actual.
- `docs/spec/01-dominio.md`: la tabla `prestamo_heredado` y el estado de la fase 2 partido en 2a (hecha), 2b y 2c; la fila de `titulo.migrado`: bloquea eliminar mientras no se cargue el historial heredado.
- `docs/spec/02-catalogo-busqueda.md`: la regla de eliminar títulos migrados.
- `docs/spec/06-preguntas-abiertas.md`: en Q28, que los préstamos abiertos entran sin devolución y salen en el CSV; en Q29, que se migró y cómo; en Q30, que en el historial heredado el código 3 queda nulo (es una sola cuenta institucional, «UTM», con 384 de los 411 préstamos abiertos), y que si Q30 cambia se corrige con un `UPDATE` sobre `tipo_usuario` nulo.
- `docs/spec/04-informes-configuracion.md`: las estadísticas de préstamos leerán `prestamo` y `prestamo_heredado`, con estas notas:
  - desde 2020 el registro heredado está incompleto (2019: 5 992 devoluciones; 2020: 1 124; 2021–2024: entre 112 y 299 por año; 2025: ninguna): comparar años de antes y después de 2020 no mide la demanda;
  - se cuenta por libro: cada fila heredada es un libro prestado y equivale a un `prestamo_item`, no a un `prestamo` (que agrupa varios libros);
  - el historial heredado no tiene carrera ni semestre: los informes por carrera o semestre solo cubren los préstamos nuevos.

## Decisiones del equipo

- Los préstamos `status` 1 con título entran con `devuelto_en` nulo y cuentan como historial; siguen en el CSV para el inventario (Q28). Los `status` 3 no entran (2026-12-23).
- Las filas repetidas en ficha, UTM, códigos, préstamo y devolución entran una sola vez y se reportan como `historial_duplicado` (2026-12-23).
- Los préstamos anteriores al año de publicación entran y se reportan por ficha (2026-12-23).
- Un título migrado sigue sin poder eliminarse mientras `prestamo_heredado` esté vacía (2026-12-23).
- El tipo de usuario 3 (cuenta institucional «UTM») queda nulo, no `publico` (2026-12-23).
- El cruce del título exige `titulo.migrado`, porque las fichas se reutilizan (2026-12-23).
- El borrado de `--reemplazar` va en la misma transacción que la inserción (2026-12-23).
- Antes del `COMMIT` se comprueba que cuadren las cuentas de cada tabla; si no, `ROLLBACK` y error (2026-12-23).

Por revisar (del equipo de desarrollo):

- Las horas heredadas se toman como hora local de `America/Mexico_City` (el sistema anterior no guardaba zona).
- Las 21 devoluciones con fechas invertidas no se migran ni se corrigen: solo se reportan.
- El préstamo de los abiertos es `fecha_inicio + hora_re`; su `fecha_dev` se ignora.
- El año de publicación es el menor año de cuatro dígitos de la fecha de publicación.
- `tipo_prest` 0 queda nulo.
- El CSV de conflictos de esta fase es un archivo aparte del de la fase 1.

## Para quien lo construya

- Cómo elegir el ejemplar cuando hay más de uno con ese UTM en el título (solo pasaría si alguien dio de baja y recapturó entre las dos corridas): basta con que sea determinista.
- Nombres de índices, de la migración y de la función que decide si se puede eliminar; la forma exacta del resumen impreso.
- Si la bandera «tiene historial» de la lista se calcula con `exists` en la consulta de búsqueda o aparte, mientras no haga lenta la búsqueda (meta de RF-07: p95 menor a 1 s).
