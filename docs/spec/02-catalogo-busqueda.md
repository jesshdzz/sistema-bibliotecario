# Catálogo, ficha bibliográfica y búsqueda

Fuente: definición de la biblioteca (19-nov-2026). Formato de los registros: MARC 21. El sistema es **propio** (no se adopta Koha, P5). Alcance del material: libros, revistas y artículos (P4), más las categorías Tesis, Posgrado e INEGI (Q05, resuelta).

## 1. Captura de un título nuevo

Dar de alta títulos y ejemplares, eliminar títulos y dar de baja ejemplares lo hace el personal (bibliotecario, administrador bibliotecario y administrador); editarlos es exclusivo del administrador bibliotecario y del administrador (2026-12-14). En la tabla, «Bibliotecario» significa el personal que captura.

El formulario debe contener estos campos. Columnas propuestas; los nombres exactos pueden ajustarse al implementar. La columna MARC es referencia para exportar/importar y se marca **verificado** si la etiqueta se comprobó en la documentación oficial de la Library of Congress, o **por verificar**.

| # | Campo del cliente | Columna propuesta | Quién lo escribe | MARC 21 |
|---|---|---|---|---|
| 1 | Número de ficha | `titulo.numero_ficha` | Sistema, o el bibliotecario elige una libre al crear el título; después no se modifica nunca | 001 número de control (verificado como campo; el uso es propuesta) |
| 2 | Número UTM | `ejemplar.numero_utm` | Bibliotecario; **sí se modifica** | Campo local, sin etiqueta estándar; es el código de barras del ejemplar (Q01) |
| 3 | Autor principal, corporativo o de congreso | `autor_principal` + `tipo_autor` (personal, corporativo, congreso) | Bibliotecario | 100 verificado; 110 y 111 por verificar |
| 4 | Título y mención de responsabilidad | `titulo` + `mencion_responsabilidad` | Bibliotecario | 245 verificado ($a título, $c responsabilidad) |
| 5 | Edición | `edicion` | Bibliotecario | 250 verificado |
| 6 | Editorial | `editorial` | Bibliotecario | 260 $b verificado (264 también existe) |
| 7 | País de publicación | `pais_publicacion` | Bibliotecario (lista, Q11) | 008 por verificar |
| 8 | Idioma | `idioma` | Bibliotecario (lista, Q11) | 008 / 041 por verificar |
| 9 | Fecha de publicación | `fecha_publicacion` (texto: admite "c1991", "s.f.") | Bibliotecario | 260 $c verificado |
| 10 | Pie de imprenta | `pie_imprenta` | Bibliotecario | 260 verificado ($a lugar, $b editorial, $c fecha); ver Q17 |
| 11 | Descripción física (páginas, volumen, dimensiones…) | `descripcion_fisica` (texto) | Bibliotecario | 300 verificado |
| 12 | Colección o serie | `coleccion_serie` | Bibliotecario | 490 / 830 por verificar |
| 13 | "Es tesis" | `es_tesis` (booleano) | **Automático**: verdadero si la categoría es Tesis (2026-12-22; antes era una casilla aparte, Q05) | Se relaciona con 502 |
| 14 | Notas generales | `notas_generales` | Bibliotecario | 500 verificado |
| 15 | Notas de contenido | `notas_contenido` | Bibliotecario | 505 / 520 por verificar |
| 16 | Notas de tesis | `notas_tesis` (visible si la categoría es Tesis) | Bibliotecario | 502 verificado (nota de disertación) |
| 17 | Contenido (índice) | `contenido` (texto largo) | Bibliotecario | 505 por verificar |
| 18 | ISBN | `titulo_isbn` (varios por título, cada uno con nota opcional: tomo, editorial, encuadernación; sin unicidad global porque se repite entre ediciones y colecciones; opcional; avisar si no cumple el dígito verificador) | Bibliotecario o autocompletado | 020 verificado |
| 19 | Encabezamiento de materia, o tema (una sola lista, 2026-12-15) | `titulo_materia` (varios) | Bibliotecario | 650 verificado |
| 20 | Ejemplares (número de libros y/o copias) | filas en `ejemplar` | Bibliotecario (ver sección 3) | Existencias; 852 por verificar |
| 21 | Clasificación | `clasificacion_lcc` | Bibliotecario (hoy consulta tablas LCC a mano) | 050 verificado |
| 22 | Bibliotecario que capturó | `capturado_por` | **Automático** desde la cuenta con sesión | — |
| 23–32 | Datos anexos (2026-12-15): coautor, traductor, editor, compilador, coordinador, asesor, ilustrador, prólogo, prefacio e introducción | `coautor`, `traductor`, `editor`, `compilador`, `coordinador`, `asesor`, `ilustrador`, `prologo`, `prefacio`, `introduccion` (texto) | Bibliotecario; varias personas en el mismo campo, separadas por punto y coma | 700 por verificar |

Además, de forma automática: `creado_en` (fecha de captura) y `actualizado_en`. La fecha de captura se muestra en el alta y en la edición sin poder cambiarla: con hora en los títulos nuevos y solo el día en los migrados, porque el sistema anterior no guardaba la hora (2026-12-15). Y la **categoría** (Consulta, Tesis, Posgrado, INEGI, Libros y revistas), obligatoria, elegida de una lista configurable (Q14: una por título).

La lista del cliente terminaba con un renglón vacío: confirmar si faltaba un campo (Q10). No se sabe qué campos son obligatorios (Q10): hazlo configurable (`formulario.campos_obligatorios`) y por defecto exige solo título, categoría y al menos un ejemplar.

Reglas:
- `numero_ficha`: al crear el título se puede elegir una ficha libre; si se deja vacío, la base de datos asigna la siguiente (columna de identidad) y el aviso de guardado dice cuál fue (2026-12-22). Después ninguna ruta, acción de servidor ni formulario puede modificarlo: lo impide un disparador.
- Validar ISBN-10 e ISBN-13 con su dígito verificador; aceptar títulos sin ISBN (captura manual obligatoria, P28). Algunas editoriales imprimieron mal el ISBN: si el libro lo trae así, se guarda tal cual tras confirmar un aviso, se puede buscar como cualquier otro y la ficha de solo lectura del personal lo marca «impreso así» (2026-12-27).
- Autocompletar por ISBN con Open Library (adaptador propio, caché) solo rellena lo que encuentre; el bibliotecario revisa y completa. Nunca sobrescribas lo que ya capturó. Solo en el alta, y solo después de que el bibliotecario confirma que es el libro (2026-12-23). Se rellenan título, mención de responsabilidad, edición, editorial, lugar, año, descripción física e ISBN; el autor principal, solo si el nombre tiene dos palabras, porque con más no se sabe dónde empieza el apellido. No se rellenan temas (vienen en inglés), clasificación, serie, categoría, tipo, país ni idioma. Si después se busca otro ISBN, sus datos reemplazan los que puso la búsqueda anterior, incluido el ISBN; lo escrito o corregido a mano no se toca.
- Cada cambio de un título o ejemplar queda en la bitácora (quién, cuándo, qué) (RF-06, RF-15).
- Si alguien más guardó el título mientras se editaba, el sistema lo avisa y pide confirmar antes de reemplazar sus cambios (2026-12-16).
- Eliminar un título solo corrige un alta por error y solo sin historial; retirarlo del acervo es **baja** de sus ejemplares, con motivo. El historial incluye los préstamos del sistema anterior (`prestamo_heredado`). Mientras ese historial no esté cargado, ningún título migrado se puede eliminar, porque no se puede comprobar si tuvo préstamos (decisiones del 2026-12-02 y del 2026-12-23).

### Validaciones de captura y edición

Pedidas por los bibliotecarios (2026-11-30) para no repetir los errores del sistema heredado. Aplican al alta, a la edición y a la importación por CSV (RF-12). Se validan en el servidor, dentro de la transacción; el formulario las repite para avisar antes de enviar. Un **bloqueo** impide guardar; un **aviso** pide confirmación explícita, y esta vale solo para los avisos que se mostraron: si al confirmar aparece otro, se vuelve a preguntar. Qué bloquea y qué avisa es propuesta.

| Campo | Validación | Tipo | Error heredado que evita |
|---|---|---|---|
| Obligatorios (`formulario.campos_obligatorios`) | Título, categoría y al menos un ejemplar (Q10) | Bloqueo | Fichas sin título; 64 títulos sin ejemplares (Q28) |
| ISBN | 10 dígitos (el último puede ser X), o 13 que empiezan con 978 o 979; se guarda sin guiones. Uno ilegible o incompleto va a notas generales | Bloqueo | 525 fichas con ISBN inválido o ilegible (Q36) |
| ISBN | No cumple el dígito verificador | Aviso (hay libros con el ISBN mal impreso, 2026-12-27) | 525 fichas con ISBN inválido o ilegible (Q36) |
| ISBN | Ya existe en otro título | Aviso (se repite legítimamente entre ediciones y colecciones) | — |
| Título | Otro título con el mismo título, edición e ISBN | Aviso, con enlace al existente | 5 grupos de fichas duplicadas (Q36) |
| Ficha | Al crear: libre y no mayor que la siguiente | Bloqueo | — |
| Ficha | Está en conflicto (`numero_apartado`) o fue de un título eliminado | Aviso | 29 fichas que no se migraron (Q36) |
| UTM | Único entre ejemplares vigentes (índice parcial) | Bloqueo | 73 UTM repetidos en 146 ejemplares (Q27) |
| UTM | Está en conflicto (`numero_apartado`) | Aviso | 107 UTM que no se migraron (Q27, Q36) |
| UTM | Se salta la numeración: es mayor que el siguiente | Aviso | — |
| UTM | Perteneció a un ejemplar dado de baja | Aviso (sección 3) | — |
| UTM | Fue de un título eliminado: el libro puede seguir en el estante con esa etiqueta | Aviso | — |
| Ficha, UTM, tomo y copia | Solo dígitos: 9 como máximo en ficha y UTM, 4 en tomo y copia | Bloqueo | 3 ejemplares con «COM» o «DON» en la copia: era la forma de obtención, y así se migran |
| Lugar de publicación | Sin números; los migrados que ya los traían se conservan mientras no se cambien | Bloqueo | 6 lugares como `mexic0` o `224 P.` |
| Categoría, obtención, idioma, país, carrera | Solo valores activos de su catálogo, nunca texto libre | Bloqueo | Variantes con errores como `COMRA`, `DOMACION` o `NONADO` |
| Clasificación LCC | Validación laxa: letras de clase y número (Q09); la categoría va en su propio campo, nunca como prefijo | Aviso si no parsea | Prefijos de categoría (`T`, `I`, `C`, `P`, `CD`) mezclados en la clasificación |
| Fecha de publicación | Un año de 4 dígitos no posterior al siguiente (admite «c1991») o «s.f.» | Bloqueo | — |
| Tema | Repetido en el mismo título, aunque cambien las mayúsculas («Redes» y «redes») | Se guarda una sola vez, como se escribió primero | — |
| Textos | Se recortan espacios; vacío se guarda como nulo; se rechazan rellenos (`0`, `.`, `NINGUNO`); no se fuerzan mayúsculas | Bloqueo | Rellenos en `volumen`, `copia` y `adicional`; texto todo en mayúsculas |
| Baja de ejemplar | Motivo obligatorio; el ejemplar no se borra | Bloqueo | Bajas sin registrar: 671 préstamos apuntan a UTM que ya no existen (Q28) |

La ficha y el UTM se revisan además al dejar de teclear (2026-12-23): bajo el campo se lee si el número está libre, ocupado o pide confirmar algo, con las mismas reglas y textos del guardado (`revisarFicha` y `revisarUtms` en `src/lib/catalogo.ts`). Es solo una ayuda: el guardado lo vuelve a comprobar, y si no hay conexión no se muestra nada.

Los campos descartan al escribir o pegar lo que no admiten (2026-12-22, `src/lib/formatos.ts`), y el servidor lo vuelve a comprobar. Los nombres de países, idiomas, carreras y formas de obtención llevan solo letras y signos de nombre; las categorías sí admiten números. Autor, datos anexos, editorial, edición, tema y LCC no se restringen: 174 autores migrados llevan números legítimos («Congreso… (6a. : 2007)»).

## 2. Clasificación LCC

La biblioteca usa Library of Congress Classification, asignada a mano con las tablas de clasificación. Ejemplos del cliente: `PQ2226`, `C65`, `D8` (clase y cutters; probablemente se lee `PQ2226 .C65 D8`, ver Q09).

- Guarda el texto tal como lo escribe el bibliotecario, con validación laxa (letras de clase al inicio, número, cutters opcionales). No inventes que el formato sea único.
- Guarda también una clave de orden calculada (`clasificacion_lcc_orden`): las letras en mayúscula y el número de clase con relleno, para que `PQ999` ordene antes de `PQ2226`. Ordenar el texto crudo es incorrecto.
- Para buscar por prefijo (por ejemplo todo `PQ`), usa la clave de orden o un índice sobre el texto normalizado.
- Automatizar la asignación de LCC **no** se pidió. No la construyas.

## 3. Ejemplares y número UTM

- Un título tiene un solo número de ficha y uno o más ejemplares. Cada libro, copia, ejemplar o volumen tiene su propio UTM. Al dar de alta un título, el bibliotecario indica el número de libros (tomos) y las copias de cada uno; el formulario genera una fila por ejemplar (`volumen`, que en pantalla es «Tomo o volumen», y `copia`, opcionales) y pide su UTM (Q03 y Q04, resueltas). Esos dos números no se guardan: los totales se cuentan de los ejemplares.
- El **UTM es el código de barras** que asignan los bibliotecarios (Q01, resuelta): obligatorio, único entre ejemplares vigentes y editable. Los migrados son números sin prefijo ni ceros a la izquierda; solo se aceptan dígitos, 9 como máximo, y los ceros a la izquierda se quitan: `0084` y `84` son el mismo (2026-12-22).
- Automatización (Q02, resuelta): al cargar un libro el sistema **lista los UTM disponibles**, primero el siguiente y luego los libres, para que el bibliotecario elija o escriba el de la etiqueta (2026-12-22). El campo empieza vacío. Se muestran como una plancha de etiquetas bajo los ejemplares, con los números seguidos unidos en tiras (sirven para los tomos de una obra) y la opción de poner los siguientes en todos los ejemplares de una vez; las fichas vacías, como tarjetas junto al campo.
  1. **Libre** = número que ningún ejemplar vigente (estado distinto de `baja`) tiene: huecos de la numeración y números de ejemplares dados de baja, que se marcan en la lista. No son libres los que están en `numero_apartado`.
  2. Unicidad con índice único **parcial** sobre `ejemplar(numero_utm) WHERE estado <> 'baja'`. Los ejemplares dados de baja se conservan con su número como historial, y el historial de préstamos referencia `ejemplar.id`, nunca el número.
  3. **Siguiente** = el mayor número vigente o en conflicto, más uno, saltando los de bajas. Una baja muy por encima no cuenta, para poder deshacer un número mal tecleado. La lista muestra hasta 500 libres, de menor a mayor. Un número en conflicto o que se salta la numeración se puede usar después de confirmar un aviso.
  4. Si el UTM elegido perteneció a un ejemplar dado de baja, avisar al bibliotecario (la etiqueta del libro retirado debió quitarse).
  5. Informe de huecos y retirados.
  La lista debe tolerar concurrencia (dos bibliotecarios capturando a la vez): la unicidad la garantiza la base de datos, no la lista. La ficha funciona igual (`src/lib/numeracion.ts`).
- Consulta no sale a domicilio (`categoria.permite_domicilio = false`), pero el ejemplar existe, tiene UTM, se presta en sala y se puede fotocopiar porque la fotocopiadora está dentro de la biblioteca (`categoria.permite_fotocopia = true`; Q06, resuelta).

### Categoría, tipo de material y tesis

- Una tesis se captura eligiendo la categoría Tesis; no hay una casilla aparte (2026-12-22). Al elegirla, el formulario pide la carrera y las notas de tesis; si después se cambia la categoría, avisa que esos dos datos se borran al guardar. Revistas, artículos y las demás categorías: el tipo de material (`titulo.tipo`, opcional; Q07) asigna la categoría por defecto (Q05, resuelta). Propuesta: el bibliotecario puede corregirla.
- Las tesis llevan la carrera, elegida del catálogo `carrera` (Q37).
- Las categorías son configurables y cada una tiene `permite_domicilio` y `permite_fotocopia`. Por ahora solo Consulta no sale a domicilio; Tesis, Posgrado e INEGI arrancan como prestables, por confirmar.

## 4. Búsqueda

Criterios (cualquiera, por separado o combinados):

| Criterio | Quién | Notas |
|---|---|---|
| Título | Todos | Coincidencia por palabras |
| Autor | Todos | Incluye autor corporativo y de congreso, la mención de responsabilidad y los coautores |
| Coautor, traductor, editor, coordinador | Todos | Cada uno en su campo (2026-12-15) |
| Colaboradores | Todos | Compilador, asesor, ilustrador, prólogo, prefacio e introducción (2026-12-15) |
| Materia | Todos | Todas las palabras en un mismo encabezamiento (2026-12-15) |
| Editorial o pie de imprenta | Todos | Editorial, lugar y pie de imprenta (2026-12-15) |
| Clasificación (LCC) | Todos | Por prefijo y exacta |
| Categoría | Todos | Lista de categorías activas |
| ISBN | Todos | Completo o solo una parte, con o sin guiones; en la caja general, desde 4 cifras (2026-12-22) |
| Número UTM | Todos (por confirmar, Q16) | Exacto. Devuelve el título al que pertenece el ejemplar vigente |
| Número de ficha | **Solo bibliotecarios** | Exacto |
| Fecha de captura | **Solo bibliotecarios** | Rango de fechas |

Filtros y ordenamientos (aplican sobre cualquier resultado):
- Filtros: categoría, disponibles, idioma, país, rango de fecha de publicación, prefijo LCC; solo bibliotecarios: capturado por, rango de fecha de captura. Las tesis se filtran con la categoría Tesis: no hay un filtro aparte (2026-12-22, Q05).
- Orden: relevancia, título, autor, fecha de publicación, clasificación LCC (con la clave de orden), disponibilidad; solo bibliotecarios: fecha de captura, número de ficha. Todos, salvo la relevancia, en sentido ascendente y descendente (2026-12-15). Sin texto de búsqueda no hay relevancia: se ordena por título, o por número de ficha en el panel, y el selector lo dice.
- Paginación en el servidor; filtros y orden en la URL para poder compartir la búsqueda.
- Pantalla (2026-12-22), igual en `/catalogo` y `/admin/catalogo`: la caja de búsqueda va arriba, siempre visible también en el celular, con la búsqueda avanzada debajo, agrupada en obra, códigos, personas, publicación y, para el personal, captura. Categoría, «solo disponibles» y orden se aplican con un clic. Los filtros activos se muestran sobre los resultados y cada uno se quita por separado.

Calidad de búsqueda (RF-07, meta: menos de 1 s en el percentil 95): insensible a acentos y mayúsculas, tolerante a errores de escritura, texto completo en español. Con PostgreSQL esto apunta a las extensiones `unaccent` y `pg_trgm` y a `to_tsvector('spanish', …)`; **verifica su disponibilidad y sintaxis en la documentación de PostgreSQL 17** y crea la migración con SQL personalizado (comprueba cómo lo soporta la versión instalada de drizzle-kit). Mide con datos de prueba realistas (hasta 5 copias por título).

Implementación (2026-12-15, `src/lib/busqueda.ts`): todas las palabras deben aparecer en el título, el autor, la mención de responsabilidad, los datos anexos, las materias o el contenido, al inicio de una palabra o con la misma raíz en español. Ese texto vive en `titulo_busqueda`, que mantienen disparadores de la base; la descripción física y las notas no entran. La relevancia se calcula solo con título, autor y mención, para que esas coincidencias salgan primero. Solo si no hay ninguna coincidencia se repite la búsqueda con palabras parecidas (`pg_trgm`, umbral 0.4) y la pantalla lo avisa; con el umbral en 0.5 se perdían casos como «garsia marques», y mezclar ambas búsquedas llenaba de ruido las bien escritas. Con el acervo real (14 763 títulos) las búsquedas normales tardan menos de 0.1 s y el peor caso medido 0.35 s («1» en el panel; «a» y «de la», menos de 0.2 s). Los filtros de idioma y país solo ofrecen valores que tiene algún título: lo migrado no trae ninguno de los dos, ni tipo de material.

Resaltado (2026-12-22, `src/lib/resaltado.ts`): los resultados marcan lo que coincide con la búsqueda, como Ctrl+F, también las palabras con la misma raíz y las parecidas. Si la coincidencia está en un dato que el resultado no muestra (ISBN, tema, coautor, contenido…), se agrega un renglón con ese dato. Al ordenar por relevancia, el UTM o la ficha exactos salen antes que los ISBN que solo contienen ese número.

La autorización del criterio "solo bibliotecarios" se valida en el servidor; ocultar el campo en la interfaz no basta.

## 5. Ficha bibliográfica (vista de un libro)

Mostrar, en este orden:

1. Número de ficha
2. Clasificación LCC
3. Autor principal
4. Título y mención de responsabilidad, y después los datos anexos que tengan valor (2026-12-15)
5. Edición
6. Lugar, editorial y año
7. Descripción física
8. Colección o serie
9. Notas generales y de contenido
10. ISBN
11. Tema o materia (los encabezamientos)
12. Ejemplares disponibles (disponibles de total; para bibliotecarios, cada ejemplar con su UTM y estado)
13. Tabla de contenido

Mostrar solo los renglones con dato. "Lugar, editorial y año" se compone de los campos de publicación (Q17). Si es tesis, mostrar además las notas de tesis. La categoría y, si es Consulta, el aviso de "solo uso en biblioteca" deben ser visibles. Portada y ubicación física (RF-08 original) quedan fuera hasta nueva orden (P29: la ubicación se desconoce).

En las pantallas del personal (listado, edición, ejemplar y confirmación de borrado) el número de ficha y los UTM de los ejemplares vigentes están siempre a la vista, para validar el libro sin buscarlos (2026-12-15).

El formulario de captura y edición se divide en pestañas: Ficha, Publicación, ISBN y temas, Datos anexos, Notas y, en el alta, Ejemplares. Cada pestaña indica si le falta un campo obligatorio o tiene un error, y arriba se ve siempre un resumen del título con su clasificación, como saldrá en el catálogo (2026-12-22).

Si se sale de la captura o edición de un título, o de la edición de un ejemplar, con cambios sin guardar, el sistema avisa que se perderán y pide confirmar en un cuadro de diálogo del sitio; al cerrar o recargar la pestaña solo es posible el aviso del navegador (2026-12-15). En todos los formularios que guardan, el botón está deshabilitado mientras falte un campo obligatorio, y entonces un texto lo explica, o no haya cambios respecto a lo guardado; al pasar el cursor, enfocarlo o tocarlo, el botón dice cuál de las dos razones es (2026-12-22). Lo mismo hacen «Eliminar título» en los títulos que no se pueden eliminar y «Dar de baja» en los ejemplares apartados, prestados o en sala (2026-12-22).

## 6. MARC 21

El formato de los registros es MARC 21 y la respuesta del cliente fue **solo seguir su estructura** (Q08, resuelta): los campos se modelan como arriba y la etiqueta MARC de referencia se guarda en la documentación. **No** se construye importación ni exportación MARC; solo CSV (RF-12, RF-43). Referencia oficial: https://www.loc.gov/marc/bibliographic/. Las etiquetas "por verificar" deben comprobarse ahí antes de tomarlas como referencia definitiva.
