# Datos anexos en la captura y en la búsqueda

Fecha: 2026-12-15. Rama: `configuracion-y-catalogo`. Tamaño: cambio mediano, una sola entrega.

## Intención y por qué

Los bibliotecarios buscan por coautor, traductor, editor, tema, etc. y los títulos no aparecen. La caja general solo mira título, autor principal y mención de responsabilidad. Medido en la base local (14 763 títulos):

- 24 967 de las 28 284 materias no se encuentran desde la caja general («redes de computadoras»: 12 títulos hoy; 96 tienen esa materia).
- Unos 540 coautores, traductores, editores, etc. tampoco (aproximado, por el primer apellido).

Éxito: lo que se captura en esos campos se encuentra al buscar, también en el acervo ya migrado.

## Objetivos

- Capturar, editar y mostrar los 10 datos anexos: coautor, traductor, editor, compilador, coordinador, asesor, ilustrador, prólogo, prefacio e introducción.
- Que la caja general encuentre por datos anexos, materias y contenido (índice).
- Filtros por coautor, colaboradores, traductor, editor, coordinador, materia y editorial o pie de imprenta. El de autor ya existe.
- Generar las filas de ejemplares a partir del número de libros (tomos) y de copias.
- Recuperar los datos anexos del sistema anterior.

## No objetivos

- Listados o páginas por persona.
- Buscar por descripción física ni por notas: meten ruido y no se pidió.
- Generar varios ejemplares a la vez en un título que ya existe (se agregan de uno en uno, como hoy).
- Sugerir números UTM (RF-46, aparte).

## Anti-objetivos

- Que los filtros salgan vacíos porque el acervo migrado no tiene los datos.
- Que las coincidencias del índice de un libro desplacen a los títulos que sí se llaman así.
- Perder UTM ya escritos al cambiar el número de copias.

## Enfoques

| Enfoque | Decisión |
|---|---|
| A. Un campo de texto por función en `titulo` | **Elegido por el usuario.** Es la lista tal como la pidieron y como la tenía el sistema anterior. Varias personas van en el mismo campo, separadas por punto y coma |
| B. Una fila por persona con su función | Descartado: permite listados por persona, pero la captura es más lenta y obliga a separar unos 2 200 valores heredados con varios nombres. Para buscar encuentra prácticamente lo mismo |

## Diseño

**Lo que ya existe y no se duplica:** pie de imprenta, descripción física, contenido (índice), materias, `ejemplar.volumen` y `ejemplar.copia`. Solo cambian etiquetas: «Materia» pasa a «Encabezamiento de materia (tema)» y «Volumen» a «Tomo o volumen».

**Datos:** 10 columnas de texto opcionales en `titulo` (`coautor`, `traductor`, `editor`, `compilador`, `coordinador`, `asesor`, `ilustrador`, `prologo`, `prefacio`, `introduccion`). Una sola constante con sus etiquetas alimenta el formulario, la validación, las fichas y la lista de campos que se pueden hacer obligatorios.

**Formulario:**

```
Datos anexos            Varias personas: sepáralas con punto y coma
Coautor    [Finkel, Leroy; Brown, Jerry]   Traductor [Parra Arias, Evelio]
…
Ejemplares (solo al dar de alta)
Número de libros (tomos) [2]   Copias de cada uno [2]
UTM [      ]  Tomo [1]  Copia [1]  Obtención [▾]
UTM [      ]  Tomo [1]  Copia [2]  Obtención [▾]
UTM [      ]  Tomo [2]  Copia [1]  Obtención [▾]
UTM [      ]  Tomo [2]  Copia [2]  Obtención [▾]
```

Los dos números no se guardan: los totales se cuentan de los ejemplares. Con un solo tomo o una sola copia, ese dato queda vacío en la fila. Subir un número agrega filas sin tocar lo escrito; bajarlo quita las últimas.

**Fichas:** la pública y la de solo lectura del personal muestran los datos anexos que tengan valor. En la pública van después de «Título y mención de responsabilidad».

**Búsqueda general:** un texto por título, sin acentos ni mayúsculas, con título, autor, mención, datos anexos, materias y contenido. Vive en una tabla propia (`titulo_busqueda`) que mantienen disparadores de la base, para que valga igual en la captura, la edición y la migración. Así se combinan palabras de campos distintos («redes tanenbaum»). La relevancia se sigue calculando con título, autor y mención: esas coincidencias salen primero.

**Filtros:** en «Búsqueda avanzada», en el catálogo público y en el del personal.

| Filtro | Busca en |
|---|---|
| Autor | autor principal, mención y ahora también coautor |
| Coautor, traductor, editor, coordinador | su campo |
| Colaboradores | compilador, asesor, ilustrador, prólogo, prefacio e introducción |
| Materia | todas las palabras dentro de un mismo encabezamiento |
| Editorial o pie de imprenta | editorial, lugar y pie de imprenta |

**Recuperación del acervo:** la migración de libros llena las columnas nuevas y quita la numeración heredada («II. SANCHEZ-CORDERO, VICTOR. III. …» pasa a «Sanchez-Cordero, Victor; …»). Se aplica volviendo a correr `pnpm migracion:libros <dump> --reemplazar --excluir=<archivo>`, que **borra y vuelve a crear todos los títulos y ejemplares**. En la base local no se pierde nada: no hay préstamos ni cambios a mano desde la migración del 2026-12-15. En otra base hay que comprobarlo antes.

## Decisiones mías (corregibles)

- Temas y encabezamientos de materia son una sola lista: el sistema anterior guardaba los encabezamientos en la columna `temas`.
- El «compositor» heredado (121 títulos) pasa a compilador: los datos dicen «COMP.».
- El asesor heredado pasa a su campo y deja de repetirse en las notas de tesis. En 16 tesis venía escrito en el campo de coautor («GUZMAN RAMIREZ, ENRIQUE, ASESOR»): también pasa a asesor.
- Los nombres heredados separados solo por comas se quedan como están: no hay forma segura de saber dónde termina cada uno. Se encuentran igual.

## Rendimiento

Medido al terminar, con la página completa de resultados y el acervo real: casi todas las búsquedas tardan menos de 100 ms y el peor caso («de la»), unos 0.65 s. Meta: menos de 1 s (RF-07).

## Pruebas esperadas

- Unitarias: validación de los datos anexos, criterios nuevos en la URL, limpieza de nombres heredados y generación de filas de ejemplares.
- Contra una base temporal: los disparadores al crear, editar y eliminar un título y sus materias, y la migración completa.
- En el navegador: alta con varios tomos y copias, edición y búsqueda por cada filtro.

## Documentación (primero la spec)

`01-dominio.md`, `02-catalogo-busqueda.md` (campos, ejemplares, criterios y ficha), `05-requerimientos.md` (RF-44, RF-49 a RF-51), `06-preguntas-abiertas.md` (la decisión del 2026-12-15) y `CLAUDE.md`.

## Lo que queda al implementador

Nombres internos, orden de los filtros en pantalla y mensajes de error, dentro de los patrones existentes.
