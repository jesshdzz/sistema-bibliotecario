import { and, asc, eq, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { getParametro } from "./parametros";
import type { Carreras } from "./registro";

/** Carreras activas, y `actual` aunque se haya desactivado: quien ya la tiene la conserva. */
export async function getCarreras(actual?: string | null): Promise<Carreras> {
  const { por_defecto, por_carrera } = await getParametro(
    "registro.semestre_max",
  );
  const filas = await db
    .select({
      codigo: schema.catalogoValor.codigo,
      etiqueta: schema.catalogoValor.etiqueta,
    })
    .from(schema.catalogoValor)
    .where(
      and(
        eq(schema.catalogoValor.catalogo, "carrera"),
        or(
          eq(schema.catalogoValor.activo, true),
          actual ? eq(schema.catalogoValor.codigo, actual) : undefined,
        ),
      ),
    )
    .orderBy(
      asc(schema.catalogoValor.orden),
      asc(schema.catalogoValor.etiqueta),
    );
  return Object.fromEntries(
    filas.map((f) => [
      f.codigo,
      {
        etiqueta: f.etiqueta,
        semestreMax: por_carrera[f.codigo] ?? por_defecto,
      },
    ]),
  );
}
