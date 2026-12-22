import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { CAMPOS_EXIGIBLES } from "./parametros";

/** Campos que se muestran, en orden. Los demás (claves, fechas automáticas) no son cambios de una persona. */
const ETIQUETAS: Record<string, string> = {
  titulo: "Título",
  categoriaId: "Categoría",
  ...CAMPOS_EXIGIBLES,
  esTesis: "Es tesis",
  carrera: "Carrera",
  notasTesis: "Notas de tesis",
  numeroUtm: "Número UTM",
  volumen: "Tomo o volumen",
  copia: "Copia",
  obtencion: "Obtención",
  estado: "Estado",
};

/** Nombre de cada código, por campo: `{ idioma: { espanol: "Español" } }`. */
export type Nombres = Record<string, Record<string, string>>;

// shortcut: un valor largo se recorta en pantalla; completo está en la tabla `bitacora`.
const LARGO = 200;

function comoTexto(valor: unknown, nombres?: Record<string, string>): string {
  if (valor == null) return "";
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  // ISBN y temas: la base no garantiza su orden.
  if (Array.isArray(valor))
    return valor
      .map((v) =>
        typeof v === "object" ? v.isbn + (v.nota ? ` (${v.nota})` : "") : v,
      )
      .sort()
      .join("; ");
  return nombres?.[String(valor)] ?? String(valor);
}

const recortar = (t: string) =>
  t.length > LARGO ? `${t.slice(0, LARGO)}…` : t;

/** Campos distintos entre las dos versiones que guarda la bitácora. */
export function cambios(antes: object, despues: object, nombres: Nombres) {
  return Object.entries(ETIQUETAS).flatMap(([campo, etiqueta]) => {
    const [a, d] = [antes, despues].map((v) =>
      comoTexto((v as Record<string, unknown>)[campo], nombres[campo]),
    );
    return a === d
      ? []
      : [{ etiqueta, antes: recortar(a), despues: recortar(d) }];
  });
}

// shortcut: solo los cambios más recientes; paginar si un título llega a tener más.
export const MAX_HISTORIAL = 50;

/** Cambios del título y de sus ejemplares, del más reciente al más antiguo (RF-15). */
export function historialTitulo(id: string) {
  const { bitacora, ejemplar, user } = schema;
  return db
    .select({
      id: bitacora.id,
      accion: bitacora.accion,
      entidad: bitacora.entidad,
      antes: bitacora.antes,
      despues: bitacora.despues,
      creadoEn: bitacora.creadoEn,
      quien: user.name,
    })
    .from(bitacora)
    .leftJoin(user, eq(bitacora.usuarioId, user.id))
    .where(
      or(
        and(eq(bitacora.entidad, "titulo"), eq(bitacora.entidadId, id)),
        and(
          eq(bitacora.entidad, "ejemplar"),
          inArray(
            bitacora.entidadId,
            db
              .select({ id: sql<string>`${ejemplar.id}::text` })
              .from(ejemplar)
              .where(eq(ejemplar.tituloId, id)),
          ),
        ),
      ),
    )
    .orderBy(desc(bitacora.creadoEn))
    .limit(MAX_HISTORIAL);
}
