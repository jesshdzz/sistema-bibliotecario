import {
  and,
  count,
  desc,
  eq,
  exists,
  ilike,
  inArray,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { fechaPublicacionValida } from "./fecha-publicacion";
import { isbnValido } from "./isbn";
import { lccParsea, ordenLcc } from "./lcc";
import { getParametro } from "./parametros";

export type Errores = Record<string, string>;
export type Aviso = { texto: string; href?: string };
export type Resultado =
  | { id: string }
  | { errores: Errores }
  | { avisos: Aviso[] };

// ---------- Validación pura (sin BD) ----------

const RELLENOS = ["0", ".", "NINGUNO"];
const OBLIGATORIO = "Este campo es obligatorio.";

// Recorta; vacío es null; rechaza rellenos. No cambia mayúsculas.
function texto(valor: unknown, ruta: string, errores: Errores): string | null {
  const t = typeof valor === "string" ? valor.trim() : "";
  if (!t) return null;
  if (RELLENOS.includes(t.toUpperCase())) {
    errores[ruta] = "Valor de relleno no válido.";
    return null;
  }
  return t;
}

function opcion<T extends string>(
  valor: unknown,
  validos: readonly T[],
  ruta: string,
  errores: Errores,
): T | null {
  const t = texto(valor, ruta, errores);
  if (t === null) return null;
  if (!(validos as readonly string[]).includes(t)) {
    errores[ruta] = "Valor no válido.";
    return null;
  }
  return t as T;
}

export type Ficha = Omit<
  typeof schema.titulo.$inferInsert,
  "id" | "numeroFicha" | "capturadoPor" | "creadoEn" | "actualizadoEn"
> & {
  titulo: string;
  categoriaId: string;
  isbns: { isbn: string; nota: string | null }[];
  materias: string[];
};

const TEXTOS = [
  "mencionResponsabilidad",
  "autorPrincipal",
  "edicion",
  "editorial",
  "lugarPublicacion",
  "paisPublicacion",
  "idioma",
  "pieImprenta",
  "descripcionFisica",
  "coleccionSerie",
  "notasGenerales",
  "notasContenido",
  "contenido",
  "clasificacionLcc",
] as const;

// `datos` solo es utilizable si `errores` viene vacío.
export function validarFicha(
  entrada: Record<string, unknown>,
  obligatorios: string[],
  ahora = new Date(),
): { datos: Ficha; errores: Errores } {
  const errores: Errores = {};
  const t = (campo: string) => texto(entrada[campo], campo, errores);

  const textos = Object.fromEntries(TEXTOS.map((c) => [c, t(c)])) as Record<
    (typeof TEXTOS)[number],
    string | null
  >;

  const categoria = t("categoriaId");
  if (categoria && !z.uuid().safeParse(categoria).success)
    errores.categoriaId = "Elige una categoría válida.";

  const fecha = t("fechaPublicacion");
  if (fecha && !fechaPublicacionValida(fecha, ahora))
    errores.fechaPublicacion =
      "Usa un año de 4 dígitos (no posterior al siguiente), «c1991» o «s.f.».";

  const esTesis = entrada.esTesis === true;
  const vistos = new Set<string>();
  const isbns = (Array.isArray(entrada.isbns) ? entrada.isbns : []).flatMap(
    (x: { isbn?: unknown; nota?: unknown }, i) => {
      const isbn = String(x?.isbn ?? "")
        .replace(/[-\s]/g, "")
        .toUpperCase();
      const nota = texto(x?.nota, `isbns.${i}.nota`, errores);
      if (!isbn) return [];
      if (!isbnValido(isbn))
        errores[`isbns.${i}.isbn`] =
          "ISBN no válido. Si está ilegible, anótalo en notas generales.";
      else if (vistos.has(isbn)) errores[`isbns.${i}.isbn`] = "ISBN repetido.";
      vistos.add(isbn);
      return [{ isbn, nota }];
    },
  );

  const materias = [
    ...new Set(
      (Array.isArray(entrada.materias) ? entrada.materias : []).flatMap(
        (m, i) => texto(m, `materias.${i}`, errores) ?? [],
      ),
    ),
  ];

  const lcc = textos.clasificacionLcc;
  const datos: Ficha = {
    ...textos,
    titulo: t("titulo") ?? "",
    categoriaId: categoria ?? "",
    tipo: opcion(entrada.tipo, schema.tipoMaterial.enumValues, "tipo", errores),
    tipoAutor: opcion(
      entrada.tipoAutor,
      schema.tipoAutor.enumValues,
      "tipoAutor",
      errores,
    ),
    fechaPublicacion: fecha,
    esTesis,
    carrera: esTesis ? t("carrera") : null,
    notasTesis: esTesis ? t("notasTesis") : null,
    clasificacionLccOrden: lcc ? ordenLcc(lcc) : null,
    isbns,
    materias,
  };

  for (const campo of ["titulo", "categoriaId", ...obligatorios]) {
    if (campo === "ejemplares" || errores[campo]) continue;
    const v = (datos as Record<string, unknown>)[campo];
    if (v == null || v === "" || (Array.isArray(v) && v.length === 0))
      errores[campo] = OBLIGATORIO;
  }
  return { datos, errores };
}

export type EjemplarDatos = {
  numeroUtm: string;
  volumen: string | null;
  copia: string | null;
  obtencion: string | null;
};

// `prefijo` da la ruta de cada fila: "ejemplares.0." en lista, "" para uno solo.
export function validarEjemplares(
  lista: Record<string, unknown>[],
  prefijo: (i: number) => string = (i) => `ejemplares.${i}.`,
): { datos: EjemplarDatos[]; errores: Errores } {
  const errores: Errores = {};
  const vistos = new Set<string>();
  const datos = lista.map((e, i) => {
    const t = (c: string) => texto(e[c], `${prefijo(i)}${c}`, errores);
    const numeroUtm = t("numeroUtm");
    const ruta = `${prefijo(i)}numeroUtm`;
    if (!numeroUtm) errores[ruta] ||= "El número UTM es obligatorio.";
    else if (vistos.has(numeroUtm))
      errores[ruta] = "Número UTM repetido en el formulario.";
    vistos.add(numeroUtm ?? "");
    return {
      numeroUtm: numeroUtm ?? "",
      volumen: t("volumen"),
      copia: t("copia"),
      obtencion: t("obtencion"),
    };
  });
  return { datos, errores };
}

// ---------- Servicio (BD) ----------

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const { titulo, tituloIsbn, tituloMateria, ejemplar, prestamoItem } = schema;

const MSG_UTM = "Ese número UTM ya lo tiene otro ejemplar vigente.";
const form = (msg: string) => ({ errores: { form: msg } });

async function enCatalogo(tx: Tx, catalogo: string, codigo: string) {
  const [fila] = await tx
    .select({ id: schema.catalogoValor.id })
    .from(schema.catalogoValor)
    .where(
      and(
        eq(schema.catalogoValor.catalogo, catalogo),
        eq(schema.catalogoValor.codigo, codigo),
        eq(schema.catalogoValor.activo, true),
      ),
    );
  return !!fila;
}

async function bloqueosFicha(tx: Tx, f: Ficha, errores: Errores) {
  const [cat] = await tx
    .select({ id: schema.categoria.id })
    .from(schema.categoria)
    .where(
      and(
        eq(schema.categoria.id, f.categoriaId),
        eq(schema.categoria.activa, true),
      ),
    );
  if (!cat) errores.categoriaId = "Elige una categoría activa.";
  for (const [campo, catalogo] of [
    ["idioma", "idioma"],
    ["paisPublicacion", "pais"],
    ["carrera", "carrera"],
  ] as const) {
    const v = f[campo];
    if (v && !(await enCatalogo(tx, catalogo, v)))
      errores[campo] = "Elige un valor de la lista.";
  }
}

async function bloqueosEjemplares(
  tx: Tx,
  lista: EjemplarDatos[],
  prefijo: (i: number) => string,
  errores: Errores,
) {
  for (const [i, e] of lista.entries())
    if (e.obtencion && !(await enCatalogo(tx, "obtencion", e.obtencion)))
      errores[`${prefijo(i)}obtencion`] = "Elige un valor de la lista.";
}

async function avisosTitulo(tx: Tx, f: Ficha, excluirId?: string) {
  const avisos: Aviso[] = [];
  const isbns = f.isbns.map((i) => i.isbn);
  if (isbns.length) {
    const filas = await tx
      .select({
        isbn: tituloIsbn.isbn,
        id: titulo.id,
        ficha: titulo.numeroFicha,
        titulo: titulo.titulo,
        edicion: titulo.edicion,
      })
      .from(tituloIsbn)
      .innerJoin(titulo, eq(tituloIsbn.tituloId, titulo.id))
      .where(
        and(
          inArray(tituloIsbn.isbn, isbns),
          excluirId ? ne(titulo.id, excluirId) : undefined,
        ),
      );
    for (const isbn of isbns) {
      const fichas = [
        ...new Set(filas.filter((x) => x.isbn === isbn).map((x) => x.ficha)),
      ];
      if (fichas.length)
        avisos.push({
          texto: `El ISBN ${isbn} ya existe en la ficha ${fichas.join(", ")}.`,
        });
    }
    const minus = (s: string | null) => (s ?? "").toLowerCase();
    const duplicados = new Map(
      filas
        .filter(
          (x) =>
            minus(x.titulo) === minus(f.titulo) &&
            minus(x.edicion) === minus(f.edicion ?? null),
        )
        .map((x) => [x.id, x.ficha]),
    );
    for (const [id, ficha] of duplicados)
      avisos.push({
        texto: `Posible duplicado de la ficha ${ficha}: mismo título, edición e ISBN.`,
        href: `/admin/catalogo/${id}`,
      });
  }
  if (f.clasificacionLcc && !lccParsea(f.clasificacionLcc))
    avisos.push({
      texto: "La clasificación LCC no parece tener letras de clase y número.",
    });
  return avisos;
}

async function avisosUtm(tx: Tx, utms: string[]): Promise<Aviso[]> {
  if (!utms.length) return [];
  const filas = await tx
    .select({ utm: ejemplar.numeroUtm })
    .from(ejemplar)
    .where(and(inArray(ejemplar.numeroUtm, utms), eq(ejemplar.estado, "baja")));
  return [...new Set(filas.map((x) => x.utm))].map((utm) => ({
    texto: `El UTM ${utm} perteneció a un ejemplar dado de baja: confirma que se quitó su etiqueta.`,
  }));
}

// Convierte la violación del índice ejemplar_utm_vigente en error del campo; relanza lo demás.
function errorUtm(
  e: unknown,
  utms: string[],
  ruta: (i: number) => string,
): { errores: Errores } {
  // Drizzle envuelve el error de pg en DrizzleQueryError (.cause).
  const c = ((e as { cause?: unknown })?.cause ?? e) as {
    code?: string;
    constraint?: string;
    detail?: string;
  };
  if (c.code !== "23505" || c.constraint !== "ejemplar_utm_vigente") throw e;
  const i = Math.max(
    0,
    utms.findIndex((u) => c.detail?.includes(`=(${u})`)),
  );
  return { errores: { [ruta(i)]: MSG_UTM } };
}

async function bitacora(
  tx: Tx,
  usuarioId: string,
  accion: "crear" | "editar" | "eliminar" | "baja",
  entidad: "titulo" | "ejemplar",
  entidadId: string,
  antes: unknown,
  despues: unknown,
) {
  await tx
    .insert(schema.bitacora)
    .values({ usuarioId, accion, entidad, entidadId, antes, despues });
}

async function fichaCompleta(tx: Tx, id: string) {
  const [fila] = await tx.select().from(titulo).where(eq(titulo.id, id));
  if (!fila) return undefined;
  const isbns = await tx
    .select({ isbn: tituloIsbn.isbn, nota: tituloIsbn.nota })
    .from(tituloIsbn)
    .where(eq(tituloIsbn.tituloId, id));
  const materias = await tx
    .select({ materia: tituloMateria.materia })
    .from(tituloMateria)
    .where(eq(tituloMateria.tituloId, id));
  return { ...fila, isbns, materias: materias.map((m) => m.materia) };
}

async function guardarHijos(tx: Tx, id: string, f: Ficha) {
  if (f.isbns.length)
    await tx
      .insert(tituloIsbn)
      .values(f.isbns.map((i) => ({ ...i, tituloId: id })));
  if (f.materias.length)
    await tx
      .insert(tituloMateria)
      .values(f.materias.map((materia) => ({ materia, tituloId: id })));
}

export async function crearTitulo({
  ficha,
  ejemplares,
  confirmar,
  usuarioId,
}: {
  ficha: Record<string, unknown>;
  ejemplares: Record<string, unknown>[];
  confirmar?: boolean;
  usuarioId: string;
}): Promise<Resultado> {
  const obligatorios = await getParametro("formulario.campos_obligatorios");
  const f = validarFicha(ficha, obligatorios);
  const e = validarEjemplares(ejemplares);
  const errores = { ...f.errores, ...e.errores };
  if (obligatorios.includes("ejemplares") && ejemplares.length === 0)
    errores.ejemplares = "Captura al menos un ejemplar.";
  if (Object.keys(errores).length) return { errores };

  const ruta = (i: number) => `ejemplares.${i}.numeroUtm`;
  try {
    return await db.transaction(async (tx) => {
      await bloqueosFicha(tx, f.datos, errores);
      await bloqueosEjemplares(tx, e.datos, (i) => `ejemplares.${i}.`, errores);
      if (Object.keys(errores).length) return { errores };
      const avisos = [
        ...(await avisosTitulo(tx, f.datos)),
        ...(await avisosUtm(
          tx,
          e.datos.map((x) => x.numeroUtm),
        )),
      ];
      if (avisos.length && !confirmar) return { avisos };

      const { isbns, materias, ...columnas } = f.datos;
      const [nuevo] = await tx
        .insert(titulo)
        .values({ ...columnas, capturadoPor: usuarioId })
        .returning({ id: titulo.id });
      await guardarHijos(tx, nuevo.id, f.datos);
      if (e.datos.length)
        await tx.insert(ejemplar).values(
          e.datos.map((x) => ({
            ...x,
            tituloId: nuevo.id,
            capturadoPor: usuarioId,
          })),
        );
      const despues = {
        ...(await fichaCompleta(tx, nuevo.id)),
        ejemplares: e.datos,
      };
      await bitacora(tx, usuarioId, "crear", "titulo", nuevo.id, null, despues);
      return { id: nuevo.id };
    });
  } catch (err) {
    return errorUtm(
      err,
      e.datos.map((x) => x.numeroUtm),
      ruta,
    );
  }
}

export async function actualizarTitulo({
  id,
  ficha,
  confirmar,
  usuarioId,
}: {
  id: string;
  ficha: Record<string, unknown>;
  confirmar?: boolean;
  usuarioId: string;
}): Promise<Resultado> {
  const f = validarFicha(
    ficha,
    await getParametro("formulario.campos_obligatorios"),
  );
  if (Object.keys(f.errores).length) return { errores: f.errores };

  return db.transaction(async (tx) => {
    const antes = await fichaCompleta(tx, id);
    if (!antes) return form("El título no existe.");
    const errores: Errores = {};
    await bloqueosFicha(tx, f.datos, errores);
    if (Object.keys(errores).length) return { errores };
    const avisos = await avisosTitulo(tx, f.datos, id);
    if (avisos.length && !confirmar) return { avisos };

    const { isbns, materias, ...columnas } = f.datos;
    await tx.update(titulo).set(columnas).where(eq(titulo.id, id));
    await tx.delete(tituloIsbn).where(eq(tituloIsbn.tituloId, id));
    await tx.delete(tituloMateria).where(eq(tituloMateria.tituloId, id));
    await guardarHijos(tx, id, f.datos);
    const despues = await fichaCompleta(tx, id);
    await bitacora(tx, usuarioId, "editar", "titulo", id, antes, despues);
    return { id };
  });
}

export async function eliminarTitulo({
  id,
  usuarioId,
}: {
  id: string;
  usuarioId: string;
}): Promise<Resultado> {
  return db.transaction(async (tx) => {
    const antes = await fichaCompleta(tx, id);
    if (!antes) return form("El título no existe.");
    // shortcut: bloquea todo título migrado; quitar al migrar el historial de préstamos (fase 2), cuando la comprobación de historial lo cubra.
    if (antes.migrado)
      return form(
        "Título migrado del sistema anterior: no se puede eliminar hasta migrar su historial de préstamos.",
      );
    const ejemplares = await tx
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.tituloId, id));
    const [historial] = await tx
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
      .where(eq(ejemplar.tituloId, id))
      .limit(1);
    if (historial)
      return form(
        "El título tiene historial de préstamos: da de baja sus ejemplares.",
      );
    await tx.delete(ejemplar).where(eq(ejemplar.tituloId, id));
    await tx.delete(titulo).where(eq(titulo.id, id));
    await bitacora(
      tx,
      usuarioId,
      "eliminar",
      "titulo",
      id,
      { ...antes, ejemplares },
      null,
    );
    return { id };
  });
}

export async function agregarEjemplar({
  tituloId,
  ejemplar: entrada,
  confirmar,
  usuarioId,
}: {
  tituloId: string;
  ejemplar: Record<string, unknown>;
  confirmar?: boolean;
  usuarioId: string;
}): Promise<Resultado> {
  const v = validarEjemplares([entrada], () => "");
  if (Object.keys(v.errores).length) return { errores: v.errores };
  const [datos] = v.datos;

  try {
    return await db.transaction(async (tx) => {
      const [t] = await tx
        .select({ id: titulo.id })
        .from(titulo)
        .where(eq(titulo.id, tituloId));
      if (!t) return form("El título no existe.");
      const errores: Errores = {};
      await bloqueosEjemplares(tx, [datos], () => "", errores);
      if (Object.keys(errores).length) return { errores };
      const avisos = await avisosUtm(tx, [datos.numeroUtm]);
      if (avisos.length && !confirmar) return { avisos };

      const [nuevo] = await tx
        .insert(ejemplar)
        .values({ ...datos, tituloId, capturadoPor: usuarioId })
        .returning();
      await bitacora(tx, usuarioId, "crear", "ejemplar", nuevo.id, null, nuevo);
      return { id: nuevo.id };
    });
  } catch (err) {
    return errorUtm(err, [datos.numeroUtm], () => "numeroUtm");
  }
}

const EDITABLES = ["disponible", "no_disponible"];

export async function actualizarEjemplar({
  id,
  ejemplar: entrada,
  estado,
  confirmar,
  usuarioId,
}: {
  id: string;
  ejemplar: Record<string, unknown>;
  estado?: "disponible" | "no_disponible";
  confirmar?: boolean;
  usuarioId: string;
}): Promise<Resultado> {
  const v = validarEjemplares([entrada], () => "");
  if (Object.keys(v.errores).length) return { errores: v.errores };
  const [datos] = v.datos;

  try {
    return await db.transaction(async (tx) => {
      const [antes] = await tx
        .select()
        .from(ejemplar)
        .where(eq(ejemplar.id, id))
        .for("update");
      if (!antes) return form("El ejemplar no existe.");
      if (antes.estado === "baja")
        return form("Un ejemplar dado de baja no se puede editar.");
      const errores: Errores = {};
      if (
        estado &&
        estado !== antes.estado &&
        !EDITABLES.includes(antes.estado)
      )
        errores.estado = "El estado actual no se puede cambiar a mano.";
      await bloqueosEjemplares(tx, [datos], () => "", errores);
      if (Object.keys(errores).length) return { errores };
      const avisos =
        datos.numeroUtm === antes.numeroUtm
          ? []
          : await avisosUtm(tx, [datos.numeroUtm]);
      if (avisos.length && !confirmar) return { avisos };

      const [despues] = await tx
        .update(ejemplar)
        .set({ ...datos, ...(estado && { estado }) })
        .where(eq(ejemplar.id, id))
        .returning();
      await bitacora(tx, usuarioId, "editar", "ejemplar", id, antes, despues);
      return { id };
    });
  } catch (err) {
    return errorUtm(err, [datos.numeroUtm], () => "numeroUtm");
  }
}

export async function darDeBajaEjemplar({
  id,
  motivo,
  usuarioId,
}: {
  id: string;
  motivo: unknown;
  usuarioId: string;
}): Promise<Resultado> {
  const errores: Errores = {};
  const m = texto(motivo, "motivo", errores);
  if (!m)
    return {
      errores: { motivo: errores.motivo ?? "El motivo es obligatorio." },
    };

  return db.transaction(async (tx) => {
    const [antes] = await tx
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.id, id))
      .for("update");
    if (!antes) return form("El ejemplar no existe.");
    if (["baja", "apartado", "prestado", "en_sala"].includes(antes.estado))
      return form(
        antes.estado === "baja"
          ? "El ejemplar ya está dado de baja."
          : "El ejemplar está en uso: no se puede dar de baja.",
      );
    const [vivo] = await tx
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .where(and(eq(prestamoItem.ejemplarId, id), eq(prestamoItem.vivo, true)))
      .limit(1);
    if (vivo) return form("El ejemplar tiene un préstamo vivo.");
    const [despues] = await tx
      .update(ejemplar)
      .set({ estado: "baja", bajaEn: new Date(), motivoBaja: m })
      .where(eq(ejemplar.id, id))
      .returning();
    await bitacora(tx, usuarioId, "baja", "ejemplar", id, antes, despues);
    return { id };
  });
}

// ---------- Lecturas ----------

const esUuid = (v: unknown): v is string => z.uuid().safeParse(v).success;

export async function buscarTitulos({
  q,
  categoriaId,
  pagina,
  porPagina = 50,
}: {
  q?: string;
  categoriaId?: string;
  pagina: number;
  porPagina?: number;
}) {
  const t = q?.trim() ?? "";
  const patron = `%${t.replace(/[\\%_]/g, "\\$&")}%`;
  const isbn = t.replace(/[-\s]/g, "").toUpperCase();
  const donde = and(
    categoriaId && esUuid(categoriaId)
      ? eq(titulo.categoriaId, categoriaId)
      : undefined,
    t
      ? or(
          ilike(titulo.titulo, patron),
          ilike(titulo.autorPrincipal, patron),
          /^\d+$/.test(t) ? eq(titulo.numeroFicha, Number(t)) : undefined,
          exists(
            db
              .select({ x: sql`1` })
              .from(tituloIsbn)
              .where(
                and(
                  eq(tituloIsbn.tituloId, titulo.id),
                  eq(tituloIsbn.isbn, isbn),
                ),
              ),
          ),
          exists(
            db
              .select({ x: sql`1` })
              .from(ejemplar)
              .where(
                and(
                  eq(ejemplar.tituloId, titulo.id),
                  ne(ejemplar.estado, "baja"),
                  eq(ejemplar.numeroUtm, t),
                ),
              ),
          ),
          ilike(titulo.clasificacionLcc, patron.slice(1)),
        )
      : undefined,
  );

  const filas = await db
    .select({
      id: titulo.id,
      numeroFicha: titulo.numeroFicha,
      titulo: titulo.titulo,
      autorPrincipal: titulo.autorPrincipal,
      clasificacionLcc: titulo.clasificacionLcc,
      categoria: schema.categoria.nombre,
      migrado: titulo.migrado,
      disponibles: sql<number>`(select count(*)::int from ${ejemplar} where ${ejemplar.tituloId} = ${titulo.id} and ${ejemplar.estado} = 'disponible')`,
      ejemplares: sql<number>`(select count(*)::int from ${ejemplar} where ${ejemplar.tituloId} = ${titulo.id} and ${ejemplar.estado} <> 'baja')`,
    })
    .from(titulo)
    .innerJoin(schema.categoria, eq(titulo.categoriaId, schema.categoria.id))
    .where(donde)
    .orderBy(desc(titulo.numeroFicha))
    .limit(porPagina)
    .offset((Math.max(1, pagina) - 1) * porPagina);
  const [{ total }] = await db
    .select({ total: count() })
    .from(titulo)
    .where(donde);
  return { filas, total };
}

export async function obtenerTitulo(id: string) {
  if (!esUuid(id)) return undefined;
  const [fila] = await db.select().from(titulo).where(eq(titulo.id, id));
  if (!fila) return undefined;
  const [isbns, materias, ejemplares] = await Promise.all([
    db
      .select({ isbn: tituloIsbn.isbn, nota: tituloIsbn.nota })
      .from(tituloIsbn)
      .where(eq(tituloIsbn.tituloId, id)),
    db
      .select({ materia: tituloMateria.materia })
      .from(tituloMateria)
      .where(eq(tituloMateria.tituloId, id)),
    db
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.tituloId, id))
      .orderBy(ejemplar.creadoEn, ejemplar.numeroUtm),
  ]);
  return {
    ...fila,
    isbns,
    materias: materias.map((m) => m.materia),
    ejemplares,
  };
}

export async function opcionesCatalogo() {
  const valores = await db
    .select()
    .from(schema.catalogoValor)
    .where(eq(schema.catalogoValor.activo, true))
    .orderBy(schema.catalogoValor.orden, schema.catalogoValor.etiqueta);
  const de = (c: string) =>
    valores
      .filter((v) => v.catalogo === c)
      .map((v) => ({ codigo: v.codigo, etiqueta: v.etiqueta }));
  const categorias = await db
    .select({ id: schema.categoria.id, nombre: schema.categoria.nombre })
    .from(schema.categoria)
    .where(eq(schema.categoria.activa, true))
    .orderBy(schema.categoria.orden, schema.categoria.nombre);
  return {
    categorias,
    idiomas: de("idioma"),
    paises: de("pais"),
    carreras: de("carrera"),
    obtenciones: de("obtencion"),
  };
}
