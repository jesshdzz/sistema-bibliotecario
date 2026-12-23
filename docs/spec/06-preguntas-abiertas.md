# Preguntas abiertas

Cada pregunta trae una **propuesta por defecto** para poder avanzar sin inventar: constrúyela aislada y configurable, y márcala en tu respuesta. Cuando el cliente responda, actualiza este archivo (mueve la pregunta a "Resueltas" con la fecha) y la spec que corresponda.

## Catálogo (pendientes, pueden esperar)

**Q09. Formato del número LCC.** Ejemplos del cliente: `PQ2226`, `C65`, `D8`. Por defecto: un campo de texto con validación laxa y clave de orden.

**Q10. Campos obligatorios del formulario.** La lista del cliente terminaba con un renglón vacío: ¿faltaba un campo? Por defecto: obligatorios título, categoría y un ejemplar; configurable.

**Q11. Idiomas y países: lista cerrada con códigos MARC o texto libre.** Por defecto: catálogos editables, sin códigos.

**Q13. Informes: lista exacta de estadísticas y plantilla de impresión del inventario (encabezado, logotipo).** Por defecto: los de `04-informes-configuracion.md`.

**Q14. ¿Una o varias categorías por título?** Por defecto: una.

**Q15. Encabezamientos de materia: ¿vocabulario controlado (por ejemplo LCSH) o texto libre?** Por defecto: texto libre con autocompletado de los ya usados.

**Q16. ¿Qué ve el alumno?** Número de ficha, UTM y campos internos. Por defecto: el alumno ve la ficha completa de la lista de 13 elementos; el UTM de cada ejemplar solo lo ve el bibliotecario, aunque pueda buscar por UTM.

**Q17. "Pie de imprenta" frente a editorial, país y fecha.** La ficha muestra "Lugar, editorial y año". Por defecto: guardar lugar, editorial y fecha por separado y componer el pie de imprenta; permitir sobrescribirlo con texto libre.

## Generales (siguen abiertas)

**Q19. Licencia del código.** La universidad dijo "abierta y libre" (P30), sin especificar. Por defecto: sin archivo LICENSE hasta decidirlo.

**Q20. ¿Se eliminan las multas?** Por defecto: el módulo de sanciones detrás de `sancion.multas_activas`, activado.

**Q21. Prioridad de RF-28 (renovaciones) y RF-29 (lista de espera).** Por defecto: C.

**Q22. Hardware de lectura.** La credencial trae QR; los lectores Honeywell MS9520 existentes tienen el cable dañado y, según lo investigado, solo leen 1D (confirmar con el fabricante). La impresora Epson TM-U210D ya no funciona. Por defecto: no depender de ningún lector concreto; el campo de escaneo acepta texto y el lector se resuelve después (posible lectura con cámara).

**Q23. Correo electrónico (SMTP).** Ahora pesa más: con registro propio, el correo serviría para verificar cuentas y restablecer contraseñas, además de los avisos. Por defecto: sin correo; cuentas sin verificar (sin privilegios hasta que el bibliotecario valide), restablecimiento de contraseña en ventanilla y avisos dentro de la aplicación.

**Q24. ¿Se ofrece también el inicio de sesión con Google?** No se confirmó el acceso solo con Google Workspace y habrá usuarios externos. Por defecto: solo correo y contraseña; Google como método adicional queda fuera hasta decidirlo.

**Q25. ¿Cómo se acredita que un usuario es alumno o trabajador?** Por defecto: el registro declara el tipo y los datos, pero la cuenta es pública hasta que el bibliotecario valide la credencial en ventanilla (o el correo institucional contra el padrón) y cambie el tipo de usuario. Pendiente de confirmar con el cliente; el mecanismo ya está decidido (2026-11-21).

**Q38. ¿Qué hace el rol bibliotecario en ventanilla?** Los bibliotecarios pidieron que el rol bibliotecario solo lea y consulte, y que las operaciones cruciales (carga, baja y actualización de libros, configuración) sean del administrador bibliotecario (2026-11-30), pero no dijeron quién opera la ventanilla. Por defecto: el bibliotecario consulta el catálogo y los informes y opera la ventanilla (activar préstamos, devoluciones, llamados, confirmar sanciones y validar el tipo de usuario, RF-57); condonar o ajustar sanciones (RF-35) es del administrador bibliotecario.

**Q42. Proxy inverso de producción (TI).** ¿Qué IP o CIDR tiene, envía `X-Forwarded-For` y el campus sale a internet por una sola IP? De eso depende que el límite de intentos cuente por persona o para todos juntos. Por defecto (propuesta, 2026-12-22): `TRUSTED_PROXIES` vacía y 30 intentos por IP en inicio de sesión y otros 30 en registro. better-auth reinicia la cuenta solo tras 60 segundos sin intentos admitidos, y los inicios de sesión correctos también cuentan: si el campus comparte IP, un uso continuo puede agotar el cupo aunque nunca haya 30 intentos en un minuto.

**Q43. ¿Puede pedir un libro en mostrador alguien sin cuenta (biblioteca)?** Afecta al préstamo directo (RF-23): `prestamo.usuario_id` es obligatorio. Por defecto (propuesta, 2026-12-22): no; la cuenta es obligatoria y quien no la tenga se registra antes de pedir.

**Q44. ¿Entregará servicios escolares el padrón de alumnos, y con qué columnas?** Según el equipo, es probable que ya no lo entregue (2026-12-22). Por defecto (propuesta): RF-04 baja a prioridad C y no se crea su tabla; el tipo de usuario se valida solo en ventanilla (Q25).

**Q45. ¿Quién restablece contraseñas sin correo, y cómo (RF-56; biblioteca y equipo)?** Por defecto (propuesta, 2026-12-22): el bibliotecario, las de cuentas con rol `usuario`; el administrador, las del personal. Contraseña temporal que se muestra una sola vez, cambio obligatorio al entrar, cierre de las sesiones abiertas y registro en `bitacora` sin la contraseña.

**Q46. ¿Dónde se guarda la copia externa del respaldo y quién la programa (TI)?** Por defecto (propuesta, 2026-12-22): solo un script de `pg_dump` y una guía de restauración; aún no se escriben.

**Q47. ¿Qué formato tiene el número de trabajador (biblioteca)?** Por defecto (propuesta, 2026-12-22): solo dígitos, sin longitud fija; se cambia en un solo lugar (`src/lib/registro.ts`). Si lleva letras, hoy un trabajador no podría registrarse con él.

## Migración del sistema heredado (para la próxima visita)

Base entregada: `biblioteca_20261119.sql` (PostgreSQL 8.2, sin claves ni restricciones, texto Latin-1 en mayúsculas, sin tabla de usuarios). Decisiones del equipo (2026-11-24): la primera fase migra solo libros (títulos, ejemplares, materias, notas, tesis) con un ETL en el repositorio que pasa por un esquema `legacy`; se conserva el folio como `numero_ficha`; el texto se convierte de mayúsculas; `tipo_autor` queda nulo; no se migran credenciales (el personal crea cuenta nueva). Respuestas del cliente (2026-11-30): este dump es el corte (Q34) y una fase posterior migra revistas, artículos, material audiovisual e historial de préstamos (Q29, Q32, Q33). El dump trae datos personales y contraseñas del personal y de usuarios externos: se resguarda fuera del repositorio.

**Indicio de sqlmap en el sistema anterior (2026-12-22).** El dump contiene las tablas `sqlmapfile` y `sqlmapoutput`, que son indicio de uso de sqlmap (herramienta de inyección SQL) contra el sistema anterior; no se sabe si fue un ataque o una auditoría. Las contraseñas del dump se dan por comprometidas: no se migran ni se reutilizan.

**Q27. UTM repetidos: 73 números en 146 ejemplares.** Por defecto: esos ejemplares quedan fuera de la migración y se entrega un CSV de conflictos para que la biblioteca asigne el UTM correcto. Entregado como `utm_repetidos.csv` (2026-11-24); las correcciones llegaron en papel y falta digitalizarlas.

**Q28. Estado real de los ejemplares.** El sistema heredado no registra bajas; 671 préstamos apuntan a UTM que ya no existen y 64 títulos no tienen ejemplares. ¿Hay inventario reciente? Por defecto: todos entran como `disponible`. Ya se entregaron `titulos_sin_ejemplares.csv` (64 títulos) y `ejemplares_sin_ficha.csv` (7 ejemplares); los préstamos a UTM inexistentes y el inventario siguen sin respuesta. Desde el 2026-12-22 los UTM libres se reutilizan: la fase 2 debe relacionar cada préstamo heredado por UTM **y** ficha del sistema anterior, nunca solo por UTM, o el historial quedaría en el libro que reutilizó el número.

**Q30. Significado de los códigos heredados.** `tipo_usu` 1–4, `tipo_prest` 0–2, `prestamos.status` 3 y la tabla `cargos`. Por defecto (deducido de los datos, sin confirmar): `tipo_usu` 1 alumno, 2 profesor, 3 externo; `tipo_prest` 1 sala, 2 domicilio; `status` 3 apartado sin recoger. Indicios (2026-12-14): `tipo_usu` 1 alumno (las sanciones de `descripcion_san` dicen «el alumno»; matrículas de 10 dígitos); 2 profesor o trabajador (números de 3 o 4 dígitos, con sanciones propias terminadas en `P`); 3 una sola cuenta, «UTM», con 384 libros de inglés prestados en 2006 sin devolver (¿préstamo a un área?); 4 números de 3 o 4 dígitos con las sanciones de alumno (sin identificar). `tipo_prest` 1 sala (98 % se devuelve el mismo día), 2 domicilio, 0 solo en 62 préstamos de 2004. `status` 1 préstamo activo con UTM; 3 reserva sin UTM asignado (16, de 2025 y 2026). `cargos` (779 filas, 2002–2009): ficha, fecha, material (`L`, `CD`, `S`, `C`) y cantidad, a veces negativa; ¿altas y descargos de inventario?

**Q39. Columna `adicional` (`C`, `V`, `S`, `CD`, `NINGUNO`).** Queda abierta de Q26. ¿Qué significan `C`, `V` y `S`? ¿`CD` equivale al prefijo `CD` (material audiovisual adjunto)? Por defecto: pasa a notas generales. Indicios (2026-12-14): es el tipo de material anexo y coincide con las tablas de anexos del sistema anterior: `C` casete (65 de 67 títulos están en `cassette`), `V` video (17 de 20 en `videos`), `S` software (5 de 17 en `software`), `D` diapositivas (1), `CD` disco compacto (103 de 121 llevan el prefijo `CD`); `NINGUNO` y `.` no tienen anexo.

**Q40. ¿Con qué UTM se prestan los números de revista y el material audiovisual?** Queda abierta de Q32. El número de edición de las revistas choca con 13 783 UTM de libros, y el material audiovisual se presta por tipo y número (`madicional`). Por defecto: no se usan como UTM; se decide antes de la fase 2.

**Q41. Clave de carrera `1` en tesis.** 13 tesis usan la clave 1, que no existe en la tabla `carreras` heredada. Por defecto: sin carrera. Se entregó `tesis_datos_faltantes.csv` (2026-12-14): 251 tesis con algún dato faltante, 113 de ellas sin carrera (clave 0, clave 1 o clasificación `T` sin registro en la tabla de tesis); muchas de clave 0 son de otras universidades, según su nota de tesis.

## Resueltas

| Fecha | Pregunta | Respuesta |
|---|---|---|
| 2026-12-22 | Qué admite cada campo | Cada campo solo deja escribir lo que le corresponde: dígitos en ficha, UTM, tomo, copia, matrícula y códigos; letras en nombres de personas, países, idiomas, carreras y obtenciones. El UTM deja de aceptar letras. Detalle en `02-catalogo-busqueda.md`, sección 1 |
| 2026-12-22 | Reutilizar fichas y UTM (completa Q02) | El cliente pide reutilizar también las fichas vacías al crear un título, y elegir el UTM de una lista con los libres y el siguiente. No se ofrecen los números que el sistema anterior ya usaba y no se migraron (29 fichas y 107 UTM). No se crean los parámetros `utm.*`: siempre se muestran los libres y el siguiente. Por preguntar: si la ficha se escribe en el libro o en tarjetas |
| 2026-12-22 | Formato de la matrícula | Siempre son 10 dígitos, sin letras: año de ingreso (4), carrera (2) y número de ficha al inscribirse (4, sin uso; no es la ficha de un título). Ejemplo: `2022020011` ingresó en 2022 a Computación (`02`). El sistema solo valida los 10 dígitos; no compara el año ni la carrera con lo declarado |
| 2026-12-22 | Código de las carreras (completa la fila «Carreras nuevas» del 2026-11-30) | Se puede editar desde la configuración y solo acepta dígitos. Los códigos con letras que se sembraron siguen valiendo hasta que la biblioteca los cambie |
| 2026-12-22 | «Es tesis» (cambia la forma de Q05) | Se quitan la casilla de la captura y el filtro «Solo tesis»: repetían la categoría Tesis. Un título es tesis si su categoría es Tesis |
| 2026-12-15 | Datos anexos y búsqueda | Los bibliotecarios buscan por coautor, traductor, editor, tema, etc. y los títulos no aparecían. Se agregan a la captura los datos anexos (coautor, traductor, editor, compilador, coordinador, asesor, ilustrador, prólogo, prefacio e introducción), un campo de texto por función, y la búsqueda los encuentra junto con las materias y el contenido; filtros en `02-catalogo-busqueda.md`, sección 4. Temas y encabezamientos de materia son una sola lista (propuesta aceptada) |
| 2026-12-14 | Validación del tipo de usuario (Q38, RF-57) | El bibliotecario valida el tipo en ventanilla y corrige lo declarado contra la credencial (matrícula, carrera, semestre o número de trabajador, y el tipo mismo). Nadie valida su propia cuenta. Cambiar roles es solo del administrador (RF-05) |
| 2026-12-14 | Permisos del catálogo (reemplaza en parte la fila de roles del 2026-11-30) | El bibliotecario también da de alta títulos y ejemplares, elimina títulos (con las mismas reglas) y da de baja ejemplares. Editar títulos y ejemplares, la configuración y condonar sanciones siguen siendo del administrador bibliotecario y del administrador |
| 2026-12-14 | Q36. ISBN inválidos y fichas duplicadas | Las correcciones de los bibliotecarios llegaron en papel. Mientras se digitalizan, el ISBN inválido no entra a `titulo_isbn` y queda en notas generales (el título y sus ejemplares sí se migran), y las fichas duplicadas no se migran, ni sus ejemplares: las que detecta el ETL (mismo título, edición e ISBN) y las listadas en `--excluir=<archivo>` (las 12 del CSV entregado, que solo coinciden en 8 con las del ETL). Los ISBN repetidos entre ediciones o colecciones y los títulos con varios ISBN siguen siendo legítimos y se modelan con `titulo_isbn` (2026-11-24) |
| 2026-11-30 | Roles (reemplaza Q12 y la fila de roles del 2026-11-21) | Se agrega `administrador_bibliotecario`, punto medio entre `bibliotecario` y `administrador`: solo él (y el administrador) carga, edita y da de baja títulos y ejemplares y cambia la configuración. El `bibliotecario` solo lee y consulta (la ventanilla, en Q38). El `administrador` conserva todo, más la operación del sistema y las cuentas del personal |
| 2026-11-30 | Carreras nuevas | Las carreras aumentan: la configuración permite dar de alta carreras en el catálogo `carrera` (código, nombre y semestre máximo) sin migraciones; las que cierren se desactivan |
| 2026-11-30 | Nombre oficial | Departamento de Servicios Bibliotecarios, Documentales y Archivo Histórico de Minería. El nombre del sitio no cambia; propuesta: valor inicial del encabezado de informes (`informes.encabezado`) |
| 2026-11-30 | Validaciones del catálogo | Validar los campos al cargar y modificar libros para no repetir los errores del sistema heredado; detalle en `02-catalogo-busqueda.md`, sección 1 |
| 2026-11-30 | Q26. Prefijo `CD` en la clasificación (209 títulos) | Libro con material audiovisual adjunto: categoría Libros y revistas y el título conserva la marca; propuesta: anotarla en la descripción física como material anexo (MARC 300 $e, por verificar). La columna `adicional` sigue abierta (Q39) |
| 2026-11-30 | Q29. Historial de préstamos (338 573 devoluciones, 2003–2025) | Se conserva solo con fines estadísticos: se migra en una fase posterior sin datos personales (sin matrícula ni iniciales del personal) y no aparece en el historial de ningún usuario (RF-41). Por defecto, todos los años |
| 2026-11-30 | Q31. Obtención del ejemplar | Se conserva: catálogo editable `obtencion` y `ejemplar.obtencion` (ya migrado en la fase 1) |
| 2026-11-30 | Q32. Revistas | Se migran revistas (1 020 títulos, 13 953 números) y artículos (110 163) en la fase 2. El UTM de los números sigue abierto (Q40) |
| 2026-11-30 | Q33. Material audiovisual | Se conserva (1 669 CD, VHS y DVD, y el material anexo de los libros): entra al alcance en la fase 2; falta modelarlo |
| 2026-11-30 | Q34. Fecha de corte | El catálogo heredado no recibe libros desde 2026-07-03: `biblioteca_20261119.sql` es el corte y el ETL no se repite; se corre una vez en producción |
| 2026-11-30 | Q35. Bibliotecarios activos | HEVL, RGG, MOJ y SM; crean cuenta nueva. `capturado_por` queda nulo en lo migrado (menos de 100 fichas traen iniciales de captura) |
| 2026-11-30 | Q37. Carreras de las tesis | Maestría y posgrado se separan: las maestrías heredadas (claves 8, 10, 13 y 15) pasan a un valor nuevo del catálogo `carrera`, Maestría, y el doctorado (clave 9) a `POS` Posgrado; las 92 tesis con clave 0 quedan sin carrera (clave 1: Q41). Propuesta: código `MAE` y semestre máximo 4 |
| 2026-11-21 | Roles (reemplazada el 2026-11-30) | `usuario`, `bibliotecario`, `administrador` (administrador de biblioteca y técnico juntos) y `consulta` (Vicerrectoría, solo lectura de informes agregados); `alumno` pasa a `usuario` |
| 2026-11-21 | Tipos de usuario | `alumno`, `trabajador` (antes `docente`) y `publico`; un bibliotecario tiene rol bibliotecario y tipo trabajador |
| 2026-11-21 | Perfil de usuario | Se elimina `perfil_usuario`: sus datos son columnas de `user` (`additionalFields` de Better Auth) para que el registro sea un solo INSERT atómico |
| 2026-11-21 | Registro | La persona elige Alumno, Trabajador o Externo y declara matrícula, carrera y semestre, o número de trabajador; la cuenta sigue como público y lo declarado se guarda en `tipo_solicitado` hasta la validación del bibliotecario (RF-57). La carrera se elige de un catálogo y el semestre máximo depende de la carrera |
| 2026-11-21 | Carreras en el registro | Catálogo editable `carrera` en `catalogo_valor` (se guarda el código); semestre máximo por carrera en el parámetro `registro.semestre_max` (10 por defecto, Posgrado 4) |
| 2026-11-21 | Q25. Validación previa al registro | Mientras no haya padrón, el correo institucional es la única validación previa: alumno `@gs.utm.mx`, trabajador `@gs.utm.mx` o `@mixteco.utm.mx`, externo cualquiera (parámetros `registro.dominios_*`) |
| 2026-11-21 | Q12 (reemplazada el 2026-11-30) | Un solo rol `administrador` |
| 2026-11-20 | Q18. Acceso de emergencia si Google falla | Ya no aplica: el inicio de sesión es propio y no depende de Google |
| 2026-11-19 | Formato de los registros bibliográficos | MARC 21, solo como estructura (Q08) |
| 2026-11-19 | Sistema de clasificación | LCC, asignada a mano |
| 2026-11-19 | Categorías del acervo | Consulta, Tesis, Posgrado, INEGI, Libros y revistas |
| 2026-11-19 | ¿Consulta se presta a domicilio? | No, solo uso en biblioteca |
| 2026-11-19 | Q01. ¿El UTM reemplaza al código de barras? | El UTM es el código de barras que asignan los bibliotecarios. Un solo identificador por ejemplar; formato por definir |
| 2026-11-19 | Q02. ¿Qué se espera al "automatizar" el UTM? | Sugerir el número al cargar un libro, listar los UTM disponibles y reutilizar los libres |
| 2026-11-19 | Q03 y Q04. UTM por ejemplar; volúmenes y copias | Un título tiene un solo número de ficha; cada libro, copia, ejemplar o volumen tiene su propio UTM único |
| 2026-11-19 | Q05. ¿"Es tesis" equivale a la categoría Tesis? | Sí: al marcarla pasa a Tesis; lo mismo con revistas, artículos y las demás categorías |
| 2026-11-19 | Q06. ¿Qué categorías no salen a domicilio y qué pasa con la fotocopia? | Por ahora solo Consulta, pero puede cambiar; Consulta se puede fotocopiar (la fotocopiadora está en la biblioteca). Los bibliotecarios deben poder configurarlo |
| 2026-11-19 | Q07. ¿Se conserva el tipo de material? | "Podría ser": se conserva como dato opcional |
| 2026-11-19 | Q08. MARC 21: ¿importar o exportar? | Solo seguir la estructura; sin importar ni exportar MARC (RF-55 descartado) |
