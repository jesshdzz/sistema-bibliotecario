import {
  and,
  count,
  countDistinct,
  eq,
  isNotNull,
  ne,
  notExists,
  type SQL,
  sql,
} from "drizzle-orm";
import { type AnyPgColumn, alias } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import { estadoEjemplar } from "@/db/schema";
import { type EstadoEjemplar, uno } from "./biblioteca";
import { ANIO, esFecha, esUuid, leerBusqueda, porLcc } from "./busqueda";
import { estadoEjemplarVisible } from "./prestamos";

// ---------- Filtros en la URL (sin BD) ----------

export const VISTAS = {
  altas: "Altas",
  categoria: "Categoría",
  clase: "Clasificación",
  decada: "Década de publicación",
  temas: "Temas",
  estado: "Estado",
  bajas: "Motivos de baja",
};
export type Vista = keyof typeof VISTAS;

export type Filtros = {
  contar: "titulos" | "ejemplares";
  agrupar: "anio" | "mes";
  categoria?: string;
  lcc?: string;
  capturaDesde?: string;
  capturaHasta?: string;
  estado?: EstadoEjemplar;
  ver: Vista[];
};

/** `personal`: los motivos de baja son texto libre y pueden nombrar a alguien, así que el rol consulta no los ve (RF-40). */
export function leerFiltros(
  sp: Record<string, string | string[] | undefined>,
  personal: boolean,
): Filtros {
  const { categoria, lcc, capturaDesde, capturaHasta } = leerBusqueda(sp, true);
  const vistas = (Object.keys(VISTAS) as Vista[]).filter(
    (v) => personal || v !== "bajas",
  );
  const elegidas = vistas.filter((v) => [sp.ver].flat().includes(v));
  return {
    contar: uno(sp.contar) === "ejemplares" ? "ejemplares" : "titulos",
    agrupar: uno(sp.agrupar) === "mes" ? "mes" : "anio",
    categoria: categoria && esUuid(categoria) ? categoria : undefined,
    lcc,
    capturaDesde: esFecha(capturaDesde) ? capturaDesde : undefined,
    capturaHasta: esFecha(capturaHasta) ? capturaHasta : undefined,
    estado: estadoEjemplar.enumValues.find((e) => e === uno(sp.estado)),
    ver: elegidas.length ? elegidas : vistas,
  };
}

/** Serie continua: un periodo sin datos cuenta cero en vez de desaparecer del eje. */
export function completar(filas: { clave: number | null; total: number }[]) {
  const totales = new Map(filas.map((f) => [f.clave, f.total]));
  const claves = filas.flatMap((f) => f.clave ?? []);
  if (!claves.length) return [];
  const primera = Math.min(...claves);
  return Array.from({ length: Math.max(...claves) - primera + 1 }, (_, i) => ({
    clave: primera + i,
    total: totales.get(primera + i) ?? 0,
  }));
}

// ---------- Consultas (BD) ----------

const { titulo, tituloMateria, ejemplar } = schema;

export const MAS_FRECUENTES = 10;

/** El día en la biblioteca, no en UTC. */
export const dia = (columna: AnyPgColumn) =>
  sql`(${columna} at time zone 'America/Mexico_City')::date`;

/** Clave numérica del año o del mes, para `completar`: el mes es año × 12 + mes, desde cero. */
export function periodo(fecha: SQL, agrupar: Filtros["agrupar"]) {
  const anio = sql`extract(year from ${fecha})`;
  return agrupar === "mes"
    ? sql<number>`(${anio} * 12 + extract(month from ${fecha}) - 1)::int`
    : sql<number>`${anio}::int`;
}

const captura = (contar: Filtros["contar"]) =>
  contar === "ejemplares" ? ejemplar.creadoEn : titulo.creadoEn;

/** Títulos o ejemplares por cada valor de `clave`, de mayor a menor. */
function agrupar<T>(
  f: Filtros,
  clave: SQL<T>,
  {
    contar = f.contar,
    fecha = captura(contar),
    // Sin elegir un estado, los ejemplares dados de baja no son parte del acervo.
    copias = f.estado ? undefined : ne(ejemplar.estado, "baja"),
  }: { contar?: Filtros["contar"]; fecha?: AnyPgColumn; copias?: SQL } = {},
) {
  const ejemplares = contar === "ejemplares";
  return db
    .select({
      clave,
      total: ejemplares ? count(ejemplar.id) : countDistinct(titulo.id),
    })
    .from(titulo)
    .leftJoin(ejemplar, eq(ejemplar.tituloId, titulo.id))
    .where(
      and(
        f.categoria ? eq(titulo.categoriaId, f.categoria) : undefined,
        f.lcc ? porLcc(f.lcc) : undefined,
        f.capturaDesde
          ? sql`${dia(fecha)} >= ${f.capturaDesde}::date`
          : undefined,
        f.capturaHasta
          ? sql`${dia(fecha)} <= ${f.capturaHasta}::date`
          : undefined,
        f.estado ? eq(estadoEjemplarVisible(), f.estado) : undefined,
        ejemplares ? copias : undefined,
      ),
    )
    .groupBy(sql`1`)
    .orderBy(sql`2 desc, 1`)
    .$dynamic();
}

export async function estadisticasAcervo(f: Filtros) {
  const si = <T>(vista: Vista, consulta: PromiseLike<T[]>) =>
    // Una consulta de Drizzle no se ejecuta hasta esperarla.
    f.ver.includes(vista) ? consulta : [];
  const conBajas = isNotNull(ejemplar.id);
  const vigente = alias(ejemplar, "vigente");

  const [
    titulos,
    ejemplares,
    sinEjemplares,
    altas,
    clase,
    decada,
    temas,
    estado,
    bajas,
  ] = await Promise.all([
    agrupar(f, sql<string>`${titulo.categoriaId}`, { contar: "titulos" }),
    agrupar(f, sql<string>`${titulo.categoriaId}`, { contar: "ejemplares" }),
    agrupar(
      f,
      sql<boolean>`${notExists(
        db
          .select({ x: sql`1` })
          .from(vigente)
          .where(
            and(eq(vigente.tituloId, titulo.id), ne(vigente.estado, "baja")),
          ),
      )}`,
      { contar: "titulos" },
    ),
    si(
      "altas",
      agrupar(
        f,
        periodo(dia(captura(f.contar)), f.agrupar),
        // Un ejemplar que ya se dio de baja también fue un alta.
        { copias: conBajas },
      ),
    ),
    si(
      "clase",
      // Las clases I, O, W, X e Y no existen en LCC. «I QA76» lleva un prefijo local: tampoco es clase I.
      agrupar(
        f,
        sql<
          string | null
        >`substring(${titulo.clasificacionLccOrden} from '^([A-HJ-NP-VZ])[A-Z]{0,2} *[0-9]')`,
      ),
    ),
    si("decada", agrupar(f, sql<number | null>`${ANIO} / 10`)),
    si(
      "temas",
      agrupar(f, sql<string>`${tituloMateria.materia}`)
        .innerJoin(tituloMateria, eq(tituloMateria.tituloId, titulo.id))
        .limit(MAS_FRECUENTES),
    ),
    si(
      "estado",
      agrupar(f, estadoEjemplarVisible(), {
        contar: "ejemplares",
        copias: conBajas,
      }),
    ),
    si(
      "bajas",
      agrupar(f, sql<string>`${ejemplar.motivoBaja}`, {
        contar: "ejemplares",
        fecha: ejemplar.bajaEn,
        copias: eq(ejemplar.estado, "baja"),
      }).limit(MAS_FRECUENTES),
    ),
  ]);

  const suma = (filas: { total: number }[]) =>
    filas.reduce((s, x) => s + x.total, 0);
  return {
    titulos: suma(titulos),
    ejemplares: suma(ejemplares),
    sinEjemplares: sinEjemplares.find((x) => x.clave)?.total ?? 0,
    altas: completar(altas),
    categoria: f.contar === "ejemplares" ? ejemplares : titulos,
    clase,
    decada: completar(decada),
    sinDecada: decada.find((x) => x.clave === null)?.total ?? 0,
    temas,
    estado,
    bajas,
  };
}
