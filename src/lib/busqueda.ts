import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  like,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { type AnyPgColumn, union } from "drizzle-orm/pg-core";
import { z } from "zod";
import { db, schema } from "@/db";
import { DATOS_ANEXOS, type DatoAnexo, leerPagina, uno } from "./biblioteca";
import { conHistorial } from "./catalogo";
import { lccParsea, ordenLcc } from "./lcc";
import { estadoEjemplarVisible } from "./prestamos";
import { crearPatron, otrasCoincidencias, plegar } from "./resaltado";

// ---------- Criterios en la URL (sin BD) ----------

const PUBLICOS = [
  "q",
  "titulo",
  "autor",
  "coautor",
  "colaborador",
  "traductor",
  "editor",
  "coordinador",
  "materia",
  "editorial",
  "lcc",
  "isbn",
  "utm",
  "categoria",
  "idioma",
  "pais",
  "desde",
  "hasta",
  "disponibles",
  "orden",
] as const;
/** Solo para el personal (spec 02, sección 4). */
const INTERNOS = [
  "ficha",
  "capturadoPor",
  "capturaDesde",
  "capturaHasta",
] as const;

export const ORDENES = {
  relevancia: "Relevancia",
  titulo: "Título (A–Z)",
  "titulo-desc": "Título (Z–A)",
  autor: "Autor (A–Z)",
  "autor-desc": "Autor (Z–A)",
  fecha: "Publicación más reciente",
  "fecha-asc": "Publicación más antigua",
  clasificacion: "Clasificación (A–Z)",
  "clasificacion-desc": "Clasificación (Z–A)",
  disponibles: "Disponibles primero",
  "disponibles-asc": "No disponibles primero",
};
export const ORDENES_INTERNOS = {
  ficha: "Ficha (mayor a menor)",
  "ficha-asc": "Ficha (menor a mayor)",
  captura: "Captura más reciente",
  "captura-asc": "Captura más antigua",
};
type Orden = keyof typeof ORDENES | keyof typeof ORDENES_INTERNOS;

type Criterio = (typeof PUBLICOS)[number] | (typeof INTERNOS)[number];
export type Busqueda = Partial<Record<Criterio, string>> & {
  interno: boolean;
  pagina: number;
};

/** `interno` lo decide el servidor según el rol: sin él se descartan los criterios del personal. */
export function leerBusqueda(
  sp: Record<string, string | string[] | undefined>,
  interno: boolean,
): Busqueda {
  const b: Busqueda = { interno, pagina: leerPagina(uno(sp.pagina)) };
  for (const c of interno ? [...PUBLICOS, ...INTERNOS] : PUBLICOS) {
    // PostgreSQL no admite el carácter nulo en un texto.
    const v = uno(sp[c]).replaceAll("\0", "").trim().slice(0, 200);
    if (v) b[c] = v;
  }
  const ordenes = interno ? { ...ORDENES, ...ORDENES_INTERNOS } : ORDENES;
  if (b.orden && !Object.hasOwn(ordenes, b.orden)) delete b.orden;
  return b;
}

const criterios = ({ interno: _, pagina: __, ...c }: Busqueda) =>
  Object.fromEntries(Object.entries(c).filter(([, v]) => v));

/** Un criterio en `undefined` se quita de la ruta. */
export function rutaBusqueda(base: string, b: Busqueda, pagina: number) {
  return `${base}?${new URLSearchParams({ ...criterios(b), pagina: String(pagina) })}`;
}

export const hayFiltros = (b: Busqueda) =>
  Object.keys(criterios(b)).some((c) => c !== "orden");

const textoBuscado = (b: Busqueda) =>
  [
    b.q,
    b.titulo,
    b.autor,
    b.coautor,
    b.colaborador,
    b.traductor,
    b.editor,
    b.coordinador,
    b.materia,
    b.editorial,
  ]
    .filter(Boolean)
    .join(" ");

export function ordenEfectivo(b: Busqueda): Orden {
  const orden = (b.orden ?? "relevancia") as Orden;
  if (orden !== "relevancia" || textoBuscado(b)) return orden;
  return b.interno ? "ficha" : "titulo";
}

/** Palabras del texto, sin signos; `+` y `#` se quedan por «C++» y «C#». */
export const palabras = (texto: string) =>
  [...new Set(texto.match(/[\p{L}\p{N}+#]+/gu))].slice(0, 12);

const sinGuiones = (t: string) => t.replace(/[-\s]/g, "").toUpperCase();
/** En la caja general, con menos de 4 cifras casi cualquier número saldría en cientos de ISBN. */
export const pareceIsbn = (t: string) => /^\d{3,}[\dX]$/.test(sinGuiones(t));

// ---------- Consulta (BD) ----------

const {
  titulo,
  tituloBusqueda,
  tituloIsbn,
  tituloMateria,
  ejemplar,
  categoria,
  user,
} = schema;

// Para la relevancia: lo que coincide en título, autor o mención sale antes que lo demás.
const DOCUMENTO = sql`busqueda_titulo(${titulo.titulo}, ${titulo.autorPrincipal}, ${titulo.mencionResponsabilidad})`;
const TITULO = sql`normalizar(${titulo.titulo})`;
const juntos = (...columnas: AnyPgColumn[]) =>
  sql`normalizar(concat_ws(' ', ${sql.join(columnas, sql`, `)}))`;
const AUTOR = juntos(
  titulo.autorPrincipal,
  titulo.mencionResponsabilidad,
  titulo.coautor,
);
const COLABORADOR = juntos(
  titulo.compilador,
  titulo.asesor,
  titulo.ilustrador,
  titulo.prologo,
  titulo.prefacio,
  titulo.introduccion,
);
const EDITORIAL = juntos(
  titulo.editorial,
  titulo.lugarPublicacion,
  titulo.pieImprenta,
);
export const ANIO = sql`substring(${titulo.fechaPublicacion} from '[0-9]{4}')::int`;
const CAPTURA = sql`(${titulo.creadoEn} at time zone 'America/Mexico_City')::date`;

// Umbral de pg_trgm para la búsqueda aproximada, medido con el acervo real:
// con 0.4 aparecen todos los títulos de «garsia marques» y «algortimos»; con 0.5 se pierden.
const PARECIDO = "0.4";

export const esUuid = (v: string) => z.uuid().safeParse(v).success;
// PostgreSQL no tiene año 0.
export const esFecha = (v?: string): v is string =>
  z.iso.date().safeParse(v).success && !v?.startsWith("0000");
const esAnio = (v?: string): v is string => /^\d{4}$/.test(v ?? "");
const prefijo = (t: string) => `${t.replace(/[\\%_]/g, "\\$&")}%`;

/** Todas las palabras aparecen en `campo`: al inicio de una palabra o con la misma raíz; `aproximada`, parecidas. */
function coincide(texto: string, campo: SQL, aproximada: boolean): SQL {
  const condiciones = palabras(texto).map((p) =>
    aproximada && p.length > 3
      ? sql`normalizar(${p}) <% ${campo}`
      : sql`${campo} ~ normalizar(${`\\m${p.replaceAll("+", "\\+")}`})`,
  );
  if (!condiciones.length) return sql`false`;
  const todas = sql`(${sql.join(condiciones, sql` and `)})`;
  // El texto completo ignora los signos: «C++» traería todo lo que diga «C».
  if (aproximada || /[+#]/.test(texto)) return todas;
  const raices = sql`plainto_tsquery('spanish', normalizar(${texto}))`;
  // numnode: con puras palabras vacías («de la») no hay raíces que buscar; así PostgreSQL se ahorra calcular to_tsvector en cada título.
  return sql`(${todas} or (numnode(${raices}) > 0 and to_tsvector('spanish', ${campo}) @@ ${raices}))`;
}

/** Títulos con todas las palabras en cualquiera de sus campos de búsqueda; usa los índices de titulo_busqueda. */
const enTexto = (t: string, aproximada: boolean) =>
  db
    .select({ id: tituloBusqueda.tituloId })
    .from(tituloBusqueda)
    .where(coincide(t, sql`${tituloBusqueda.texto}`, aproximada));

// Arreglo y no IN: PostgreSQL lo resuelve primero y revisa el campo solo en esos títulos, no en todo el acervo.
const candidatos = (t: string, aproximada: boolean) =>
  sql`${titulo.id} = any(array${enTexto(t, aproximada)})`;

/** Completo o solo una parte: «96838» encuentra 9683809324. */
const porIsbn = (t: string) => {
  const isbn = sinGuiones(t);
  return db
    .select({ id: tituloIsbn.tituloId })
    .from(tituloIsbn)
    .where(isbn ? like(tituloIsbn.isbn, `%${prefijo(isbn)}`) : sql`false`);
};

const porUtm = (t: string) =>
  db
    .select({ id: ejemplar.tituloId })
    .from(ejemplar)
    .where(and(eq(ejemplar.numeroUtm, t), ne(ejemplar.estado, "baja")));

// Como se escribió («PQ22» encuentra PQ2226) o por la clave de orden («pq2226 c65» encuentra PQ2226 .C65).
export const porLcc = (t: string) =>
  or(
    ilike(titulo.clasificacionLcc, prefijo(t)),
    like(titulo.clasificacionLccOrden, prefijo(ordenLcc(t).trimEnd())),
  );

/** Todas las palabras en un mismo encabezamiento. */
const porMateria = (t: string, aproximada: boolean) =>
  and(
    candidatos(t, aproximada),
    exists(
      db
        .select({ x: sql`1` })
        .from(tituloMateria)
        .where(
          and(
            eq(tituloMateria.tituloId, titulo.id),
            coincide(t, sql`normalizar(${tituloMateria.materia})`, aproximada),
          ),
        ),
    ),
  );

const porFicha = (t: string) =>
  /^\d{1,9}$/.test(t) ? eq(titulo.numeroFicha, Number(t)) : sql`false`;

// Unión y no OR: así cada parte usa su índice.
function general(q: string, b: Busqueda, aproximada: boolean) {
  const titulos = (donde: SQL | undefined) =>
    db.select({ id: titulo.id }).from(titulo).where(donde);
  return inArray(
    titulo.id,
    union(
      enTexto(q, aproximada),
      titulos(pareceIsbn(q) ? inArray(titulo.id, porIsbn(q)) : sql`false`),
      porUtm(q),
      titulos(lccParsea(q) ? porLcc(q) : sql`false`),
      titulos(b.interno ? porFicha(q) : sql`false`),
    ),
  );
}

const copias = (donde: SQL) =>
  sql<number>`(select count(*)::int from ${ejemplar} where ${ejemplar.tituloId} = ${titulo.id} and ${donde})`;
const DISPONIBLES = copias(sql`${estadoEjemplarVisible()} = 'disponible'`);

function condiciones(b: Busqueda, aproximada: boolean) {
  const campo = (texto: string | undefined, expresion: SQL) =>
    texto &&
    and(candidatos(texto, aproximada), coincide(texto, expresion, aproximada));
  return and(
    ...[
      b.q && general(b.q, b, aproximada),
      campo(b.titulo, TITULO),
      campo(b.autor, AUTOR),
      campo(b.coautor, juntos(titulo.coautor)),
      campo(b.colaborador, COLABORADOR),
      campo(b.traductor, juntos(titulo.traductor)),
      campo(b.editor, juntos(titulo.editor)),
      campo(b.coordinador, juntos(titulo.coordinador)),
      b.materia && porMateria(b.materia, aproximada),
      // El texto de búsqueda no incluye estos campos: sin índice.
      b.editorial && coincide(b.editorial, EDITORIAL, aproximada),
      b.lcc && porLcc(b.lcc),
      b.isbn && inArray(titulo.id, porIsbn(b.isbn)),
      b.utm && inArray(titulo.id, porUtm(b.utm)),
      b.categoria && esUuid(b.categoria) && eq(titulo.categoriaId, b.categoria),
      b.idioma && eq(titulo.idioma, b.idioma),
      b.pais && eq(titulo.paisPublicacion, b.pais),
      esAnio(b.desde) && sql`${ANIO} >= ${Number(b.desde)}`,
      esAnio(b.hasta) && sql`${ANIO} <= ${Number(b.hasta)}`,
      b.disponibles &&
        exists(
          db
            .select({ x: sql`1` })
            .from(ejemplar)
            .where(
              and(
                eq(ejemplar.tituloId, titulo.id),
                eq(estadoEjemplarVisible(), "disponible"),
              ),
            ),
        ),
      b.interno && b.ficha && porFicha(b.ficha),
      b.interno && b.capturadoPor && eq(titulo.capturadoPor, b.capturadoPor),
      b.interno &&
        esFecha(b.capturaDesde) &&
        sql`${CAPTURA} >= ${b.capturaDesde}::date`,
      b.interno &&
        esFecha(b.capturaHasta) &&
        sql`${CAPTURA} <= ${b.capturaHasta}::date`,
    ].map((c) => c || undefined),
  );
}

function ordenar(b: Busqueda, aproximada: boolean): SQL[] {
  const porTitulo = asc(titulo.titulo);
  const orden: Record<Orden, SQL[]> = {
    relevancia: [
      ...(b.q
        ? [
            // El UTM o la ficha exactos, antes que los ISBN que solo contienen ese número.
            sql`case when ${coincide(b.q, DOCUMENTO, aproximada)} then 0 when ${or(inArray(titulo.id, porUtm(b.q)), b.interno ? porFicha(b.q) : undefined)} then 1 else 2 end`,
          ]
        : []),
      sql`word_similarity(normalizar(${textoBuscado(b)}), ${DOCUMENTO}) desc`,
      porTitulo,
    ],
    titulo: [porTitulo],
    "titulo-desc": [desc(titulo.titulo)],
    // Sin dato, al final en ambos sentidos.
    autor: [sql`${titulo.autorPrincipal} asc nulls last`, porTitulo],
    "autor-desc": [sql`${titulo.autorPrincipal} desc nulls last`, porTitulo],
    fecha: [sql`${ANIO} desc nulls last`, porTitulo],
    "fecha-asc": [sql`${ANIO} asc nulls last`, porTitulo],
    // "C": el orden del idioma ignora los espacios y puntos de la clave.
    clasificacion: [
      sql`${titulo.clasificacionLccOrden} collate "C" asc nulls last`,
    ],
    "clasificacion-desc": [
      sql`${titulo.clasificacionLccOrden} collate "C" desc nulls last`,
    ],
    disponibles: [sql`${DISPONIBLES} > 0 desc`, porTitulo],
    "disponibles-asc": [sql`${DISPONIBLES} > 0 asc`, porTitulo],
    ficha: [desc(titulo.numeroFicha)],
    "ficha-asc": [asc(titulo.numeroFicha)],
    captura: [desc(titulo.creadoEn)],
    // Lo migrado comparte la fecha de captura: la ficha decide.
    "captura-asc": [asc(titulo.creadoEn), asc(titulo.numeroFicha)],
  };
  // La ficha es única: desempata para que ningún título se repita o falte entre páginas.
  return [...orden[ordenEfectivo(b)], desc(titulo.numeroFicha)];
}

type Lector = Pick<typeof db, "select" | "execute">;

/** Lo que se resalta en `textos`: las raíces y los parecidos los decide PostgreSQL, igual que al buscar. */
async function patronDe(
  lector: Lector,
  b: Busqueda,
  textos: (string | null)[],
  aproximada: boolean,
) {
  const buscadas = palabras(textoBuscado(b));
  let deTexto = { inicio: [] as string[], enteras: [] as string[] };
  if (buscadas.length) {
    const vocabulario = new Set(
      plegar(textos.join(" ")).match(/[\p{L}\p{N}]+/gu),
    );
    // Sin raíces (numnode 0) es una palabra vacía: «de» se marca sola, no al inicio de «desarrollo».
    const { rows } = await lector.execute<typeof deTexto>(sql`
      with buscada as (
        select original, normalizar(original) as palabra, plainto_tsquery('spanish', normalizar(original)) as raiz
        from unnest(${sql.param(buscadas)}::text[]) as original
      )
      select
        array(select original from buscada where numnode(raiz) > 0) as inicio,
        array(select v from unnest(${sql.param([...vocabulario])}::text[]) as v where exists (
          select 1 from buscada where v = palabra
            or (palabra !~ '[+#]' and to_tsvector('spanish', v) @@ raiz)
            or (${aproximada} and length(palabra) > 3 and word_similarity(palabra, v) >= ${PARECIDO}::real)
        )) as enteras`);
    deTexto = rows[0];
  }
  const si = (v: string | undefined, cumple = true) => (v && cumple ? [v] : []);
  const q = b.q ?? "";
  return crearPatron({
    dentro: [...si(b.isbn), ...si(q, pareceIsbn(q))],
    codigos: [...si(b.lcc), ...si(q, lccParsea(q))],
    inicio: deTexto.inicio,
    enteras: [...deTexto.enteras, ...si(b.utm), ...si(b.ficha)],
  });
}

const ANEXOS = Object.keys(DATOS_ANEXOS) as DatoAnexo[];

export async function buscarTitulos(b: Busqueda, porPagina = 50) {
  async function consultar(lector: Lector, aproximada: boolean) {
    const donde = condiciones(b, aproximada);
    const encontrados = await lector
      .select({
        id: titulo.id,
        numeroFicha: titulo.numeroFicha,
        titulo: titulo.titulo,
        autorPrincipal: titulo.autorPrincipal,
        editorial: titulo.editorial,
        fechaPublicacion: titulo.fechaPublicacion,
        clasificacionLcc: titulo.clasificacionLcc,
        categoria: categoria.nombre,
        soloSala: sql<boolean>`not ${categoria.permiteDomicilio}`,
        migrado: titulo.migrado,
        conHistorial: conHistorial(),
        disponibles: DISPONIBLES,
        ejemplares: copias(sql`${ejemplar.estado} <> 'baja'`),
        // Solo para las pantallas del personal (Q16).
        utms: sql<
          string[]
        >`array(select ${ejemplar.numeroUtm} from ${ejemplar} where ${ejemplar.tituloId} = ${titulo.id} and ${ejemplar.estado} <> 'baja' order by ${ejemplar.creadoEn}, length(${ejemplar.numeroUtm}), ${ejemplar.numeroUtm})`,
        // Se buscan pero no se listan: solo se muestran si ahí está la coincidencia.
        otros: {
          mencion: titulo.mencionResponsabilidad,
          coautor: titulo.coautor,
          traductor: titulo.traductor,
          editor: titulo.editor,
          compilador: titulo.compilador,
          coordinador: titulo.coordinador,
          asesor: titulo.asesor,
          ilustrador: titulo.ilustrador,
          prologo: titulo.prologo,
          prefacio: titulo.prefacio,
          introduccion: titulo.introduccion,
          lugar: titulo.lugarPublicacion,
          pie: titulo.pieImprenta,
          contenido: titulo.contenido,
          isbns: sql<
            string[]
          >`array(select ${tituloIsbn.isbn} from ${tituloIsbn} where ${tituloIsbn.tituloId} = ${titulo.id} order by ${tituloIsbn.isbn})`,
          materias: sql<
            string[]
          >`array(select ${tituloMateria.materia} from ${tituloMateria} where ${tituloMateria.tituloId} = ${titulo.id} order by ${tituloMateria.materia})`,
        },
      })
      .from(titulo)
      .innerJoin(categoria, eq(titulo.categoriaId, categoria.id))
      .where(donde)
      .orderBy(...ordenar(b, aproximada))
      .limit(porPagina)
      .offset((b.pagina - 1) * porPagina);
    const [{ total }] = await lector
      .select({ total: count() })
      .from(titulo)
      .where(donde);
    const textos = encontrados.map(({ otros: o, ...t }) => ({
      visibles: [
        t.titulo,
        t.autorPrincipal,
        t.clasificacionLcc,
        ...(b.interno
          ? [String(t.numeroFicha), ...t.utms]
          : [t.editorial, t.fechaPublicacion]),
      ],
      otros: [
        ...o.isbns.map((isbn): [string, string] => ["ISBN", isbn]),
        ["Mención de responsabilidad", o.mencion],
        ...ANEXOS.map((c): [string, string | null] => [DATOS_ANEXOS[c], o[c]]),
        ["Editorial", t.editorial],
        ["Lugar de publicación", o.lugar],
        ["Pie de imprenta", o.pie],
        ...o.materias.map((m): [string, string] => ["Tema", m]),
        ["Contenido", o.contenido],
      ] as [string, string | null][],
    }));
    const patron = await patronDe(
      lector,
      b,
      textos.flatMap((t) => [...t.visibles, ...t.otros.map(([, v]) => v)]),
      aproximada,
    );
    const filas = encontrados.map(({ otros: _, ...t }, i) => ({
      ...t,
      coincidencias: otrasCoincidencias(
        textos[i].visibles,
        textos[i].otros,
        patron,
      ),
    }));
    return { filas, total, aproximada, patron };
  }

  const exacta = await consultar(db, false);
  if (exacta.total || !textoBuscado(b)) return exacta;
  // Nada coincide: se tolera que el texto tenga errores de escritura.
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('pg_trgm.word_similarity_threshold', ${PARECIDO}, true)`,
    );
    return consultar(tx, true);
  });
}
export type FilaTitulo = Awaited<
  ReturnType<typeof buscarTitulos>
>["filas"][number];

/** Opciones de los filtros: solo valores que tiene algún título, para no ofrecer búsquedas vacías. */
export async function opcionesFiltro(interno = false) {
  const { catalogoValor } = schema;
  const conTitulos = (donde: SQL) =>
    exists(db.select({ x: sql`1` }).from(titulo).where(donde));
  const valores = (
    catalogo: string,
    columna: typeof titulo.idioma | typeof titulo.paisPublicacion,
  ) =>
    db
      .select({ id: catalogoValor.codigo, nombre: catalogoValor.etiqueta })
      .from(catalogoValor)
      .where(
        and(
          eq(catalogoValor.catalogo, catalogo),
          conTitulos(eq(columna, catalogoValor.codigo)),
        ),
      )
      .orderBy(asc(catalogoValor.orden), asc(catalogoValor.etiqueta));
  const [categorias, idiomas, paises, capturistas] = await Promise.all([
    db
      .select({ id: categoria.id, nombre: categoria.nombre })
      .from(categoria)
      .where(conTitulos(eq(titulo.categoriaId, categoria.id)))
      .orderBy(asc(categoria.orden), asc(categoria.nombre)),
    valores("idioma", titulo.idioma),
    valores("pais", titulo.paisPublicacion),
    interno
      ? db
          .select({ id: user.id, nombre: user.name })
          .from(user)
          .where(conTitulos(eq(titulo.capturadoPor, user.id)))
          .orderBy(asc(user.name))
      : [],
  ]);
  return { categorias, idiomas, paises, capturistas };
}
