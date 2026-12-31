# Circulación: préstamos, devoluciones y sanciones

Reglas confirmadas y parámetros en `01-dominio.md`; las de `fuentes/horarios.csv`, `fuentes/sanciones.csv` y el reglamento de 1999, aquí. Todo valor numérico sale de `parametro`; aquí solo se describe el flujo.

## Estados

- Préstamo: `pre_prestamo` → `activo` → `devuelto`; `cancelado` desde `pre_prestamo`. El préstamo directo nace `activo`. `devuelto` y `cancelado` son finales. "Vivo" = `pre_prestamo` o `activo`.
- **`vencido` no se guarda** (2026-12-24): es como se muestra un `activo` cuyo `vence_en` ya pasó. Lo calcula una sola función de lectura, que usan todas las pantallas, filtros y conteos. Así nunca contradice a `vence_en`: si la fecha se mueve hacia adelante, el préstamo deja de verse vencido sin que nadie lo cambie.
- Ejemplar: `disponible`, `apartado`, `prestado`, `en_sala`, `no_disponible`, `baja`. El sistema asigna `apartado`, `prestado` y `en_sala`; el personal marca `baja` (con motivo) y el administrador bibliotecario marca `no_disponible` (reparación o revisión) (2026-12-14). El sistema también marca `no_disponible` lo que se devuelve dañado, hasta que un administrador lo revise (2026-12-24).

## Flujo

1. **Solicitud (alumno).** Busca, abre la ficha y elige modalidad (casa o sala). Se crea un `pre_prestamo` con hasta 3 ejemplares y una ventana de recogida de 30 minutos, con cuenta regresiva. Fuera de un bloque del horario no se puede solicitar (sección Plazos). Los ejemplares pasan a `apartado`. Si un ejemplar es de una categoría que no permite domicilio (Consulta), no se ofrece domicilio. Si el usuario ya tiene un préstamo vivo o una sanción vigente, no puede solicitar. Se pide título y tomo, y el sistema elige el ejemplar; la solicitud lleva una sola modalidad, de las que su tipo de usuario tiene permitidas (2026-12-27). Solicitan en línea los tipos de `usuarios.solicitan_en_linea`, y nadie que hoy haya cancelado o dejado sin recoger `prestamo.max_sin_recoger_dia` solicitudes (2026-12-27).
2. **Vencimiento de la ventana.** Si no recoge a tiempo, el préstamo se cancela, los ejemplares se liberan y se registra un llamado de atención (tres llamados = una sanción; el CSV lo sanciona desde la primera vez, Q59). No hay tarea programada (2026-12-27): las lecturas ya muestran cancelado lo vencido, y `cerrarVencidas` (`src/lib/prestamos.ts`) lo guarda al empezar cada operación, con la hora en que venció. La tarea (cron o systemd llamando a una ruta protegida, sin librería de colas) se agregará cuando los avisos o los llamados la necesiten.
3. **Ventanilla (bibliotecario).** Busca por matrícula o folio, valida la credencial (QR con matrícula, carrera, semestre, estado y vigencia; P18), escanea el ejemplar físico, que puede ser el apartado o cualquier otro disponible del mismo título y tomo (2026-12-27), y activa el préstamo. La biblioteca retiene la credencial durante el préstamo. Se imprime el ticket.
4. **Préstamo directo.** Sin solicitud previa, en mostrador (RF-23).
5. **Devolución.** Por escaneo del ejemplar, con revisión de estado: bueno, o dañado con nota obligatoria. Lo dañado queda `no_disponible`; el administrador ve la lista de ejemplares por revisar y lee la nota en la página del ejemplar (2026-12-24). Otra persona puede devolver, pero no recibe la credencial; el prestatario debe ir por ella (P15). Si la credencial quedó retenida se anota al entregar, y si se devolvió, al cerrar; es opcional y no bloquea la entrega. La que queda pendiente se marca como entregada después, en la ficha de la persona (2026-12-24). El vencimiento depende de la modalidad y del tipo de usuario (sección Plazos).
6. **Sala.** 2 horas, ampliables si nadie espera, o hasta el fin del bloque si llega antes (sección Plazos); la devolución se registra en ventanilla (P14).

Toda operación registra automáticamente al bibliotecario que la hizo, por su sesión (no se le pide en cada operación) y entra a la bitácora.

## Plazos

Los bloques son los de `biblioteca.horario` (`desde`, `fin` y las modalidades que admiten; `04-informes-configuracion.md`, sección 3): uno por día, por decisión del equipo (2026-12-23). En un día no hábil no hay bloques.

- **Bloque de una solicitud:** el que cumple `desde <= solicitud < fin − prestamo.ventana_recogida_min` y admite la modalidad. Fuera de ahí no se puede solicitar. `limite_recogida = solicitud + prestamo.ventana_recogida_min`, que siempre cae antes del cierre.
- **Bloque de una entrega:** el que cumple `desde <= entrega < fin` y admite la modalidad. Nunca hay dos, porque cada día lleva un solo bloque.

`vence_en` se calcula al entregar el libro (`activado_en`), con las horas en `America/Mexico_City`. Agregar un día no hábil o guardar `biblioteca.horario` puede mover los préstamos ya entregados (abajo); cambiar cualquier otro parámetro, no.

| Préstamo | Vence | Fuente |
|---|---|---|
| Sala | `min(entrega + sala.horas, fin del bloque)`, con el bloque de la entrega; su `fin` es el "máx." del CSV | P14, CSV |
| Domicilio, `alumno`, `empleado` y `publico` (este, solo si `usuarios.modalidades_por_tipo` le permite domicilio; el cálculo no lo revisa) | A `prestamo.hora_vencimiento` del **día de vencimiento** que resulte de contar `prestamo.dias_domicilio` después del día de la entrega; con 1, el siguiente. Si ese día la biblioteca abre a esa hora o después, al cierre de ese día (2026-12-24) | P7, CSV, art. 5; la apertura tardía, decisión del equipo |
| Domicilio, `profesor` | Al cierre de la fecha que fija el bibliotecario al entregar. Se rechaza una fecha en día cerrado (no tiene hora de cierre), anterior a la entrega o a más de `prestamo.max_dias_profesor` días de ella | CSV, arts. 5 y 20 (Q52) |
| Fotocopia | Provisional: el mismo plazo que sala | Decisión del equipo (2026-12-23); ninguna fuente lo dice |

Dos conceptos distintos, que no se deben calcular con la misma función:

- **Día abierto:** tiene al menos un bloque en `biblioteca.horario` y no está en `dia_no_habil`. El cierre es el fin de su último bloque.
- **Día de vencimiento:** día abierto de lunes a viernes: tiene al menos un bloque en `biblioteca.horario` y no está en `dia_no_habil` (2026-12-24). El sábado no cuenta, aunque la biblioteca abra. Lo prestado a domicilio en viernes o sábado vence el lunes; si el lunes es feriado o la biblioteca no abre los lunes, el martes. Si no hay ninguno en los 366 días siguientes (por ejemplo, si solo abre en sábado), el cálculo devuelve un error y no hay fecha de vencimiento.

**Recálculo de préstamos ya entregados** (2026-12-23; el horario, 2026-12-24). Ocurre en la misma transacción que guarda el cambio y solo toca préstamos a domicilio `activo`. Cuáles se revisan:

- **Al agregar un día no hábil** (se captura un rango y se guarda una fila por fecha): los que vencían en una de las fechas agregadas, **también los que ya se muestran vencidos**, porque ese día concreto nadie pudo devolver.
- **Al guardar `biblioteca.horario`:** solo los que **siguen en plazo**. El horario no dice desde cuándo rige; mover los vencidos borraría retrasos reales.

Qué les pasa:

- **El día en que vence ya no abre:** los de alumnos, empleados y público pasan al siguiente día de vencimiento, a la hora que indica la tabla para ese día; los de profesores, al cierre del siguiente día abierto, aunque pase de `prestamo.max_dias_profesor`, que solo se revisa al entregar.
- **Ese día abre a la hora de vencimiento o después:** pasa al cierre de ese día.
- **En otro caso** no cambia, aunque el cierre sea otro.
- `vence_en` solo se mueve hacia adelante. Quitar un día no hábil o volver al horario anterior no acorta plazos.
- Si algún préstamo se queda sin día para devolverse en los 366 días siguientes, el cambio no se guarda (propuesta, 2026-12-24).
- Todo pasa por la función de la sección Cambios de estado y queda en `bitacora`.

**Apartados al suspender labores** (Q66; 2026-12-27), en esa misma transacción:

- Al agregar un día no hábil o guardar el horario, los `pre_prestamo` cuya hora límite ya no cae dentro de un horario abierto pasan a `cancelado` con motivo `suspension`, sin llamado ni sanción, y sus ejemplares se liberan.
- Al agregar un día no hábil, los que ya se habían cancelado como `no_recogida` con la hora límite en esas fechas cambian su motivo a `suspension`: la ventana es de 30 minutos, y casi todos habrán vencido antes de que alguien capture la suspensión. Guardar el horario no lo hace, porque no dice desde cuándo rige.

Limitación conocida: con `prestamo.dias_domicilio` mayor que 1, un día cerrado intermedio no recorre los préstamos ya entregados, porque solo se revisa el día en que vencen. Con el valor actual (1) no ocurre.

**Casos base de las pruebas** (2026-12-23). Parámetros: lunes a viernes, `desde` 07:00, `fin` 20:00, ventana de 30 minutos, sala 2 h, domicilio 1 día a las 10:00.

| Caso | Resultado |
|---|---|
| Sala, entregado el martes a las 10:15 | Martes 12:15 |
| Sala, entregado el martes a las 19:10 | Martes 20:00 |
| Domicilio, alumno, entregado el martes a las 08:00 | Miércoles 10:00 |
| Domicilio, empleado, entregado el viernes a las 12:00, lunes no hábil | Martes 10:00 |
| Domicilio, alumno, entregado el martes a las 08:00, miércoles sin horario | Jueves 10:00 |
| Domicilio, alumno, entregado el martes a las 08:00, miércoles de 12:00 a 18:00 (o de 10:00 a 18:00) | Miércoles 18:00 |
| Domicilio, alumno, entregado el martes a las 08:00, miércoles de 09:00 a 18:00 | Miércoles 10:00 |
| Domicilio, alumno, la biblioteca solo abre en sábado | Error: no hay día de vencimiento |
| Solicitud a las 19:45 | Rechazada: ya no se aceptan apartados |
| Profesor, con fecha en día cerrado | Rechazada |
| Entrega a las 20:00 en punto | Rechazada: fuera del horario |

Ejemplos con los bloques del CSV (Q50), que el cálculo admite aunque la pantalla ya no permita varios por día: en sala, lo entregado un lunes a las 10:00 vence a las 12:00, y lo entregado a las 16:30 vence a las 17:40, no a las 18:30.

En `horarios.csv`, la columna `horario` es el periodo para reservar y la entrega puede ocurrir hasta 30 minutos después: por eso el bloque de sala que termina a las 17:00 habla de préstamos hechos hasta las 17:30.

**Renovación (RF-28, prioridad C).** Una por préstamo, si nadie más pidió el libro; el material de reserva no se renueva. Para el personal académico y administrativo, una al año (art. 20). La biblioteca no ha respondido (P9). Saber si alguien más lo pidió depende de la lista de espera (RF-29).

## Cambios de estado

Todo cambio de estado de un préstamo pasa por **una sola función transaccional** de la capa de servicio, que actualiza juntas las tres tablas: `prestamo` (estado y fechas), `prestamo_item` (`vivo` y datos de devolución) y `ejemplar` (`estado`). Ninguna pantalla, acción ni tarea programada escribe esos campos por su cuenta. Es `cambiarEstado`, en `src/lib/prestamos.ts` (2026-12-24): cubre la solicitud, la entrega (directa o de lo apartado), la cancelación, la devolución y el recálculo (2026-12-27).

La base rechaza lo que quede a medias (`01-dominio.md`, Invariantes). La regla entre préstamo e ítems se revisa al hacer commit, así que el orden de las escrituras no importa, pero el error llega en el commit: el servicio debe atraparlo ahí. La base **no** revisa que `ejemplar.estado` coincida con el préstamo; eso depende de esta función.

**Toda cancelación guarda su motivo** en `prestamo.motivo_cancelacion` (2026-12-27); las sanciones lo van a necesitar:

| Motivo | Cuándo |
|---|---|
| `persona` | La canceló la persona, o ventanilla porque ya no la quiere |
| `no_recogida` | Pasó `limite_recogida`. En el minuto exacto todavía se puede recoger |
| `suspension` | Se suspendieron labores (Plazos) |
| `no_entregada` | No se entregó nada y algún libro no se encontró: no cuenta contra la persona |

**Entregar lo apartado** (2026-12-27): en ventanilla se pueden quitar o agregar libros y cambiar la modalidad. El préstamo se queda solo con los libros entregados. El que no se encontró queda `no_disponible`, con la fecha en `ejemplar.no_encontrado_en`, y pasa a la lista de ejemplares por revisar.

En una devolución parcial, el ítem devuelto deja de estar vivo y su ejemplar se libera; el préstamo sigue vivo hasta que se devuelve el último, y en esa misma transacción pasa a `devuelto`.

**No hay «deshacer»** (2026-12-24): una entrega o una devolución equivocada se corrige devolviendo y prestando de nuevo. Al corregir así un préstamo vencido, el nuevo nace con otra fecha y el retraso se borra: solo queda, en el préstamo cerrado, el que llevaba hasta la corrección. Hay que revisarlo al construir sanciones.

## Reglas que exigen cuidado

- Concurrencia: dos alumnos que apartan el mismo ejemplar a la vez, o dos solicitudes del mismo alumno. Las garantizan los índices únicos parciales; el servicio debe manejar el error de violación de unicidad y responder con un mensaje claro.
- El tope de 3 libros por préstamo y la regla de la categoría se validan en el servicio, en la misma transacción que crea el préstamo.
- Fechas en UTC; el cálculo de vencimiento usa el calendario institucional (días hábiles, suspensiones) en `America/Mexico_City` (RF-25).
- Fotocopia es una modalidad de uso, junto con casa y sala. Consulta sí se puede fotocopiar porque la fotocopiadora está dentro de la biblioteca (Q06, resuelta); cada categoría tiene `permite_fotocopia` configurable.

## Llamados y sanciones

- **Por revisar antes de construirlas:** corregir un préstamo vencido devolviéndolo y prestándolo de nuevo borra el retraso (Cambios de estado). Sin una regla para ese caso, serviría para evitar la sanción.
- Llamado de atención: por no recoger a tiempo, entre otras causas (por definir con el reglamento). Se avisa dentro de la aplicación (P10). Tres llamados generan una sanción y el conteo se reinicia.
- Duración de la sanción: de la tabla `sancion_regla` (`01-dominio.md`), con los valores iniciales de `fuentes/sanciones.csv`. Si rige esta tabla o el art. 44 sigue sin decidirse (Q58).
  - `tipo_falta` es la clave sin el número inicial: `1R1D` a `5R1D` son los niveles 1 a 5 de `R1D`. Excepción: `1NTS` a `5NTS` son cinco faltas distintas, con `nivel` vacío, como en el CSV.
  - La **reincidencia se cuenta por tipo de falta**: un retraso en sala (`RHS`) no sube el nivel de uno a domicilio (`RHD`). Cuándo se reinicia, en Q61 (las tablas del sitio anterior dicen «vigencia hasta un año»).
  - `dias` 0 no suspende, pero cuenta para la reincidencia. Si `definitiva` es verdadero, `dias` queda vacío; qué significa "Definitiva", en Q60.
  - "Todos" en el CSV son los cuatro tipos de usuario. Los retrasos en devolver libros solo tienen reglas para alumnos, empleados y profesores (Q55); el del material adicional (`RAD`) es para todos.
  - `DLT` (devolución por un tercero) se carga en la tabla, pero no se aplica sola (Q53).
- La universidad evalúa **eliminar las multas** por la baja demanda (P11). Por eso todo el módulo de sanciones va detrás del parámetro `sancion.multas_activas` (Q20): si está en falso, no se crean sanciones, pero el historial de llamados y la reposición de libros perdidos o dañados (P12) siguen existiendo.
- Mientras haya una sanción vigente, el usuario no puede solicitar libros (si eso incluye el uso en sala, Q62). Las sanciones se encadenan y se muestra cuándo termina la última. Condonar o ajustar exige motivo, rol autorizado y bitácora.
- No hay sanciones económicas: si se pierde o daña un libro, el prestatario repone el mismo ejemplar u otro similar. Regístralo como un estado del préstamo o de la sanción, sin montos. El plazo para reponer es menor a `sancion.dias_reposicion` (30) días, y el servicio queda suspendido hasta que se reponga (arts. 25 y 45; coincide con `3NTS`, "Definitiva (hasta reponer el libro)"). Esa suspensión también va detrás de `sancion.multas_activas`.

## Contradicciones entre fuentes

Precedencia: P y Q > CSV > reglamento (`README.md`). La regla que no se aplica se conserva aquí por si la biblioteca la confirma.

| Tema | Regla vigente | Regla que no se aplica | Pregunta |
|---|---|---|---|
| Horario | 07:00 a 20:00, sin fines de semana (P3) | De lunes a viernes de 06:30 a 23:50, sin sala a media tarde, y sábado de 09:00 a 13:50 (`horarios.csv`) | Q50 |
| Recogida a domicilio | 30 minutos (P6) | De 18:00 a 21:00; en viernes, de 17:00 a 20:00 (`horarios.csv`) | Q51 |
| Vencimiento de profesores | Fecha señalada, hasta 15 días (`horarios.csv`, arts. 5 y 20). Excepción a la precedencia, decidida por el equipo (2026-12-23) | 10:00 del día siguiente, sin distinguir tipo de usuario (P7) | Q52 |
| Plazo de empleados | El del alumno (`horarios.csv`) | Personal administrativo: hasta 15 días (art. 20) | Q52 |
| Devolución por un tercero | Permitida (P15) | Falta `DLT`, de 1 día a definitiva (`sanciones.csv`) | Q53 |
| Tesistas | Domicilio, como cualquier alumno (P1) | Sin préstamo a domicilio (art. 8) | Q54 |
| Días de `RAD` | 1, 3, 8, 15, 30 y definitiva, en seis niveles (sitio anterior; `sanciones.csv` corregido el 2026-12-23) | 1, 3, 5, 8 y definitiva, los mismos días que `DLT` (`sanciones.csv` antes de corregirlo) | Q56 |
| Días de profesores | Los de P3, sin fines de semana, como todos | Lunes a viernes, y sábado de 09:00 a 13:20: solo rige si se adopta el horario del CSV (sitio anterior; `horarios.csv` corregido el 2026-12-23, antes decía lunes a jueves, y el sábado solo «13:20») | Q50 |
| Sanción por retraso | Sin decidir | Tabla de `sanciones.csv`, o 3 días más 1 por cada día de retraso (art. 44) | Q58 |
| No recoger lo reservado | Sin decidir | Llamado de atención, tres hacen una sanción (P10), o falta `FNR` desde la primera vez (`sanciones.csv`) | Q59 |

## Pendiente de definir

Renovaciones (regla del reglamento sin confirmar, RF-28), si la ampliación en sala (P14) puede pasar del fin del bloque, lista de espera para libros prestados (se dijo que sí es posible apartarlos, RF-29), correo electrónico (Q23), la restricción a domicilio de los libros muy solicitados (Q63) y los motivos exactos que generan un llamado.
