# Requerimientos

Prioridad: M indispensable, S deseable, C solo si hay tiempo. Estado: pendiente, en curso o hecho (al 2026-12-15; las vistas del prototipo no cuentan como hecho mientras usen datos de ejemplo). Los ID se conservan de la versión del informe: hay saltos en la numeración y no se reutilizan (RF-56 y RF-57 son nuevos). Las prioridades de RF-51 a RF-53 son propuesta.

## Cuentas y seguridad

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-01 | Registro e inicio de sesión con correo y contraseña, como un sitio web normal; se permiten usuarios externos a la universidad (el acceso solo con Google no está confirmado). Google puede añadirse como método adicional (Q24) | M | hecho |
| RF-03 | Roles: usuario, bibliotecario (consulta; da de alta y elimina en el catálogo), administrador bibliotecario (además edita libros; configuración), administrador y consulta (solo lectura); el tipo de usuario (alumno, empleado, profesor, público) es aparte | M | hecho (2026-11-30; empleado y profesor, 2026-12-23): lista blanca en `src/lib/permisos.ts` y `exigir` en cada página y acción de `/admin`; el administrador asigna los roles en `/admin/usuarios/[id]` (RF-05) y el personal valida el tipo (RF-57) |
| RF-04 | Importar el padrón de alumnos desde CSV (activo o baja) y actualizarlo cada semestre, en una tabla propia con la matrícula como clave, no en `user` (`01-dominio.md`). Es probable que servicios escolares no lo entregue (Q44) | C (baja de M, 2026-12-22) | pendiente |
| RF-05 | Alta, baja y restablecimiento de cuentas del personal por el administrador | M | en curso: el administrador da y quita roles en `/admin/usuarios/[id]`; el restablecimiento de contraseña queda con RF-56 |
| RF-56 | Restablecer la contraseña de un usuario: por correo si hay SMTP (Q23); si no, lo hace un bibliotecario en ventanilla (propuesta en Q45) | M | pendiente |
| RF-57 | En el registro la persona elige Alumno, Empleado, Profesor o Externo y declara sus datos (matrícula, carrera y semestre; o número de trabajador); la cuenta queda como público con lo declarado pendiente, y el bibliotecario la cambia a alumno o trabajador al validar su credencial o contra el padrón (Q25) | M | hecho: el personal valida y corrige el tipo en `/admin/usuarios/[id]`; nadie valida su propia cuenta |
| RF-06 | Bitácora de auditoría: préstamos, devoluciones, sanciones, ediciones, bajas y cambios de configuración | M | en curso: se registran en `bitacora` el catálogo (alta, edición, baja y eliminación), la migración, la validación del tipo, los cambios de rol y la configuración; desde 2026-12-24 el servicio de préstamos (`src/lib/prestamos.ts`) también anota entregas, devoluciones, cambios de fecha y credenciales; faltan las sanciones |

## Catálogo y ejemplares

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-09 | Modelo de título y ejemplar: varios ejemplares por título, cada uno con UTM único (el UTM es el código de barras) | M | hecho: `titulo` y `ejemplar`; UTM único entre ejemplares vigentes (índice parcial `ejemplar_utm_vigente`) |
| RF-10 | Alta con autocompletado por ISBN desde una fuente externa; solo rellena lo que encuentre y permite corregir | M | hecho (2026-12-23): alta con Open Library; muchos ISBN mexicanos no están (de una muestra de 185, encontró el 40 %) |
| RF-11 | Alta totalmente manual (sin ISBN o no encontrado); obligatoria (P28) | M | hecho: alta manual en `/admin/catalogo` |
| RF-12 | Captura rápida e importación masiva desde CSV con los campos de la ficha, para migrar el acervo | M | en curso: la fase 1 de la migración del sistema heredado está hecha (`pnpm migracion:libros`); faltan la captura rápida y la importación por CSV |
| RF-13 | Validaciones al cargar y modificar libros (`02-catalogo-busqueda.md`, sección 1): ISBN con dígito verificador, UTM duplicados, obligatorios, valores de catálogo, rellenos y títulos duplicados | M | en curso: hechos los bloqueos (ISBN, obligatorios, valores de catálogo, fecha, rellenos, UTM único) y los avisos (ISBN repetido, ISBN mal impreso, título duplicado, LCC, UTM de una baja, ficha o UTM en conflicto, ficha de un título eliminado, salto de numeración); falta la importación por CSV (RF-12) |
| RF-14 | Estados del ejemplar: disponible, apartado, prestado, en sala, no disponible, baja | M | en curso: los seis estados están en la base y la baja funciona; `src/lib/prestamos.ts` asigna `prestado`, `en_sala` y, al devolver, `disponible` o `no_disponible` (2026-12-24); `apartado` llega con la solicitud en línea |
| RF-15 | Historial de cambios de cada título y ejemplar | S | hecho (2026-12-16): la ficha del personal muestra quién cambió el título y sus ejemplares, cuándo y qué campos, con los 50 cambios más recientes. Lo de un título eliminado solo se consulta en `bitacora` |
| RF-16 | Toma de inventario físico: escanear estantes y conciliar, con reporte de faltantes | S | pendiente |
| RF-17 | Generar e imprimir etiquetas con el UTM como código de barras | C | pendiente |
| RF-44 | Formulario de captura con los 22 campos de la ficha (`02-catalogo-busqueda.md`), con bibliotecario y fecha automáticos | M | hecho: formulario de `/admin/catalogo`, con `capturado_por` y fechas automáticos; desde 2026-12-15, también los datos anexos (campos 23 a 32) y las filas de ejemplares según el número de libros y de copias |
| RF-45 | Número de ficha único por título e inmutable; lo genera el sistema o se elige uno libre al crear el título | M | hecho: identidad generada por la base y trigger que impide cambiarla (`drizzle/0003_numero_ficha_inmutable.sql`); desde 2026-12-22 se reutilizan las fichas vacías (`src/lib/numeracion.ts`); desde 2026-12-23 dice al escribirla si está libre |
| RF-46 | Número UTM por ejemplar: manual, único entre vigentes y editable; lista con el siguiente y los libres, y reutilización de los libres; informe de huecos y retirados | M | en curso: manual, único entre vigentes, editable, reutilizable y con la lista del siguiente y los libres (2026-12-22, `src/lib/numeracion.ts`); avisa si fue de una baja, si está en conflicto (`numero_apartado`) o si se salta la numeración, y desde 2026-12-23 lo dice al escribirlo, sin esperar a guardar; falta el informe de huecos y retirados |
| RF-47 | Categorías configurables (Consulta, Tesis, Posgrado, INEGI, Libros y revistas) con indicadores de préstamo a domicilio y de fotocopia; Consulta solo se usa en sala (se puede fotocopiar) | M | hecho (2026-12-15): se agregan, editan y desactivan en `/admin/configuracion/categorias` |
| RF-48 | Clasificación LCC guardada con clave de orden y búsqueda por prefijo | M | hecho: `clasificacion_lcc_orden` y búsqueda por prefijo en el catálogo del administrador |

## Búsqueda y ficha

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-49 | Búsqueda por autor, clasificación, categoría, ISBN, título y número UTM; por fecha de captura y número de ficha solo para bibliotecarios; tolerante a acentos y errores de escritura | M | hecho (2026-12-15): `src/lib/busqueda.ts`, en `/catalogo` y `/admin/catalogo`; si nada coincide, busca palabras parecidas y lo avisa. Desde 2026-12-15 también encuentra por datos anexos, materias y contenido; desde 2026-12-22, por una parte del ISBN, y resalta las coincidencias en los resultados |
| RF-50 | Filtros y ordenamientos sobre los resultados | M | hecho (2026-12-15): filtros (también por coautor, colaboradores, traductor, editor, coordinador, materia y editorial o pie de imprenta), orden ascendente o descendente y página en la URL; los criterios del personal se descartan en el servidor para los demás. Desde 2026-12-22 los filtros activos se ven sobre los resultados y se quitan uno por uno |
| RF-51 | Ficha bibliográfica en el orden definido por la biblioteca (13 elementos) | M (propuesta) | hecho (2026-12-15): `/catalogo/[id]`, con los 13 elementos en orden y los datos anexos; el UTM de cada ejemplar solo lo ve el personal (Q16) |

## Circulación

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-18 | Solicitud en línea de hasta `prestamo.max_libros` libros eligiendo modalidad (las que su tipo de usuario tenga permitidas, también fotocopia; 2026-12-27), solo dentro del horario y hasta 30 minutos antes del cierre, con cuenta regresiva de 30 minutos (`03-circulacion.md`, Plazos) | M | en curso (2026-12-27): servicio y parámetros hechos; faltan las pantallas |
| RF-19 | Apartado del ejemplar y liberación automática al vencer la ventana | M | en curso (2026-12-27): en el servicio y en las lecturas, sin tarea programada (`03-circulacion.md`, Flujo) |
| RF-20 | Evitar doble apartado del mismo ejemplar y más de un préstamo vivo por alumno | M | en curso (2026-12-24): lo impiden los índices de la base y el servicio de entrega; la solicitud en línea ya lo cumple en el servicio (2026-12-27); faltan sus pantallas |
| RF-21 | El alumno puede cancelar su solicitud antes de recoger | M | en curso (2026-12-27): servicio hecho; falta la pantalla |
| RF-22 | Ventanilla: buscar por matrícula o folio, validar credencial, escanear un ejemplar disponible del mismo título y tomo que el apartado, que no tiene que ser el mismo (2026-12-27; si uno tiene número de tomo y el otro no, no son iguales), y activar el préstamo | M | hecho (2026-12-27): `/admin/prestamos/nuevo`; se usará cuando existan las pantallas de la persona (RF-18) |
| RF-23 | Préstamo directo en mostrador, sin solicitud previa | M (sube de S, 2026-12-24: con él y la devolución, la ventanilla opera sin la solicitud en línea) | hecho (2026-12-24): `/admin/prestamos/nuevo` |
| RF-24 | Devolución por escaneo con revisión de estado (bueno, o dañado con nota obligatoria), también parcial; lo dañado queda `no_disponible` y en la lista de ejemplares por revisar | M | hecho (2026-12-24): `/admin/devoluciones`, con la credencial; los ejemplares por revisar se ven en el Resumen (`/admin`) y la nota, en la página del ejemplar |
| RF-25 | Fecha de vencimiento automática según modalidad, tipo de usuario, bloques del horario y calendario institucional configurable (`03-circulacion.md`, Plazos); la de los profesores la fija el bibliotecario. Al agregar un día no hábil o guardar el horario se recalculan los préstamos a domicilio cuyo día de vencimiento cambió | M | hecho (2026-12-24): el cálculo (`src/lib/plazos.ts`), el horario, los minutos para recoger, los días no hábiles, el recálculo (`src/lib/prestamos.ts`) y la pantalla de préstamo; el límite de recogida se usará con RF-18 |
| RF-26 | Parámetros editables sin tocar código (ver RF-54) | M | hecho (2026-12-15): registro único de claves en `src/lib/parametros.ts`, editable en `/admin/configuracion`; las claves que faltan se agregan cuando se usen (`04-informes-configuracion.md`, sección 3) |
| RF-27 | Impresión y reimpresión del ticket; la copia por correo depende de contar con SMTP (Q23) | M | pendiente |
| RF-28 | Renovación de préstamos: una, si nadie más pidió el libro; el material de reserva no se renueva; personal académico y administrativo, una al año (art. 20; la universidad no ha respondido) | C | pendiente |
| RF-29 | Lista de espera para libros prestados (la universidad dijo que sí se puede apartar un libro prestado) | C (confirmar, Q21) | pendiente |

## Sanciones

Todo el bloque depende de `sancion.multas_activas` (Q20) y está bloqueado por Q58 a Q62, que no tienen valor por defecto.

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-30 | Registrar llamados de atención y llevar el conteo por alumno (tres = una sanción; se reinicia) | M | pendiente |
| RF-31 | Aplicar la sanción automáticamente al tercer llamado, con duración configurable | M | pendiente |
| RF-32 | Sanciones por retraso y por daño, propuestas por el sistema según `sancion_regla` y la reincidencia por tipo de falta, y confirmadas por el bibliotecario | M | pendiente |
| RF-33 | Encadenar sanciones, mostrar cuándo termina la última y bloquear solicitudes mientras haya una vigente | M | pendiente |
| RF-34 | El alumno ve sus sanciones, el motivo y cuándo terminan | M | pendiente |
| RF-35 | Condonar o ajustar una sanción con motivo, rol autorizado y bitácora | S | pendiente |

## Notificaciones

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-36 | Correo para confirmar solicitud, ventana por vencer, llamado, vencimiento y sanción. **Sin SMTP por ahora**; se retoma si TI ofrece uno (Q23) | M → por confirmar | pendiente |
| RF-37 | Avisos dentro de la aplicación con el mismo contenido (hoy son el canal principal; P10) | M (sube de S por no haber SMTP) | pendiente |

## Informes y configuración

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-38 | Panel con préstamos por periodo, más solicitados, sin movimiento, por carrera, no recogida, devoluciones tardías, sanciones e inventario por estado | M | en curso (2026-12-27): hechos el acervo y los préstamos en `/admin/estadisticas`, sumando el historial del sistema anterior; faltan por carrera, no recogida y sanciones |
| RF-39 | Filtros por periodo, carrera y semestre; exportación a PDF, Excel y CSV | M | en curso (2026-12-27): el acervo se filtra por fechas de captura, categoría, LCC y estado; los préstamos, por periodo, modalidad, tipo de usuario, categoría y LCC; faltan carrera y semestre (ya se guardan en cada préstamo) y la exportación |
| RF-40 | Informes para vicerrectoría agregados y sin datos personales por defecto | S | pendiente |
| RF-41 | Historial de préstamos de cada alumno, visible para él y para el bibliotecario | M | pendiente |
| RF-52 | Estadísticas e informes mensuales y anuales sobre préstamos, libros, usuarios y más | M (propuesta) | en curso (2026-12-27): altas del acervo y préstamos por mes y por año; faltan los de usuarios |
| RF-53 | Impresión del inventario con filtros, selección de columnas y orden | M (propuesta) | pendiente |
| RF-54 | Sección de configuración para el administrador bibliotecario: parámetros y catálogos editables (incluida el alta de carreras nuevas), con validación y bitácora | M | hecho (2026-12-15): `/admin/configuracion` edita los parámetros y los catálogos de categorías, carreras, idiomas, países y formas de obtención; faltan las claves que todavía no se usan (`04-informes-configuracion.md`, sección 3) |

## Continuidad

| ID | Requerimiento | Prio | Estado |
|---|---|---|---|
| RF-42 | Registro posterior de préstamos hechos en papel durante una caída, conservando la fecha y hora reales | S | pendiente |
| RF-43 | Exportación completa de los datos en formato abierto en cualquier momento | M | pendiente |

## Metas no funcionales (hipótesis a calibrar)

- Compatibilidad: últimas 2 versiones de Chrome, Edge, Firefox y Safari (escritorio y móvil); responsivo desde 360 px.
- Rendimiento: carga inicial menor a 3 s con 2 Mbps; búsqueda menor a 1 s en el percentil 95; pruebas de carga con 3 veces el pico estimado (50 préstamos diarios).
- Disponibilidad: 99 % mensual en horario de atención, con procedimiento de contingencia (se avisa al técnico, P31).
- Integridad: préstamos atómicos; reglas críticas también en la base de datos; cero dobles asignaciones en pruebas de concurrencia.
- Seguridad: registro e inicio de sesión con contraseña (usar el mecanismo de hash de Better Auth, verificado en su documentación), límite de intentos y de registros por IP, contraseña de 8 a 128 caracteres con al menos una mayúscula y un carácter especial (validada en el servidor; el registro muestra las reglas que ya cumple y si la confirmación coincide mientras se escribe), sin privilegios por autoregistro (el rol y el tipo de usuario los asigna el personal); TOTP para el personal por decidir; sesiones con cookie HttpOnly; protección OWASP Top 10; HTTPS; secretos fuera del repositorio; auditoría de dependencias.
- Privacidad: sin CURP, aviso de privacidad, acceso por rol; la universidad es pública, el área jurídica confirma la ley aplicable (P19).
- Respaldo (Q46): diario, copia fuera del servidor, restauración probada cada mes; pérdida máxima 24 h, recuperación en 4 h.
- Usabilidad: ventanilla con foco permanente en el campo de escaneo y operación con teclado; préstamo en menos de 30 s tras identificar al alumno; WCAG 2.1 AA; español de México.
- Mantenibilidad: TypeScript estricto, migraciones versionadas, cobertura de al menos 70 % en reglas de negocio.
- Salida de datos: CSV de importación y exportación; exportación completa en formato abierto.
