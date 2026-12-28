import { and, asc, eq, inArray, like, ne, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { type EstadoEjemplar, leerFolio } from "./biblioteca";
import { buscarTitulos } from "./busqueda";
import { getCarreras } from "./carreras";
import { leerCredencial, leerUtm, textoBuscado } from "./formatos";
import { fechaLocal } from "./plazos";
import {
  estadoEjemplarVisible,
  librosPorUtm,
  listarPrestamos,
} from "./prestamos";
import { buscarUsuarios, resumenUsuario } from "./usuarios";

const { categoria, ejemplar, titulo } = schema;

export type PersonaSugerida = {
  id: string;
  nombre: string;
  correo: string;
  /** Matrícula o número de trabajador. */
  numero: string;
  detalle: string;
  aviso?: { tono: "error" | "warning" | "info"; texto: string };
};
export type SolicitudSugerida = {
  folio: number;
  usuarioId: string;
  nombre: string;
  /** Cuántos. */
  libros: number;
  limiteRecogida: string;
};
export type Personas = {
  personas: PersonaSugerida[];
  /** La que está por recoger con ese folio, que va completo. */
  solicitudes: SolicitudSugerida[];
  /** Personas y solicitudes. */
  total: number;
  /** Id de la persona, si no hay duda de quién es. */
  unica?: string;
  libro?: string;
  /** Hoy se canceló una solicitud con ese folio. */
  cancelada: boolean;
};

const MAX_PERSONAS = 8;
const esNumero = (q: string) => /^\d+$/.test(q);

export async function sugerirPersonas(texto: string): Promise<Personas> {
  const q = leerCredencial(texto) ?? textoBuscado(texto);
  if (!q) return { personas: [], solicitudes: [], total: 0, cancelada: false };
  const folio = leerFolio(q);
  const [{ filas, total }, carreras, conFolio] = await Promise.all([
    buscarUsuarios({
      q,
      pendientes: false,
      pagina: 1,
      porPagina: MAX_PERSONAS,
    }),
    getCarreras(),
    folio === undefined ? undefined : listarPrestamos({ folio }),
  ]);
  const [suya] = conFolio?.filas ?? [];
  const solicitudes =
    suya?.estado === "pre_prestamo" && suya.limiteRecogida
      ? [
          {
            folio: suya.folio,
            usuarioId: suya.usuario.id,
            nombre: suya.usuario.nombre,
            libros: suya.titulos.length,
            limiteRecogida: suya.limiteRecogida,
          },
        ]
      : [];
  const exactas = filas.filter(
    (u) => u.matricula === q || u.numeroTrabajador === q,
  );
  const [unica, otra] = [
    ...solicitudes.map((s) => s.usuarioId),
    ...(esNumero(q) ? exactas : filas).map((u) => u.id),
  ];
  const [libro] = esNumero(q) && !unica ? await librosPorUtm([leerUtm(q)]) : [];
  return {
    total: total + solicitudes.length,
    unica: otra ? undefined : unica,
    libro: libro?.titulo,
    cancelada:
      suya?.estado === "cancelado" &&
      !!suya.devueltoEn &&
      fechaLocal(new Date(suya.devueltoEn)) === fechaLocal(new Date()),
    solicitudes,
    personas: filas.map((u) => ({
      id: u.id,
      nombre: u.nombre,
      correo: u.correo,
      numero: u.matricula ?? u.numeroTrabajador ?? "",
      detalle: resumenUsuario(
        { ...u, matricula: null, numeroTrabajador: null },
        carreras,
        u.tipoSolicitado,
      ),
      aviso: u.prestamo
        ? u.prestamo.estado === "pre_prestamo"
          ? { tono: "info", texto: "Tiene una solicitud" }
          : { tono: "error", texto: "Ya tiene un préstamo" }
        : u.tipoSolicitado !== u.tipoUsuario
          ? { tono: "warning", texto: "Sin validar" }
          : undefined,
    })),
  };
}

export type TituloSugerido = {
  id: string;
  titulo: string;
  autor: string | null;
  signatura: string | null;
  soloSala: boolean;
  ejemplares: { numeroUtm: string; motivo?: string }[];
};
export type Libros = { titulos: TituloSugerido[]; hayMas: boolean };

const MAX_TITULOS = 6;
const MOTIVO: Record<EstadoEjemplar, string | undefined> = {
  disponible: undefined,
  apartado: "apartado",
  prestado: "prestado",
  en_sala: "en sala",
  no_disponible: "en revisión",
  baja: "de baja",
};

/** Un número es el de la etiqueta, desde el principio; lo demás se busca como en el catálogo. */
export async function sugerirLibros(texto: string): Promise<Libros> {
  const q = textoBuscado(texto);
  const utm = esNumero(q) ? leerUtm(q) : undefined;
  if (!q || utm === "") return { titulos: [], hayMas: false };
  const encontrados = utm
    ? undefined
    : await buscarTitulos({ q, interno: false, pagina: 1 }, MAX_TITULOS);
  const ids = encontrados?.filas.map((t) => t.id);
  const copias = await db
    .select({
      id: titulo.id,
      titulo: titulo.titulo,
      autor: titulo.autorPrincipal,
      signatura: titulo.clasificacionLcc,
      soloSala: sql<boolean>`not ${categoria.permiteDomicilio}`,
      numeroUtm: ejemplar.numeroUtm,
      estado: estadoEjemplarVisible(),
    })
    .from(ejemplar)
    .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
    .innerJoin(categoria, eq(titulo.categoriaId, categoria.id))
    .where(
      and(
        ne(ejemplar.estado, "baja"),
        ids ? inArray(titulo.id, ids) : like(ejemplar.numeroUtm, `${utm}%`),
      ),
    )
    .orderBy(sql`length(${ejemplar.numeroUtm})`, asc(ejemplar.numeroUtm))
    .limit(ids ? 1000 : MAX_TITULOS + 1);
  const vistas = ids ? copias : copias.slice(0, MAX_TITULOS);
  const titulos = new Map<string, TituloSugerido>();
  for (const { numeroUtm, estado, ...t } of vistas) {
    const suyo = titulos.get(t.id) ?? { ...t, ejemplares: [] };
    suyo.ejemplares.push({ numeroUtm, motivo: MOTIVO[estado] });
    titulos.set(t.id, suyo);
  }
  return {
    titulos: ids
      ? ids.flatMap((id) => titulos.get(id) ?? [])
      : [...titulos.values()],
    hayMas: encontrados
      ? encontrados.total > MAX_TITULOS
      : copias.length > MAX_TITULOS,
  };
}
