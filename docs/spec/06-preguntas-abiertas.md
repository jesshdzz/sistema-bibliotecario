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

## Migración del sistema heredado (para la próxima visita)

Base entregada: `biblioteca_20261119.sql` (PostgreSQL 8.2, sin claves ni restricciones, texto Latin-1 en mayúsculas, sin tabla de usuarios). Decisiones del equipo (2026-11-24): la primera fase migra solo libros (títulos, ejemplares, materias, notas, tesis) con un ETL en el repositorio que pasa por un esquema `legacy`; se conserva el folio como `numero_ficha`; el texto se convierte de mayúsculas; `tipo_autor` queda nulo; no se migran credenciales (el personal crea cuenta nueva). Respuestas del cliente (2026-11-30): este dump es el corte (Q34) y una fase posterior migra revistas, artículos, material audiovisual e historial de préstamos (Q29, Q32, Q33). El dump trae datos personales y contraseñas del personal y de usuarios externos: se resguarda fuera del repositorio.

**Q27. UTM repetidos: 73 números en 146 ejemplares.** Por defecto: esos ejemplares quedan fuera de la migración y se entrega un CSV de conflictos para que la biblioteca asigne el UTM correcto.

**Q28. Estado real de los ejemplares.** El sistema heredado no registra bajas; 671 préstamos apuntan a UTM que ya no existen y 64 títulos no tienen ejemplares. ¿Hay inventario reciente? Por defecto: todos entran como `disponible`.

**Q30. Significado de los códigos heredados.** `tipo_usu` 1–4, `tipo_prest` 0–2, `prestamos.status` 3 y la tabla `cargos`. Por defecto (deducido de los datos, sin confirmar): `tipo_usu` 1 alumno, 2 profesor, 3 externo; `tipo_prest` 1 sala, 2 domicilio; `status` 3 apartado sin recoger.

**Q36. ISBN inválidos y fichas duplicadas.** 525 fichas tienen un ISBN que falla el dígito verificador o no se puede leer; 5 grupos (12 fichas) tienen mismo título, edición e ISBN. Por defecto: se migran tal cual y se entrega un CSV para revisión (sin consultar servicios externos). Los ISBN repetidos entre ediciones o colecciones y los títulos con varios ISBN son legítimos y se modelan con `titulo_isbn` (decisión del equipo, 2026-11-24).

**Q39. Columna `adicional` (`C`, `V`, `S`, `CD`, `NINGUNO`).** Queda abierta de Q26. ¿Qué significan `C`, `V` y `S`? ¿`CD` equivale al prefijo `CD` (material audiovisual adjunto)? Por defecto: pasa a notas generales.

**Q40. ¿Con qué UTM se prestan los números de revista y el material audiovisual?** Queda abierta de Q32. El número de edición de las revistas choca con 13 783 UTM de libros, y el material audiovisual se presta por tipo y número (`madicional`). Por defecto: no se usan como UTM; se decide antes de la fase 2.

**Q41. Clave de carrera `1` en tesis.** 13 tesis usan la clave 1, que no existe en la tabla `carreras` heredada. Por defecto: sin carrera.

## Resueltas

| Fecha | Pregunta | Respuesta |
|---|---|---|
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
