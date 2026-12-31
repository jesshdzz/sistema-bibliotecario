# Dominio, modelo de datos y reglas

## Actores y roles

| Rol | Quién | Puede |
|---|---|---|
| Usuario | Cualquier persona registrada; lo que puede hacer depende de su **tipo de usuario** | Buscar, ver fichas, solicitar préstamo, ver su historial y sanciones |
| Bibliotecario | Personal de la biblioteca (P32; activos según Q35: HEVL, RGG, MOJ, SM); su tipo de usuario es empleado o profesor, según la persona | Leer y consultar: catálogo, búsqueda interna, usuarios e informes; la ventanilla, por defecto también (Q38). Da de alta títulos y ejemplares, elimina títulos y da de baja ejemplares; no los edita ni cambia la configuración (2026-12-14) |
| Administrador bibliotecario | Administración de la biblioteca (P30; propuesta); tipo empleado o profesor | Lo del bibliotecario más editar títulos y ejemplares y la configuración (parámetros y catálogos, incluidas las carreras) (2026-12-14) |
| Administrador | Técnico de la universidad (P30); administrador total | Todo: lo del administrador bibliotecario más la operación del sistema y las cuentas y roles del personal (RF-05) |
| Consulta | Vicerrectoría | Solo lectura de informes agregados |

El **tipo de usuario** es distinto del rol: `alumno` (alumno activo del padrón), `empleado` (administrativo con número de trabajador), `profesor` (docente con número de trabajador) y `publico` (cualquier otra persona, incluidos externos a la universidad). Alumno, empleado y profesor piden libros en cualquier modalidad (P1); público solo uso en sala o fotocopia, no se lleva libros a casa (P1). El empleado tiene los plazos y las sanciones del alumno; el profesor, los suyos (`fuentes/*.csv`; detalle en `03-circulacion.md`).

`empleado` y `profesor` reemplazan a `trabajador` (2026-12-23); en esta spec, "trabajador" abarca a los dos.

Acceso: registro e inicio de sesión normales, con correo y contraseña, como en cualquier sitio web; se permiten usuarios externos a la universidad (el acceso solo con Google Workspace no está confirmado y se descartó como requisito). Al registrarse la persona elige Alumno, Empleado, Profesor o Externo y declara sus datos (alumno: matrícula, carrera y semestre; empleado o profesor: número de trabajador; externo: ninguno). Lo declarado queda pendiente: la cuenta sigue como **público** y lo declarado se guarda en `tipo_solicitado` hasta que el bibliotecario valide la credencial o el padrón y cambie el tipo de usuario (Q25). El rol y el tipo de usuario se guardan en la base de datos y los asigna el personal, nunca el propio usuario. Sin SMTP por ahora (Q23): no se puede depender del correo para verificar la cuenta ni para restablecer la contraseña.

## Glosario

Ver `CLAUDE.md`. Atención: "clasificación" se usa en dos sentidos en el lenguaje de la biblioteca: el **número LCC** (p. ej. `PQ2226 .C65 D8`) y el **grupo del acervo** (Consulta, Tesis, Posgrado, INEGI, Libros y revistas). En código y pantallas: `clasificacion_lcc` y `categoria`.

## Modelo de datos propuesto

El esquema inicial está en `src/db/schema/` (`auth.ts` y `dominio.ts`). Este modelo es el diseño objetivo; los nombres y columnas se ajustan al implementar. El detalle de los campos del título está en `02-catalogo-busqueda.md`.

### Estado del esquema (2026-11-30)

| Elemento | Estado |
|---|---|
| `user` con columnas de dominio (`additionalFields`), índices únicos parciales de matrícula (alumnos) y número de trabajador (único entre empleados y profesores); `perfil_usuario` eliminada | Hecho |
| `categoria`, `catalogo_valor` (con el catálogo `carrera` sembrado), `titulo` con los 22 campos y `numero_ficha` inmutable, `titulo_materia`, `ejemplar` con `numero_utm` y su índice parcial, `prestamo` con `folio` y `limite_recogida`, `prestamo_item` con condición de devolución, `parametro`, `bitacora` | Hecho |
| Validación de `parametro` por clave con Zod (`src/lib/parametros.ts`) y servicio de configuración (`src/lib/configuracion.ts`) | Hecho (2026-12-15); las claves implementadas están en `04-informes-configuracion.md`, sección 3 |
| Búsqueda del catálogo: extensiones `unaccent` y `pg_trgm`, funciones `normalizar` y `busqueda_titulo` (`drizzle/0011_busqueda.sql`) | Hecho (2026-12-15) |
| Datos anexos: 10 columnas de texto en `titulo` (`02-catalogo-busqueda.md`, campos 23 a 32) | Hecho (2026-12-15) |
| `titulo_busqueda`: un texto normalizado por título (título, autor, mención, datos anexos, materias y contenido) con índices GIN. La mantienen disparadores sobre `titulo` y `titulo_materia` (`drizzle/0014_texto_busqueda.sql`); el código no la escribe | Hecho (2026-12-15) |
| Coherencia de préstamos: `check` de fechas según el estado y disparadores que exigen ítems vivos solo en préstamos vivos | Hecho (2026-12-22). Desde 2026-12-24, `drizzle/0023_vencido_no_se_guarda.sql` impide guardar `vencido`, y `cambiarEstado` (`src/lib/prestamos.ts`) es la única función que cambia los estados |
| `numero_apartado`: fichas y UTM que la migración dejó fuera, para no ofrecerlos como libres | Hecho (2026-12-22). La llena `pnpm migracion:libros`: una base cargada antes de esa fecha los muestra como libres hasta repetir la migración |
| Solicitud en línea: `prestamo.motivo_cancelacion` (obligatorio al cancelar y solo entonces) y `ejemplar.no_encontrado_en` (solo con estado `no_disponible`) | Hecho (2026-12-27), `drizzle/0026_solicitud_en_linea.sql` |
| `dia_no_habil` | Hecho (2026-12-23), `drizzle/0021_dia_no_habil.sql` y `0022_tipo_no_habil.sql`; se captura, se edita y se quita por rango (`src/lib/configuracion.ts`). Agregarlos o editarlos recalcula los préstamos que vencían en ellos (2026-12-24) |
| `llamado_atencion`, `sancion`, `sancion_regla` | Pendiente |
| `tipo_usuario`: dividir `trabajador` en `empleado` y `profesor` (enum, cuentas existentes, registro y validación) | Hecho (2026-12-23), `drizzle/0019_dividir_trabajador.sql`. Las cuentas `trabajador` pasan a `empleado`; el personal corrige a los profesores en `/admin/usuarios` |
| Semilla de `categoria` (Consulta, Tesis, Posgrado, INEGI, Libros y revistas) | Hecho (2026-11-24) |
| `titulo_isbn` (varios ISBN por título, sin unicidad global; se quitó `titulo.isbn`), `ejemplar.obtencion` con el catálogo editable `obtencion` (compra, donación, reposición) | Hecho (2026-11-24) |
| Migración del sistema heredado, fase 1 (solo libros): `pnpm migracion:libros <dump> [--reemplazar]`, repetible, pasa por el esquema `legacy` | Hecho (2026-11-24). Desde 2026-11-30 escribe `<dump>.conflictos.csv` junto al dump (UTM repetidos, ISBN inválidos, fichas duplicadas, folios repetidos, fichas sin título; Q27, Q36), marca el material audiovisual del prefijo `CD` en la descripción física (Q26) y migra la carrera de las tesis (Q37). Desde 2026-12-02 separa el año de `an_pub` (la institución que lo antecede pasa a `editorial`), normaliza «sin año» (`[S. A.]`, `S.F.`…) a `s.f.`, marca cada título con `titulo.migrado`, y el CSV también lista fechas de publicación inválidas, editoriales tomadas de `an_pub` (posiblemente incompletas), tesis sin carrera y títulos sin ejemplares migrados. Desde 2026-12-14 (Q36) guarda los ISBN inválidos en notas generales en lugar de `titulo_isbn`, y no migra las fichas duplicadas ni sus ejemplares: las que detecta y las listadas con `--excluir=<archivo>` (un número de ficha por línea). Desde 2026-12-15 llena los datos anexos, quita la numeración heredada de los nombres («II.», «III.»), pasa el «compositor» a compilador y el asesor deja de ir en las notas de tesis (en 16 tesis venía en el campo de coautor: pasa al suyo) |
| Rol `administrador_bibliotecario` (enum `rol_usuario` y `additionalFields`). Permisos en lista blanca (`src/lib/permisos.ts`: `personal`, `catalogo`, `gestion`, `roles`, `informes`); cada página de `/admin` llama a `exigir(permiso)` (`src/lib/sesion.ts`), porque un layout no protege sus páginas. `consulta` solo ve Estadísticas | Hecho (2026-11-30; `catalogo` desde 2026-12-14); cada acción de servidor nueva también llama a `exigir` |
| `titulo.migrado` (booleano, `false` por defecto): marca los títulos de la migración; bloquea eliminarlos mientras no se cargue el historial heredado (`prestamo_heredado` vacía) | Hecho (2026-12-02; desde 2026-12-25, ya cargado, decide el historial de cada título) |
| `titulo.carrera` para tesis y valor `MAE` Maestría en el catálogo `carrera` (Q37) | Hecho (2026-11-30) |
| Migración fase 2a, historial de préstamos sin datos personales (Q29): `pnpm migracion:prestamos <dump> [--reemplazar]`, después de la fase 1. Llena `prestamo_heredado` y escribe `<dump>.prestamos.conflictos.csv` junto al dump | Hecho (2026-12-25), `drizzle/0024_prestamo_heredado.sql`. `migracion:libros --reemplazar` borra el historial heredado: hay que volver a correr la 2a |
| Migración fase 2b: revistas y artículos (Q32) | Pendiente; espera Q40 y Q48 |
| Migración fase 2c: material audiovisual y sus 49 préstamos (Q33) | Pendiente; espera Q40 y Q49 |
| Cuenta inicial del personal (administrador) | Hecho (2026-12-14): la persona se registra en `/registro` y alguien con acceso al servidor corre `pnpm cuenta:administrador <correo>`; el cambio queda en `bitacora`. Las demás cuentas del personal, con RF-05 |

### Modelo objetivo

| Tabla | Contenido principal | Notas |
|---|---|---|
| `titulo` | `numero_ficha` (identidad, único; al crear se asigna solo o se elige uno libre, y después es inmutable), `categoria_id`, `tipo` (opcional), los demás campos de la ficha, `carrera` (solo tesis, código del catálogo `carrera`; Q37), `clasificacion_lcc` y `clasificacion_lcc_orden`, `capturado_por`, `creado_en`, `actualizado_en` | El tipo de material (libro, revista, artículo, tesis) asigna la categoría por defecto (Q05, Q07) |
| `titulo_materia` | Encabezamientos de materia, o temas (varios por título) | Campo repetible; puede ser un arreglo |
| `titulo_busqueda` | `titulo_id`, `texto` | Derivada: la llenan los disparadores de la base |
| `titulo_isbn` | `titulo_id`, `isbn`, `nota` (tomo, editorial, encuadernación) | MARC 020 repetible. Admite un ISBN mal impreso por la editorial, si el personal lo confirma (2026-12-27). Sin unicidad global: el sistema heredado muestra ISBN repetidos legítimos entre ediciones y colecciones (2026-11-24) |
| `ejemplar` | `titulo_id`, `numero_utm`, `volumen`, `copia`, `estado`, `capturado_por`, baja (`baja_en`, `motivo_baja`) | El UTM es el código de barras. Único entre ejemplares vigentes con índice parcial `WHERE estado <> 'baja'`; reutilizable cuando queda libre (Q02). Las bajas no se borran |
| `numero_apartado` | `tipo` (ficha o utm), `numero`, `motivo` | Números que existen en el sistema anterior y no se migraron: no se ofrecen como libres, porque el libro puede seguir en el estante con esa etiqueta. La llena la migración. La fila se conserva aunque alguien confirme y use el número: si fue por error y se corrige, sigue sin ofrecerse (2026-12-22) |
| `categoria` | `nombre` único, `permite_domicilio`, `permite_fotocopia`, `orden`, `activa` | Configurable; Consulta = solo sala, con fotocopia |
| `catalogo_valor` | `catalogo`, `codigo`, `etiqueta`, `activo`, `orden` | Idiomas, países, motivos de baja, tipos de usuario, carreras (alta de carreras nuevas desde la configuración); editables |
| Columnas de dominio en `user` (sin tabla `perfil_usuario`) | `rol` (usuario, bibliotecario, administrador_bibliotecario, administrador, consulta), `tipo_usuario` (alumno, empleado, profesor, publico), `tipo_solicitado`, `matricula`, `carrera`, `semestre`, `numero_trabajador`, `estatus` | Un solo INSERT atómico al registrarse. Siempre nace con rol usuario y tipo público; lo declarado va en `tipo_solicitado` y los datos. Rol y tipo los asigna el personal. Matrícula de 10 dígitos (formato en `06-preguntas-abiertas.md`, 2026-12-22), única entre alumnos, y número de trabajador único entre empleados y profesores. `carrera` guarda el código del catálogo `carrera` en `catalogo_valor`. El padrón de alumnos (RF-04), si lo entregan (Q44), va en una tabla propia con la matrícula como clave, nunca precargado en `user`: ahí el correo es único, y una fila precargada impediría registrarse con ese correo |
| `prestamo` y `prestamo_item` | Folio, usuario, modalidad (casa, sala, fotocopia), estado, fechas de solicitud, límite de recogida, activación, vencimiento y devolución; `tipo_usuario`, `carrera` y `semestre` de la persona al entregarle los libros (2026-12-27: después cambian, y las estadísticas no deben moverse; un préstamo entregado siempre tiene el tipo); ejemplares del préstamo y su condición al devolver | Préstamo vivo = `pre_prestamo` o `activo`; `vencido` se calcula al leer, no se guarda (2026-12-24) |
| `prestamo_heredado` | `titulo_id`, `ejemplar_id` (nulo si su UTM no correspondía a un ejemplar migrado de esa ficha), `modalidad`, `tipo_usuario`, `prestado_en`, `devuelto_en` (nulo si seguía prestado al corte) | Historial del sistema anterior, solo para estadísticas (Q29): una fila por libro prestado, sin usuario ni otro dato personal, y no aparece en el historial de nadie. Solo la escribe la migración. La base impide borrar un título o un ejemplar que tenga filas aquí |
| `llamado_atencion` y `sancion` | Usuario, motivo, fechas, quién la confirmó | Detrás de `sancion.multas_activas` |
| `sancion_regla` | `clave` única (la del CSV, p. ej. `2R1D`), `tipos_usuario`, `tipo_falta`, `nivel`, `dias`, `definitiva` | Reemplaza al parámetro `sancion.tabla` (2026-12-23). Valores iniciales: `fuentes/sanciones.csv`. Editable desde la configuración; cómo se lee, en `03-circulacion.md` |
| `parametro` | `clave`, `valor` (JSON), `actualizado_por`, `actualizado_en` | Validación por clave; ver `04-informes-configuracion.md` |
| `dia_no_habil` | Fecha (única), tipo (`vacaciones`, `festivo`, `suspension`, `otro`; solo informa, no cambia plazos) y motivo | Calendario institucional de feriados y suspensiones; vacío al inicio (Q57). Se captura por rango y se guarda una fila por fecha. Es el único lugar donde se guardan: no hay parámetro. Decide los días abiertos y los de vencimiento, y agregar uno recalcula préstamos ya entregados, igual que guardar el horario (`03-circulacion.md`, Plazos) |
| `bitacora` | Quién, cuándo, acción, entidad, antes y después | Auditoría (RF-06) |

El UTM de un libro dado de baja: el cliente pidió listar los UTM disponibles y **reutilizar los libres** (Q02). El historial de préstamos referencia `ejemplar.id`, nunca el número. Detalle y automatización en `02-catalogo-busqueda.md`.

## Reglas de negocio confirmadas (P1–P15)

| Regla | Decisión | Dónde se aplica |
|---|---|---|
| Quién pide (P1) | Alumno con credencial y trabajador (`profesor` o `empleado`) con número de trabajador: casa, fotocopia o sala. Público: solo sala o fotocopia. El art. 8 deja sin domicilio a los tesistas; no se aplica (Q54) | Tipos de usuario y modalidades permitidas, configurables |
| Ventana de recogida (P6) | 30 minutos, igual todos los días y en todas las modalidades; el CSV pone otra franja a domicilio (Q51). Las solicitudes terminan esos minutos antes del cierre, así que la ventana siempre cabe. No recoger a tiempo cuenta como no recogido (Q59) | `prestamo.ventana_recogida_min` |
| Vencimiento (P7) | 10:00 del día siguiente; con suspensiones, el siguiente día hábil. Vale para alumnos y empleados a domicilio; los profesores devuelven en la fecha que fija el bibliotecario (Q52). Reglas por modalidad en `03-circulacion.md`, Plazos | `prestamo.dias_domicilio`, `prestamo.hora_vencimiento`, `prestamo.max_dias_profesor` y calendario |
| Préstamo vivo (P8) | Una solicitud sin recoger cuenta (pre-préstamo); el uso en sala cuenta; máximo 3 libros por préstamo | Índice único parcial en la base; tope de 3 en el servicio |
| Libros prestados (P9) | Se puede apartar un libro que está prestado. Renovaciones: sin respuesta; se registra la regla del reglamento (art. 20) | Lista de espera (RF-29); renovación (RF-28) |
| Llamados (P10) | Se avisan en la aplicación; tres equivalen a una sanción; el conteo se reinicia | `sancion.llamados_para_sancion` |
| Sanciones (P11, P12) | Duración según tabla del reglamento (tipo de usuario y modalidad). La universidad evalúa eliminar las multas. Sin sanciones económicas; si se pierde o daña un libro, se repone el mismo ejemplar u otro similar | `sancion.multas_activas`, tabla `sancion_regla` |
| Estado de libros (P13) | Todos en buen estado; es fácil detectar maltrato | Revisión al devolver |
| Sala (P14) | 2 horas, o hasta el fin del bloque del horario si llega antes (CSV); ampliables si nadie espera; la devolución se registra en ventanilla | `sala.horas` |
| Recoger y devolver (P15) | Solo el prestatario recoge; otra persona puede devolver, pero no se le entrega la credencial; el CSV lo sanciona (Q53). Se entiende que la biblioteca retiene la credencial durante el préstamo (por confirmar) | `prestamo.credencial_retenida` |
| Categoría Consulta | No sale de la biblioteca; solo uso en sala. Incluye diccionarios, enciclopedias y anuarios | `categoria.permite_domicilio = false`; se puede fotocopiar (`permite_fotocopia = true`) |

Operación: horario 07:00 a 20:00, sin fines de semana, una sola biblioteca, dos ventanillas (una PC actualizada) (P3); el CSV trae un horario más amplio y con sábados (Q50). Volumen: 20 a 30 préstamos diarios, máximo 50; hasta 5 copias por título; unos 2 000 alumnos (P2).

## Invariantes

En la base de datos: un préstamo vivo por usuario; un ejemplar en un solo ítem vivo; un préstamo está vivo si y solo si tiene al menos un ítem vivo (disparadores diferidos de `drizzle/0017_prestamo_vivo.sql`, que revisan al hacer commit); las fechas del préstamo corresponden a su estado (`check` `prestamo_estado_coherente`: `pre_prestamo` exige `limite_recogida`; `activo` y `devuelto` exigen `activado_en` y `vence_en`; `vencido` no se puede guardar (`check` `prestamo_vencido_no_se_guarda`); `cerrado_en` tiene valor si y solo si el estado es `devuelto` o `cancelado`); un préstamo tiene `motivo_cancelacion` si y solo si está `cancelado`; `no_encontrado_en` solo en ejemplares `no_disponible`; `numero_ficha` único y sin ruta de actualización; `numero_utm` único entre ejemplares vigentes (índice parcial). En el servicio, dentro de una transacción: máximo de libros por préstamo, ejemplar prestable según su categoría y modalidad, usuario sin sanción vigente, y `ejemplar.estado` acorde con el préstamo (`03-circulacion.md`, Cambios de estado).
