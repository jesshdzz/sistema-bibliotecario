// Fase 1 de la migración del sistema heredado: solo libros.
// Uso: pnpm migracion:libros <ruta-del-dump> [--reemplazar] [--excluir=<archivo>]
// --excluir: archivo con un número de ficha por línea que no se migra (Q36)
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import pg from "pg";
import { fechaPublicacionValida } from "../../src/lib/fecha-publicacion.ts";
import { isbnValido } from "../../src/lib/isbn.ts";
import { ordenLcc } from "../../src/lib/lcc.ts";
import { leerFila, type Valor } from "./dump.ts";
import {
  aNombre,
  aOracion,
  apartadosDe,
  carreraDe,
  categoriaDe,
  fichasDe,
  materialAudiovisual,
  obtencionDe,
  quitarPrefijo,
  separarAnPub,
  separarIsbn,
  separarMaterias,
  separarPersonas,
} from "./texto.ts";

const TABLAS = [
  "libros",
  "autores",
  "autores_anexos",
  "datos_anexos",
  "contenido",
  "tesis",
  "ejemplares",
];

type Columna = string | [nombre: string, plantilla: string];

// ---------- Carga del dump a `legacy` ----------

async function insertar(
  db: pg.Client,
  tabla: string,
  columnas: Columna[],
  filas: unknown[][],
  sistema = false,
) {
  const nombres = columnas.map((c) => (typeof c === "string" ? c : c[0]));
  const plantillas = columnas.map((c) => (typeof c === "string" ? "$" : c[1]));
  const porLote = Math.floor(60000 / plantillas.length); // límite de 65 535 parámetros
  for (let i = 0; i < filas.length; i += porLote) {
    const lote = filas.slice(i, i + porLote);
    let n = 0;
    const valores = lote.map(
      () =>
        `(${plantillas.map((p) => p.replace("$", () => `$${++n}`)).join(", ")})`,
    );
    await db.query(
      `INSERT INTO ${tabla} (${nombres.join(", ")})${sistema ? " OVERRIDING SYSTEM VALUE" : ""} VALUES ${valores.join(", ")}`,
      lote.flat(),
    );
  }
}

async function cargarLegacy(db: pg.Client, ruta: string) {
  const dump = readFileSync(ruta, "latin1");
  await db.query("DROP SCHEMA IF EXISTS legacy CASCADE; CREATE SCHEMA legacy;");

  const columnas: Record<string, string[]> = {};
  for (const tabla of TABLAS) {
    const m = dump.match(
      new RegExp(`^CREATE TABLE ${tabla} \\(\\n([\\s\\S]*?)\\n\\);`, "m"),
    );
    if (!m) throw new Error(`No se encontró CREATE TABLE ${tabla} en el dump`);
    columnas[tabla] = m[1].split("\n").map((l) => l.trim().split(/\s+/)[0]);
    const defs = columnas[tabla].map((c) => `"${c}" text`).join(", ");
    await db.query(`CREATE TABLE legacy.${tabla} (${defs})`);
  }

  const filas: Record<string, Valor[][]> = Object.fromEntries(
    TABLAS.map((t) => [t, []]),
  );
  const re = new RegExp(`^INSERT INTO (${TABLAS.join("|")}) VALUES \\(`, "gm");
  for (let m = re.exec(dump); m; m = re.exec(dump)) {
    const [valores, fin] = leerFila(dump, re.lastIndex);
    filas[m[1]].push(valores);
    re.lastIndex = fin;
  }
  for (const tabla of TABLAS) {
    await insertar(
      db,
      `legacy.${tabla}`,
      columnas[tabla].map((c) => `"${c}"`),
      filas[tabla],
    );
    console.log(`legacy.${tabla}: ${filas[tabla].length} filas`);
  }
}

// ---------- Transformación ----------

interface Ficha {
  folio: number;
  clasificacion: Valor;
  titulo: Valor;
  pais: Valor;
  editorial: Valor;
  isbn: Valor;
  adicional: Valor;
  autor: Valor;
  coautor: Valor;
  traductor: Valor;
  coordinador: Valor;
  compositor: Valor;
  editor: Valor;
  asesor: Valor;
  revisor: Valor;
  introduccion: Valor;
  ilustrador: Valor;
  prologo: Valor;
  prefacio: Valor;
  compilador: Valor;
  an_pub: Valor;
  paginas: Valor;
  volumen: Valor;
  obtencion: Valor;
  fecha: Valor;
  serie_coleccion: Valor;
  edicion: Valor;
  temas: Valor;
  contenido: Valor;
  notas: Valor;
  contenido_indice: Valor;
  notas_contenido: Valor;
  notas_tesis: Valor;
  es_tesis: boolean;
  cve_car: Valor;
}

const unir = (partes: Valor[], sep: string) =>
  partes.filter(Boolean).join(sep) || null;
const con = (v: Valor, fn: (s: string) => string) => (v ? fn(v) : null);
const personas = (v: Valor) => con(v && separarPersonas(v), aNombre);

// Desempate: `ctid` = la primera fila cargada del dump; las repetidas van al CSV de conflictos.
const SELECT_FICHAS = `
SELECT l.folio::int AS folio, l.clasificacion, l.titulo, l.pais, l.editorial, l.isbn, l.adicional,
  a.autor, a.coautor, a.traductor,
  x.coordinador, x.compositor, x.editor, x.asesor, x.revisor, x.introduccion, x.ilustrador,
  x.prologo, x.prefacio, x.compilador,
  d.an_pub, d.paginas, d.volumen, d.obtencion, d.fecha, d.serie_coleccion, d.edicion,
  c.temas, c.contenido, c.notas, c.contenido_indice, c.notas_contenido, c.notas_tesis,
  te.folio IS NOT NULL AS es_tesis, te.cve_car
FROM (SELECT DISTINCT ON (folio) * FROM legacy.libros WHERE folio IS NOT NULL ORDER BY folio, ctid) l
LEFT JOIN (SELECT DISTINCT ON (folio) * FROM legacy.autores ORDER BY folio, ctid) a ON a.folio = l.folio
LEFT JOIN (SELECT DISTINCT ON (folio) * FROM legacy.autores_anexos ORDER BY folio, ctid) x ON x.folio = l.folio
LEFT JOIN (SELECT DISTINCT ON (folio) * FROM legacy.datos_anexos ORDER BY folio, ctid) d ON d.folio = l.folio
LEFT JOIN (SELECT DISTINCT ON (folio) * FROM legacy.contenido ORDER BY folio, ctid) c ON c.folio = l.folio
LEFT JOIN (SELECT DISTINCT ON (folio) folio, cve_car FROM legacy.tesis ORDER BY folio, ctid) te ON te.folio = l.folio
ORDER BY l.folio`;

function mapear(f: Ficha) {
  const [parteTitulo, ...resto] = (f.titulo ?? "").split(" / ");
  const titulo = aOracion(parteTitulo.trim());
  const mencionHeredada = resto.join(" / ").trim();
  const mencion = mencionHeredada
    ? aOracion(mencionHeredada)
    : unir(
        [
          con(f.coautor, aNombre),
          con(f.traductor, (s) => `tr. ${aNombre(s)}`),
          con(f.coordinador, (s) => `coord. ${aNombre(s)}`),
          con(f.compositor, (s) => `comp. ${aNombre(s)}`),
          con(f.editor, (s) => `ed. ${aNombre(s)}`),
          con(f.revisor, (s) => `rev. ${aNombre(s)}`),
          con(f.introduccion, (s) => `introd. ${aNombre(s)}`),
          con(f.ilustrador, (s) => `il. ${aNombre(s)}`),
          con(f.prologo, (s) => `pról. ${aNombre(s)}`),
          con(f.prefacio, (s) => `pref. ${aNombre(s)}`),
          con(f.compilador, (s) => `comp. ${aNombre(s)}`),
        ],
        " ; ",
      );

  const adicional =
    f.adicional && !["NINGUNO", "."].includes(f.adicional)
      ? `Adicional (sistema anterior): ${f.adicional}`
      : null;
  const volumen =
    f.volumen && f.volumen !== "0" ? `Volumen: ${aOracion(f.volumen)}` : null;
  const categoria = categoriaDe(f.clasificacion, f.es_tesis);
  const lcc = quitarPrefijo(f.clasificacion);
  const carrera = categoria === "Tesis" ? carreraDe(f.cve_car) : null;
  const anPub = f.an_pub ? separarAnPub(f.an_pub) : null;
  // 16 tesis traen a sus asesores en el campo de coautor («GUZMAN RAMIREZ, ENRIQUE, ASESOR»).
  const coautorEsAsesor = /\bASESOR\b/i.test(f.coautor ?? "");

  return {
    categoria,
    carrera,
    editorialDeAnPub: !f.editorial && !!anPub?.institucion,
    materias: f.temas ? separarMaterias(f.temas) : [],
    isbns: f.isbn ? separarIsbn(f.isbn) : [],
    fila: [
      randomUUID(),
      f.folio,
      titulo,
      mencion,
      con(f.autor, aNombre),
      unir(
        [con(f.editorial, aNombre), con(anPub?.institucion ?? null, aNombre)],
        ", ",
      ),
      con(f.pais, aNombre),
      anPub?.fecha ?? null,
      con(f.edicion, aOracion),
      con(f.serie_coleccion, aOracion),
      // `ilustraciones` trae códigos (A, X, AL…), no texto; `paginas` ya incluye «il.».
      // MARC 300 $e: material adjunto
      unir(
        [
          con(f.paginas, (s) => s.toLowerCase()),
          materialAudiovisual(f.clasificacion)
            ? "+ material audiovisual"
            : null,
        ],
        " ",
      ),
      unir([con(f.notas, aOracion), adicional, volumen], "\n"),
      unir(
        [con(f.contenido, aOracion), con(f.contenido_indice, aOracion)],
        "\n",
      ),
      con(f.notas_contenido, aOracion),
      con(f.notas_tesis, aOracion),
      categoria === "Tesis",
      carrera,
      lcc,
      lcc ? ordenLcc(lcc) : null,
      f.fecha,
      f.fecha,
      true,
      coautorEsAsesor ? null : personas(f.coautor),
      personas(f.traductor),
      personas(f.editor),
      // El «compositor» heredado es compilador: sus datos dicen «COMP.».
      unir(
        [...new Set([personas(f.compilador), personas(f.compositor)])],
        "; ",
      ),
      personas(f.coordinador),
      unir(
        [personas(f.asesor), coautorEsAsesor ? personas(f.coautor) : null],
        "; ",
      ),
      personas(f.ilustrador),
      personas(f.prologo),
      personas(f.prefacio),
      personas(f.introduccion),
    ],
  };
}

const FECHA =
  "COALESCE($::date::timestamp AT TIME ZONE 'America/Mexico_City', now())";
const COLUMNAS_TITULO: Columna[] = [
  "id",
  "numero_ficha",
  "titulo",
  "mencion_responsabilidad",
  "autor_principal",
  "editorial",
  "lugar_publicacion",
  "fecha_publicacion",
  "edicion",
  "coleccion_serie",
  "descripcion_fisica",
  "notas_generales",
  "contenido",
  "notas_contenido",
  "notas_tesis",
  "es_tesis",
  "carrera",
  "clasificacion_lcc",
  "clasificacion_lcc_orden",
  ["creado_en", FECHA],
  ["actualizado_en", FECHA],
  "migrado",
  "coautor",
  "traductor",
  "editor",
  "compilador",
  "coordinador",
  "asesor",
  "ilustrador",
  "prologo",
  "prefacio",
  "introduccion",
];

async function transformar(
  db: pg.Client,
  archivo: string,
  reemplazar: boolean,
  rutaCsv: string,
  excluir: Set<number>,
) {
  await db.query("BEGIN");
  try {
    const { rows: previos } = await db.query(
      "SELECT count(*)::int AS n FROM titulo",
    );
    if (previos[0].n > 0) {
      if (!reemplazar) {
        throw new Error(
          "`titulo` ya tiene filas; usa --reemplazar para borrar títulos y ejemplares",
        );
      }
      const { rows } = await db.query(
        "SELECT count(*)::int AS n FROM prestamo_item",
      );
      if (rows[0].n > 0)
        throw new Error("Hay préstamos registrados: no se puede reemplazar");
      await db.query("DELETE FROM ejemplar");
      await db.query("DELETE FROM titulo");
    }
    await db.query("DELETE FROM numero_apartado");

    const { rows: cats } = await db.query<{ id: string; nombre: string }>(
      "SELECT id, nombre FROM categoria",
    );
    const categoriaId = new Map(cats.map((c) => [c.nombre, c.id]));
    const { rows: carreras } = await db.query<{ codigo: string }>(
      "SELECT codigo FROM catalogo_valor WHERE catalogo = 'carrera'",
    );
    const codigosCarrera = new Set(carreras.map((c) => c.codigo));

    const { rows: fichas } = await db.query<Ficha>(SELECT_FICHAS);
    const reporte = {
      fichasHeredadas: fichas.length,
      titulosOmitidosSinTitulo: 0,
      fichasExcluidasPorArchivo: 0,
      titulosSinFechaCaptura: 0,
      tesisSinCarrera: 0,
    };
    const conflictos: string[][] = []; // tipo, folio, utm, isbn, título, detalle
    const tituloDe = new Map<number, string>();
    const titulos: unknown[][] = [];
    const materias: unknown[][] = [];
    const isbns: unknown[][] = [];
    for (const f of fichas) {
      const m = mapear(f);
      if (!m.fila[2]) {
        reporte.titulosOmitidosSinTitulo++;
        conflictos.push([
          "titulo_omitido",
          String(f.folio),
          "",
          "",
          "",
          "la ficha no tiene título; no se migró",
        ]);
        continue;
      }
      const titulo = m.fila[2] as string;
      const conflicto = (tipo: string, detalle: string) =>
        conflictos.push([tipo, String(f.folio), "", "", titulo, detalle]);
      if (excluir.has(f.folio)) {
        reporte.fichasExcluidasPorArchivo++;
        conflicto("ficha_excluida", "listada en --excluir (Q36); no se migró");
        continue;
      }
      if (!f.fecha) reporte.titulosSinFechaCaptura++;
      if (m.carrera && !codigosCarrera.has(m.carrera))
        throw new Error(
          `La carrera ${m.carrera} no está en el catálogo: si cambió su código en la configuración, actualiza CARRERA_HEREDADA en texto.ts`,
        );
      if (m.categoria === "Tesis" && !m.carrera) {
        reporte.tesisSinCarrera++;
        conflicto(
          "tesis_sin_carrera",
          f.cve_car
            ? `clave de carrera heredada «${f.cve_car}» sin equivalente`
            : "sin clave de carrera",
        );
      }
      const fecha = m.fila[7] as string | null;
      if (fecha && !fechaPublicacionValida(fecha))
        conflicto(
          "fecha_invalida",
          `fecha heredada «${f.an_pub}»; se espera un año de 4 dígitos, «c1991» o «s.f.»`,
        );
      if (m.editorialDeAnPub)
        conflicto(
          "editorial_incompleta",
          `la editorial se tomó del campo de año heredado («${f.an_pub}»); puede estar incompleta`,
        );
      tituloDe.set(f.folio, m.fila[2] as string);
      const id = m.fila[0];
      const idCategoria = categoriaId.get(m.categoria);
      if (!idCategoria)
        throw new Error(
          `Falta la categoría ${m.categoria}: aplica las migraciones`,
        );
      for (const materia of m.materias)
        materias.push([randomUUID(), id, materia]);
      const vistos = new Set<string>();
      const invalidos: string[] = [];
      for (const { isbn, nota } of m.isbns) {
        if (!isbn || vistos.has(isbn)) continue;
        vistos.add(isbn);
        if (isbnValido(isbn)) {
          isbns.push([randomUUID(), id, isbn, nota]);
          continue;
        }
        // Q36: el ISBN inválido no entra a `titulo_isbn`; queda en notas generales
        invalidos.push(nota ? `${isbn} (${nota})` : isbn);
        conflictos.push([
          "isbn_invalido",
          String(f.folio),
          "",
          isbn,
          titulo,
          `${
            /^(\d{9}[\dX]|\d{13})$/.test(isbn)
              ? "dígito verificador incorrecto"
              : "no es un ISBN de 10 o 13 dígitos"
          }; se migró en notas generales`,
        ]);
      }
      if (invalidos.length)
        m.fila[11] = unir(
          [
            m.fila[11] as Valor,
            `ISBN impreso (inválido): ${invalidos.join(", ")}`,
          ],
          "\n",
        );
      titulos.push([...m.fila, idCategoria]);
    }

    await insertar(
      db,
      "titulo",
      [...COLUMNAS_TITULO, "categoria_id"],
      titulos,
      true,
    );
    await insertar(
      db,
      "titulo_materia",
      ["id", "titulo_id", "materia"],
      materias,
    );
    await insertar(
      db,
      "titulo_isbn",
      ["id", "titulo_id", "isbn", "nota"],
      isbns,
    );

    // Q36: las fichas duplicadas no se migran, ni sus ejemplares, hasta digitalizar la corrección
    const { rows: duplicadas } = await db.query<{
      folio: number;
      titulo: string;
      isbn: string;
      grupo: number[];
    }>(`
      SELECT t.numero_ficha AS folio, t.titulo, i.isbn,
        array_agg(t.numero_ficha) OVER (PARTITION BY t.titulo, COALESCE(t.edicion, ''), i.isbn) AS grupo
      FROM titulo t JOIN titulo_isbn i ON i.titulo_id = t.id
      ORDER BY t.numero_ficha`);
    const fichasDuplicadas = new Set<number>();
    for (const { folio, titulo, isbn, grupo } of duplicadas) {
      if (grupo.length < 2 || fichasDuplicadas.has(folio)) continue;
      fichasDuplicadas.add(folio);
      const otras = grupo.filter((g) => g !== folio);
      conflictos.push([
        "ficha_duplicada",
        String(folio),
        "",
        isbn,
        titulo,
        `mismo título, edición e ISBN que ${otras.length > 1 ? "las fichas" : "la ficha"} ${otras.join(", ")}; no se migró`,
      ]);
    }
    await db.query("DELETE FROM titulo WHERE numero_ficha = ANY($1)", [
      [...fichasDuplicadas],
    ]);
    for (const folio of fichasDuplicadas) {
      tituloDe.delete(folio);
      excluir.add(folio);
    }

    // Ejemplares: fuera los de UTM repetido en el heredado, los de ficha excluida y los de folio sin título migrado
    const { rows: cuentas } = await db.query(
      `
      WITH dup AS (SELECT utm FROM legacy.ejemplares WHERE utm IS NOT NULL GROUP BY utm HAVING count(*) > 1)
      SELECT count(*)::int AS total,
        count(*) FILTER (WHERE e.utm IN (SELECT utm FROM dup))::int AS repetidos,
        count(*) FILTER (WHERE e.utm NOT IN (SELECT utm FROM dup) AND e.folio::int = ANY($1))::int AS de_ficha_excluida,
        count(*) FILTER (WHERE e.utm NOT IN (SELECT utm FROM dup) AND NOT COALESCE(e.folio::int = ANY($1), false)
          AND NOT EXISTS (SELECT 1 FROM titulo t WHERE t.numero_ficha = e.folio::int))::int AS sin_ficha
      FROM legacy.ejemplares e WHERE e.utm IS NOT NULL`,
      [[...excluir]],
    );
    const { rows: utms } = await db.query<{
      folio: Valor;
      utm: string;
      n: number;
    }>(
      "SELECT folio, utm, count(*) OVER (PARTITION BY utm)::int AS n FROM legacy.ejemplares WHERE utm IS NOT NULL ORDER BY utm, folio",
    );
    for (const { folio, utm, n } of utms) {
      const titulo = tituloDe.get(Number(folio));
      if (n > 1)
        conflictos.push([
          "utm_repetido",
          folio ?? "",
          utm,
          "",
          titulo ?? "",
          `UTM en ${n} ejemplares; no se migró`,
        ]);
      else if (excluir.has(Number(folio)))
        conflictos.push([
          "ejemplar_excluido",
          folio ?? "",
          utm,
          "",
          "",
          "su ficha está duplicada o listada en --excluir (Q36); no se migró",
        ]);
      else if (!titulo)
        conflictos.push([
          "ejemplar_sin_ficha",
          folio ?? "",
          utm,
          "",
          "",
          "el folio no tiene título migrado; no se migró",
        ]);
    }
    for (const tabla of TABLAS.filter((t) => t !== "ejemplares")) {
      const { rows } = await db.query<{ folio: string; n: number }>(
        `SELECT folio, count(*)::int AS n FROM legacy.${tabla} GROUP BY folio HAVING count(*) > 1 AND folio IS NOT NULL ORDER BY folio::int`,
      );
      for (const { folio, n } of rows)
        conflictos.push([
          "folio_repetido",
          folio,
          "",
          "",
          tituloDe.get(Number(folio)) ?? "",
          `${n} filas en legacy.${tabla}; se migró la primera`,
        ]);
    }

    const { rows: ejemplares } = await db.query<{
      titulo_id: string;
      folio: string;
      utm: string;
      copia: Valor;
      volumen: Valor;
      obtencion: Valor;
      obtencion_titulo: Valor;
      creado_en: Date;
    }>(`
      SELECT t.id AS titulo_id, e.folio, e.utm, e.copia, e.volumen, e.obtencion, d.obtencion AS obtencion_titulo, t.creado_en
      FROM legacy.ejemplares e
      JOIN titulo t ON t.numero_ficha = e.folio::int
      LEFT JOIN (SELECT DISTINCT ON (folio) folio, obtencion FROM legacy.datos_anexos ORDER BY folio, ctid) d ON d.folio = e.folio
      WHERE e.utm IS NOT NULL
        AND e.utm NOT IN (SELECT utm FROM legacy.ejemplares WHERE utm IS NOT NULL GROUP BY utm HAVING count(*) > 1)`);
    const porObtencion: Record<string, number> = {};
    const filasEjemplar = ejemplares.map((e) => {
      const copiaValida = !e.copia || /^\d+$/.test(e.copia);
      if (!copiaValida)
        conflictos.push([
          "copia_invalida",
          e.folio,
          e.utm,
          "",
          tituloDe.get(Number(e.folio)) ?? "",
          `copia heredada «${e.copia}»; se migró sin número de copia`,
        ]);
      const obtencion =
        obtencionDe(e.obtencion) ??
        // «COM» y «DON» se capturaron en la columna de la copia.
        (copiaValida ? null : obtencionDe(e.copia)) ??
        obtencionDe(e.obtencion_titulo);
      const clave = obtencion ?? "sin dato";
      porObtencion[clave] = (porObtencion[clave] ?? 0) + 1;
      return [
        randomUUID(),
        e.titulo_id,
        e.utm,
        e.volumen && e.volumen !== "0" ? e.volumen : null,
        copiaValida && e.copia && e.copia !== "0" ? e.copia : null,
        obtencion,
        e.creado_en,
        e.creado_en,
      ];
    });
    await insertar(
      db,
      "ejemplar",
      [
        "id",
        "titulo_id",
        "numero_utm",
        "volumen",
        "copia",
        "obtencion",
        "creado_en",
        "actualizado_en",
      ],
      filasEjemplar,
    );

    const { rows: sinEjemplares } = await db.query<{
      folio: number;
      titulo: string;
      heredado: boolean;
    }>(`
      SELECT t.numero_ficha AS folio, t.titulo,
        EXISTS (SELECT 1 FROM legacy.ejemplares e WHERE e.folio::int = t.numero_ficha) AS heredado
      FROM titulo t WHERE NOT EXISTS (SELECT 1 FROM ejemplar j WHERE j.titulo_id = t.id)
      ORDER BY t.numero_ficha`);
    for (const { folio, titulo, heredado } of sinEjemplares)
      conflictos.push([
        "titulo_sin_ejemplares",
        String(folio),
        "",
        "",
        titulo,
        heredado
          ? "sus ejemplares no se migraron (ver utm_repetido / ejemplar_sin_ficha)"
          : "no tiene ejemplares en el sistema anterior",
      ]);

    // El catálogo no ofrece como libres los números que se quedaron fuera
    const apartados = apartadosDe(
      conflictos,
      tituloDe,
      fichas.reduce((mayor, f) => Math.max(mayor, f.folio), 0),
    );
    await insertar(
      db,
      "numero_apartado",
      ["tipo", "numero", "motivo"],
      apartados,
    );
    const deTipo = (tipo: string) => apartados.filter(([t]) => t === tipo);

    // Las fichas que no se migraron conservan su número: la secuencia no debe reutilizarlo
    await db.query(
      "SELECT setval(pg_get_serial_sequence('titulo', 'numero_ficha'), GREATEST(max(numero_ficha), $1)) FROM titulo",
      [Math.max(0, ...excluir, ...deTipo("ficha").map(([, n]) => n))],
    );

    // Cuentas en la base: las fichas duplicadas ya se borraron
    const { rows: migrados } = await db.query(`
      SELECT (SELECT count(*) FROM titulo)::int AS titulos,
        (SELECT count(*) FROM titulo_materia)::int AS materias,
        (SELECT count(*) FROM titulo_isbn)::int AS isbn,
        (SELECT json_object_agg(nombre, n) FROM (
          SELECT c.nombre, count(*)::int AS n FROM titulo t JOIN categoria c ON c.id = t.categoria_id
          GROUP BY c.nombre ORDER BY n DESC) x) AS por_categoria`);
    const resultado = {
      ...reporte,
      porCategoria: migrados[0].por_categoria,
      titulosMigrados: migrados[0].titulos,
      titulosExcluidosDuplicados: fichasDuplicadas.size,
      materias: migrados[0].materias,
      isbn: migrados[0].isbn,
      ejemplaresHeredados: cuentas[0].total,
      ejemplaresMigrados: filasEjemplar.length,
      ejemplaresExcluidosUtmRepetido: cuentas[0].repetidos,
      ejemplaresExcluidosFichaExcluida: cuentas[0].de_ficha_excluida,
      ejemplaresExcluidosSinFicha: cuentas[0].sin_ficha,
      ejemplaresPorObtencion: porObtencion,
      conflictos: Object.fromEntries(
        [...new Set(conflictos.map((c) => c[0]))].map((tipo) => [
          tipo,
          conflictos.filter((c) => c[0] === tipo).length,
        ]),
      ),
      numerosApartados: {
        ficha: deTipo("ficha").length,
        utm: deTipo("utm").length,
      },
      archivoConflictos: rutaCsv,
    };
    await db.query(
      "INSERT INTO bitacora (accion, entidad, despues) VALUES ('importar', 'titulo', $1)",
      [JSON.stringify({ ...resultado, archivo })],
    );
    await db.query("COMMIT");
    const csv = ["tipo,folio,utm,isbn,titulo,detalle", ...conflictos]
      .map((c) =>
        Array.isArray(c)
          ? c.map((v) => `"${v.replaceAll('"', '""')}"`).join(",")
          : c,
      )
      .join("\n");
    writeFileSync(rutaCsv, `\uFEFF${csv}\n`);
    console.log(JSON.stringify(resultado, null, 2));
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

// ---------- Programa ----------

const args = process.argv.slice(2);
const ruta = args.find((a) => !a.startsWith("--"));
if (!ruta) {
  console.error(
    "Uso: pnpm migracion:libros <ruta-del-dump> [--reemplazar] [--excluir=<archivo>]",
  );
  process.exit(1);
}
const rutaExcluir = args
  .find((a) => a.startsWith("--excluir="))
  ?.slice("--excluir=".length);
const excluir = new Set(
  rutaExcluir ? fichasDe(readFileSync(rutaExcluir, "utf8")) : [],
);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await cargarLegacy(db, ruta);
  await transformar(
    db,
    basename(ruta),
    args.includes("--reemplazar"),
    join(dirname(ruta), `${basename(ruta, ".sql")}.conflictos.csv`),
    excluir,
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.end();
}
