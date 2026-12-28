# Informes, impresión de inventario y configuración

## 1. Estadísticas e informes (RF-38, RF-39, RF-52, RF-53)

El cliente pidió: estadísticas e informes **mensuales y anuales** sobre préstamos, libros, usuarios, etc.; impresión del **inventario**; y filtros para decidir **qué información se muestra y cómo**. La lista exacta de informes no está cerrada (Q13); empieza por estos y hazlos extensibles.

| Informe | Contenido | Filtros |
|---|---|---|
| Préstamos | Total por mes y por año; por modalidad (casa, sala, fotocopia); por categoría; por tipo de usuario; tasa de no recogida; devoluciones tardías | Periodo (mes o año), modalidad, categoría, tipo de usuario |
| Libros | Más solicitados; títulos sin movimiento; altas del periodo (por fecha de captura); bajas con motivo | Periodo, categoría, prefijo LCC |
| Usuarios | Usuarios con préstamos en el periodo; por carrera y semestre; sanciones vigentes | Periodo, carrera, semestre |
| Inventario | Títulos y ejemplares por categoría, por clasificación y por estado | Categoría, LCC, estado |
| Numeración UTM | UTM disponibles, retirados y huecos | — |

Estado (2026-12-27): `/admin/estadisticas` tiene dos pestañas, cada una con sus filtros en la URL.

- **Préstamos** (`src/lib/circulacion.ts`): por año o mes, modalidad, categoría y tipo de usuario; títulos más prestados; devoluciones a tiempo y títulos sin préstamos. Filtros: periodo, modalidad, tipo de usuario, categoría y prefijo LCC.
- **Acervo** (`src/lib/estadisticas.ts`, 2026-12-22): altas por año o mes, títulos o ejemplares por categoría, clase LCC, década de publicación y tema, ejemplares por estado y motivos de baja. Filtros: qué contar, fechas de captura, categoría, prefijo LCC, estado y qué gráficas se muestran. Las fechas se comparan con la captura del título o del ejemplar, según lo que se cuente; en los motivos de baja, con la fecha de baja. Los motivos de baja son texto libre, así que el rol `consulta` no los ve (RF-40).

Faltan la tasa de no recogida y las sanciones (dependen de circulación), los informes de usuarios y por carrera y semestre, la numeración UTM, la exportación y la impresión del inventario.

Los préstamos salen de dos tablas: `prestamo` y `prestamo_heredado`, el historial del sistema anterior (Q29, 2026-12-25). Se unen en un solo lugar, con estas reglas (2026-12-27):
- Se cuenta por libro: cada fila heredada es un libro prestado y equivale a un `prestamo_item`, no a un `prestamo`, que agrupa varios. Un préstamo de tres libros cuenta tres.
- Un préstamo cuenta en la fecha en que se entregó. Una solicitud que no se entregó no cuenta.
- El tipo de usuario es el que tenía la persona al recibir los libros. La categoría y la clasificación son las que el título tiene hoy.
- Lo que no tiene modalidad o tipo de usuario se muestra como «Sin dato»; solo pasa en el historial anterior.
- Devoluciones a tiempo: de los libros devueltos, los que llegaron a más tardar en su vencimiento. Solo préstamos de este sistema, porque el anterior no guardaba el vencimiento. Los vencidos sin devolver se dicen aparte.
- El registro empieza en octubre de 2004: antes solo hay 13 préstamos sueltos (1 de 2003 y 12 de 2004), que sí se cuentan. Por eso un título sin préstamos dice «Ninguno desde 2004» y no «Nunca», y la gráfica por año avisa que 2004 solo incluye de octubre a diciembre (2026-12-27).
- Desde 2020 el registro heredado está incompleto (devoluciones cargadas, por año del préstamo: 5 986 en 2019, 1 119 en 2020, entre 112 y 299 por año de 2021 a 2024 y ninguna en 2025). Comparar años de antes y después de 2020 no mide la demanda. Si el periodo toca fechas desde 2020 hasta `prestamo.registro_completo_desde` (sección 3), la pantalla lo avisa.
- El historial heredado no tiene carrera ni semestre: los informes por carrera o semestre solo cubrirán los préstamos nuevos.
- El historial heredado no aparece en la lista de Préstamos ni en la ficha de ninguna persona.

Títulos sin préstamos: los que tienen ejemplares vigentes, se capturaron antes de que terminara el periodo y no se prestaron en él. La lista es completa, en orden de clasificación, con el último préstamo de cualquier fecha y la fecha de captura. Sirve para revisar el estante: avisa que no se dé de baja un libro solo por aparecer ahí. La página del título (`/admin/catalogo/[id]`) dice cuántas veces se prestó, cuántas en el sistema anterior y cuándo fue la última.

Impresión de inventario:
- El bibliotecario elige filtros (categoría, rango LCC, estado, fecha de captura), **columnas** (número de ficha, UTM, título, autor, LCC, ejemplares, estado…) y **orden**; ve una vista previa.
- Salida: página optimizada para imprimir, PDF, CSV y Excel. El encabezado (nombre de la institución, logotipo) es configurable (Q13).
- Los informes para vicerrectoría son agregados y sin datos personales por defecto (RF-40).
- Los cálculos se hacen con consultas SQL agregadas en el servidor; no cargues tablas completas en el navegador. Los periodos usan `America/Mexico_City`.

## 2. Configuración: principio de diseño

"Es probable que salgan más cambios": todo lo que pueda cambiar sin tocar código se vuelve un valor editable por el administrador bibliotecario en la sección de configuración. Hay dos mecanismos:

- **Parámetros** (`parametro`: clave, valor JSON, descripción, quién y cuándo lo cambió). Para valores sueltos y estructuras pequeñas.
- **Catálogos** (tablas con `nombre/etiqueta`, `activo`, `orden`). Para listas que crecen o se desactivan: categorías, idiomas, países, motivos de baja, tipos de usuario.

Reglas de implementación:
1. Define cada clave en un registro único en el código (clave, tipo, valor por defecto, esquema Zod, descripción, rol que puede editarla). Una clave desconocida o con valor inválido se rechaza al guardar; al leer, si falta, se usa el valor por defecto.
2. Lee los parámetros solo a través de un módulo de servicio tipado (por ejemplo `getParametro("prestamo.max_libros")`), nunca con consultas sueltas. Puedes cachear, pero invalida al guardar.
3. Cada cambio de configuración va a la bitácora (RF-06): quién, cuándo, valor anterior y nuevo.
4. Los catálogos no se borran si están en uso: se **desactivan**. Los registros viejos conservan su valor.
5. Los cambios de parámetros no reescriben datos históricos: un préstamo ya entregado conserva su vencimiento calculado. El calendario es la excepción: agregar un día no hábil o guardar `biblioteca.horario` recalcula los préstamos a domicilio cuyo día de vencimiento cambió (`03-circulacion.md`, Plazos; el horario, 2026-12-24).
6. Ruta y permisos: pantalla "Configuración" solo para el administrador bibliotecario y el administrador; el bibliotecario no la edita (2026-11-30). Autorización en el servidor.

## 3. Parámetros iniciales

Valores por defecto tomados de las respuestas de la universidad. "Por definir" significa que no hay dato: crea la clave, no un valor inventado.

Estado (2026-12-15): se editan en `/admin/configuracion` las claves `biblioteca.horario`, `prestamo.*`, `sala.horas`, `sancion.llamados_para_sancion`, `sancion.multas_activas`, `registro.*` y `formulario.campos_obligatorios`. Las de préstamos y `usuarios.modalidades_por_tipo` las usa el préstamo directo (2026-12-24); las de sanciones no tienen efecto. `prestamo.ventana_recogida_min` se usa en el inicio y se edita junto con el horario. `prestamo.dias_domicilio` y `prestamo.max_dias_profesor` se editan desde 2026-12-23. Se agregarán al usarse `sancion.dias_reposicion` (sanciones) e `informes.encabezado` (informes). `biblioteca.horario` se guarda por bloques y se edita dibujando la semana (2026-12-23); `drizzle/0020_horario_bloques.sql` convierte el que tuviera la forma anterior, `{ dias, abre, cierra }`. Agrega un `hasta` que ya no se usa: se ignora al leer y desaparece al guardar. La pantalla se divide en pestañas por tema (`?seccion=`): horario, préstamos y sanciones, cuentas, libros y listas (2026-12-23).

| Clave | Valor inicial | Origen |
|---|---|---|
| `prestamo.ventana_recogida_min` | 30, igual todos los días y en todas las modalidades (Q51). Se edita en Horario de atención: las solicitudes terminan esos minutos antes del cierre | P6 |
| `prestamo.max_libros` | 3 | P8 |
| `prestamo.dias_domicilio` | 1: días de vencimiento que tienen alumnos y empleados a domicilio (`03-circulacion.md`, Plazos) | P7 |
| `prestamo.hora_vencimiento` | `10:00` del día que resulte de `prestamo.dias_domicilio` | P7 |
| `prestamo.max_dias_profesor` | 15 (Q52) | Art. 20 |
| `sala.horas` | 2, o hasta el fin del bloque si llega antes; ampliable si nadie espera | P14, CSV |
| `prestamo.registro_completo_desde` | Vacío: fecha desde la que todos los préstamos se registran en este sistema, de 2020 en adelante. Mientras esté vacía, el aviso de registro incompleto de las estadísticas llega hasta hoy. No se deduce del primer préstamo, porque durante el piloto se usan los dos sistemas | Decisión 2026-12-27 |
| `sancion.llamados_para_sancion` | 3 | P10 |
| `sancion.multas_activas` | verdadero (la universidad evalúa eliminarlas) | P11 |
| `sancion.dias_reposicion` | 30: el material dañado o perdido se repone en menos de esos días | Arts. 25 y 45 |
| `registro.dominios_alumno` | `["gs.utm.mx"]` | Decisión 2026-11-21 (sin padrón aún) |
| `registro.dominios_trabajador` | `["gs.utm.mx", "mixteco.utm.mx"]`; vale para empleados y profesores | Decisión 2026-11-21 (sin padrón aún) |
| `registro.semestre_max` | `{ por_defecto: 10, por_carrera: { POS: 4, MAE: 4 } }` | Decisión 2026-11-21; `MAE` es propuesta (Q37) |
| `biblioteca.horario` | Lista de bloques por día, con las modalidades que admite cada uno: `[{ dias: [1, 2, 3, 4, 5], desde: "07:00", fin: "20:00", modalidades: ["domicilio", "sala", "fotocopia"] }]` (1 es lunes). Se solicita desde `desde` hasta `prestamo.ventana_recogida_min` minutos antes de `fin`; `fin` es el límite para recoger y entregar en cualquier modalidad y para devolver en sala (el "máx." del CSV). Cada día está en un solo bloque y abre más minutos que la ventana; si no, no se guarda ninguno de los dos parámetros. Cómo se usan, en `03-circulacion.md`, Plazos. El inicio muestra si está abierto y esta semana con los días no hábiles aplicados; en vacaciones, también el horario al volver | Horas: P3; un horario por día: decisión del equipo (2026-12-23); bloques: CSV, cuyas horas quedan por confirmar (Q50) |
| `usuarios.modalidades_por_tipo` | alumno, empleado, profesor: casa, fotocopia, sala; público: sala y fotocopia. Se edita como una tabla de casillas; un tipo sin ninguna no puede pedir libros (2026-12-24) | P1 |
| `usuarios.solicitan_en_linea` | alumno, empleado y profesor: qué tipos pueden solicitar en línea. Se edita con casillas; sin ninguna, nadie solicita en línea. En ventanilla no se revisa. Tendrá efecto cuando existan las pantallas de la solicitud | Decisión 2026-12-27 |
| `prestamo.max_sin_recoger_dia` | 3: solicitudes en línea que una persona puede cancelar o dejar sin recoger en un día (`America/Mexico_City`). Al llegar, ya no solicita en línea hasta el día siguiente; en ventanilla se le presta igual. No cuentan las canceladas por suspensión de labores ni las que la biblioteca no pudo entregar. Tendrá efecto con las mismas pantallas | Decisión 2026-12-27 |
| `formulario.campos_obligatorios` | título, categoría y un ejemplar (propuesta) | Q10 |
| `informes.encabezado` | nombre: Departamento de Servicios Bibliotecarios, Documentales y Archivo Histórico de Minería (nombre oficial, 2026-11-30); logotipo por definir | Q13 |

Catálogos iniciales:

| Catálogo | Valores iniciales | Notas |
|---|---|---|
| `categoria` | Consulta (no prestable a domicilio), Tesis, Posgrado, INEGI, Libros y revistas | Atributos `permite_domicilio` y `permite_fotocopia`; por ahora solo Consulta no sale a domicilio (Q06); Tesis, Posgrado e INEGI arrancan prestables, por confirmar |
| `carrera` | IC Ingeniería Civil, IA Ingeniería en Alimentos, ICO Ingeniería en Computación, ID Ingeniería en Diseño, IE Ingeniería en Electrónica, IFA Ingeniería en Física Aplicada, II Ingeniería Industrial, IMA Ingeniería Mecánica Automotriz, IM Ingeniería en Mecatrónica, IQPS Ingeniería Química en Procesos Sostenibles, LCE Licenciatura en Ciencias Empresariales, LMA Licenciatura en Matemáticas Aplicadas, LEM Licenciatura en Estudios Mexicanos modalidad virtual, POS Posgrado; falta MAE Maestría (Q37, código propuesto) | Se guarda el código en `user.carrera` y en `titulo.carrera` (tesis); sembrado por migración. Las carreras aumentan: el administrador bibliotecario da de alta carreras nuevas desde la configuración (código, nombre y su semestre máximo en `registro.semestre_max`) y desactiva las que cierren (2026-11-30). El código se puede cambiar y lleva solo dígitos; al cambiarlo se actualiza en las cuentas, las tesis y `registro.semestre_max`. Los sembrados con letras se conservan hasta que se cambien (2026-12-22) |
| Idiomas | Español, inglés y los que use la biblioteca; por definir | Q11; sembrados Español e Inglés (2026-12-15). En los catálogos sin código propio, el código se deriva del nombre al agregarlo y ya no cambia |
| Países | Lista de países; por definir si con códigos MARC | Q11; sembrados 198 sin códigos MARC (2026-12-16): los Estados de la ONU, Ciudad del Vaticano, Palestina, Taiwán, Puerto Rico y Hong Kong. Los que ya no existen (Unión Soviética, Checoslovaquia…) se agregan desde la configuración si hacen falta |
| Motivos de baja | Extravío, deterioro, donación (del informe; por confirmar) | Baja con historial; hoy es texto libre, falta el catálogo |
| Tipos de usuario | Alumno, empleado, profesor, público | P1; `trabajador` se divide en empleado y profesor (2026-12-23) |
| `dia_no_habil` | Vacío; calendario por definir (suspensiones, feriados; Q57) | P7. Tabla propia (fecha, tipo y motivo), no `catalogo_valor` ni parámetro; se edita en `/admin/configuracion/dias-no-habiles` (2026-12-23): se captura, se edita y se quita por rango en un calendario (del, al, tipo y motivo; sin «Al», es un solo día) y se guarda una fila por fecha. Los tipos son una lista fija en el código. Quién los captura, en Q67 |
| `sancion_regla` | Las 66 filas de `fuentes/sanciones.csv` | Tabla propia, no `catalogo_valor`; reemplaza al parámetro `sancion.tabla` (2026-12-23). Columnas en `01-dominio.md`; se edita aquí y solo tiene efecto con `sancion.multas_activas` |

Cualquier regla nueva que mencione el cliente entra aquí primero como parámetro o catálogo, y recién después como código.
