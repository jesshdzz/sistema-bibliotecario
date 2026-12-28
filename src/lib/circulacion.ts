import {
  and,
  count,
  countDistinct,
  desc,
  eq,
  exists,
  inArray,
  isNotNull,
  max,
  ne,
  notExists,
  type SQL,
  sql,
} from "drizzle-orm";
import { unionAll } from "drizzle-orm/pg-core";
import { db, schema } from "@/db";
import {
  fecha,
  MODALIDADES,
  type Modalidad,
  TIPOS_USUARIO,
  uno,
} from "./biblioteca";
import { esFecha, esUuid, leerBusqueda, porLcc } from "./busqueda";
import { sumarDias } from "./calendario";
import { completar, dia, MAS_FRECUENTES, periodo } from "./estadisticas";
import { REGISTRO_INCOMPLETO_DESDE } from "./parametros";
import { fechaLocal } from "./plazos";
import { estadoVisible } from "./prestamos";
import type { TipoUsuario } from "./usuarios";

// ---------- Filtros en la URL y aviso (sin BD) ----------

export type FiltrosPrestamos = {
  desde?: string;
  hasta?: string;
  agrupar: "anio" | "mes";
  modalidad?: Modalidad;
  tipo?: TipoUsuario;
  categoria?: string;
  lcc?: string;
};

export function leerFiltrosPrestamos(
  sp: Record<string, string | string[] | undefined>,
): FiltrosPrestamos {
  const { desde, hasta, categoria, lcc } = leerBusqueda(sp, false);
  const elegido = <T extends string>(nombre: string, valores: object) =>
    (Object.keys(valores) as T[]).find((v) => v === uno(sp[nombre]));
  return {
    desde: esFecha(desde) ? desde : undefined,
    hasta: esFecha(hasta) ? hasta : undefined,
    agrupar: uno(sp.agrupar) === "mes" ? "mes" : "anio",
    modalidad: elegido("modalidad", MODALIDADES),
    tipo: elegido("tipo", TIPOS_USUARIO),
    categoria: categoria && esUuid(categoria) ? categoria : undefined,
    lcc,
  };
}

/** De cuándo a cuándo faltan préstamos, si el periodo toca esas fechas. `completoDesde` es `prestamo.registro_completo_desde`. */
export function huecoRegistro(
  { desde = "", hasta }: Pick<FiltrosPrestamos, "desde" | "hasta">,
  completoDesde: string,
  hoy = fechaLocal(new Date()),
): string | undefined {
  const fin = completoDesde ? sumarDias(completoDesde, -1) : hoy;
  if (
    fin < REGISTRO_INCOMPLETO_DESDE ||
    desde > fin ||
    (hasta && hasta < REGISTRO_INCOMPLETO_DESDE)
  )
    return undefined;
  const anio = REGISTRO_INCOMPLETO_DESDE.slice(0, 4);
  return completoDesde
    ? `entre ${anio} y el ${fecha(`${completoDesde}T12:00Z`)}`
    : `de ${anio} a hoy`;
}

/** Antes de octubre de 2004 no hay registro: «nunca» diría de más. */
export const textoUltimo = (ultimo: Date | null) =>
  ultimo ? fecha(ultimo.toISOString()) : "Ninguno desde 2004";

// ---------- Consultas (BD) ----------

const { titulo, ejemplar, prestamo, prestamoItem, prestamoHeredado } = schema;

/**
 * Un libro prestado por fila, de este sistema y del anterior: la única unión de las dos tablas.
 * Va como subconsulta, nunca en un `with`: PostgreSQL lo guardaría aparte y lo recorrería completo por cada título.
 */
const librosPrestados = () =>
  unionAll(
    db
      .select({
        tituloId: prestamoHeredado.tituloId,
        modalidad: prestamoHeredado.modalidad,
        tipo: prestamoHeredado.tipoUsuario,
        prestadoEn: prestamoHeredado.prestadoEn,
        heredado: sql<boolean>`true`.as("heredado"),
        /** Nulo si no se ha devuelto; el sistema anterior no guardaba el vencimiento. */
        aTiempo: sql<boolean | null>`null::boolean`.as("a_tiempo"),
        vencido: sql<boolean>`false`.as("vencido"),
      })
      .from(prestamoHeredado),
    db
      .select({
        tituloId: ejemplar.tituloId,
        modalidad: prestamo.modalidad,
        tipo: prestamo.tipoUsuario,
        prestadoEn: sql<Date>`${prestamo.activadoEn}`,
        heredado: sql<boolean>`false`,
        aTiempo: sql<
          boolean | null
        >`${prestamoItem.devueltoEn} <= ${prestamo.venceEn}`,
        vencido: sql<boolean>`${prestamoItem.devueltoEn} is null and ${estadoVisible()} = 'vencido'`,
      })
      .from(prestamoItem)
      .innerJoin(prestamo, eq(prestamoItem.prestamoId, prestamo.id))
      .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
      // Una solicitud que no se entregó no es un préstamo.
      .where(isNotNull(prestamo.activadoEn)),
  ).as("libro_prestado");
type Prestados = ReturnType<typeof librosPrestados>;

const delPrestamo = (p: Prestados, f: FiltrosPrestamos) =>
  and(
    f.desde ? sql`${dia(p.prestadoEn)} >= ${f.desde}::date` : undefined,
    f.hasta ? sql`${dia(p.prestadoEn)} <= ${f.hasta}::date` : undefined,
    f.modalidad ? eq(p.modalidad, f.modalidad) : undefined,
    f.tipo ? eq(p.tipo, f.tipo) : undefined,
  );
const delTitulo = (f: FiltrosPrestamos) =>
  and(
    f.categoria ? eq(titulo.categoriaId, f.categoria) : undefined,
    f.lcc ? porLcc(f.lcc) : undefined,
  );

const cuantos = (condicion: SQL.Aliased<boolean | null>) =>
  sql<number>`count(*) filter (where ${condicion})::int`;

export async function estadisticasPrestamos(f: FiltrosPrestamos) {
  const p = librosPrestados();
  const donde = and(delPrestamo(p, f), delTitulo(f));
  const agrupar = async <T>(clave: SQL<T>) => {
    const filas = await db
      .select({ clave, total: count() })
      .from(p)
      .innerJoin(titulo, eq(titulo.id, p.tituloId))
      .where(donde)
      .groupBy(sql`1`)
      .orderBy(sql`2 desc, 1`);
    // «Sin dato» va al final aunque sea lo que más hay.
    return [
      ...filas.filter((x) => x.clave !== null),
      ...filas.filter((x) => x.clave === null),
    ];
  };

  const [[sumas], serie, modalidad, tipo, categoria, masPrestados] =
    await Promise.all([
      db
        .select({
          total: count(),
          heredados: cuantos(p.heredado),
          titulos: countDistinct(titulo.id),
          devueltos: count(p.aTiempo),
          aTiempo: cuantos(p.aTiempo),
          vencidos: cuantos(p.vencido),
        })
        .from(p)
        .innerJoin(titulo, eq(titulo.id, p.tituloId))
        .where(donde),
      agrupar(periodo(dia(p.prestadoEn), f.agrupar)),
      agrupar(sql<Modalidad | null>`${p.modalidad}`),
      agrupar(sql<TipoUsuario | null>`${p.tipo}`),
      agrupar(sql<string>`${titulo.categoriaId}`),
      db
        .select({
          id: titulo.id,
          titulo: titulo.titulo,
          autor: titulo.autorPrincipal,
          total: count(),
        })
        .from(p)
        .innerJoin(titulo, eq(titulo.id, p.tituloId))
        .where(donde)
        .groupBy(titulo.id)
        .orderBy(desc(count()), titulo.titulo)
        .limit(MAS_FRECUENTES),
    ]);
  return {
    ...sumas,
    serie: completar(serie),
    modalidad,
    tipo,
    categoria,
    masPrestados,
  };
}

export const TITULOS_POR_PAGINA = 50;

/** Títulos con ejemplares vigentes que no se prestaron en el periodo, en el orden del estante. */
export async function titulosSinPrestamos(f: FiltrosPrestamos, pagina: number) {
  const p = librosPrestados();
  const donde = and(
    delTitulo(f),
    f.hasta ? sql`${dia(titulo.creadoEn)} <= ${f.hasta}::date` : undefined,
    exists(
      db
        .select({ x: sql`1` })
        .from(ejemplar)
        .where(
          and(eq(ejemplar.tituloId, titulo.id), ne(ejemplar.estado, "baja")),
        ),
    ),
    notExists(
      db
        .select({ x: sql`1` })
        .from(p)
        .where(and(eq(p.tituloId, titulo.id), delPrestamo(p, f))),
    ),
  );
  const [total, titulos] = await Promise.all([
    db.$count(titulo, donde),
    db
      .select({
        id: titulo.id,
        numeroFicha: titulo.numeroFicha,
        clasificacionLcc: titulo.clasificacionLcc,
        titulo: titulo.titulo,
        autor: titulo.autorPrincipal,
        creadoEn: titulo.creadoEn,
      })
      .from(titulo)
      .where(donde)
      .orderBy(
        sql`${titulo.clasificacionLccOrden} collate "C" asc nulls last`,
        titulo.numeroFicha,
      )
      .limit(TITULOS_POR_PAGINA)
      .offset((pagina - 1) * TITULOS_POR_PAGINA),
  ]);
  const ultimos = titulos.length
    ? await db
        .select({ id: p.tituloId, ultimo: max(p.prestadoEn) })
        .from(p)
        .where(
          inArray(
            p.tituloId,
            titulos.map((t) => t.id),
          ),
        )
        .groupBy(p.tituloId)
    : [];
  return {
    total,
    filas: titulos.map((t) => ({
      ...t,
      ultimo: ultimos.find((u) => u.id === t.id)?.ultimo ?? null,
    })),
  };
}

export async function prestamosDelTitulo(id: string) {
  const p = librosPrestados();
  const [resumen] = await db
    .select({
      total: count(),
      heredados: cuantos(p.heredado),
      ultimo: max(p.prestadoEn),
    })
    .from(p)
    .where(eq(p.tituloId, id));
  return resumen;
}
