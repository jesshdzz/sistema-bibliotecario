"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MAX_EJEMPLARES, rutaPropia } from "@/lib/biblioteca";
import * as catalogo from "@/lib/catalogo";
import { buscarPorIsbn } from "@/lib/open-library";
import { exigir } from "@/lib/sesion";

export type EstadoAccion =
  | {
      errores?: Record<string, string>;
      avisos?: catalogo.Aviso[];
      mensaje?: string;
    }
  | undefined;

const ID_INVALIDO = { errores: { form: "Identificador no válido." } };
const esUuid = (v: unknown): v is string => z.uuid().safeParse(v).success;

function ficha(f: FormData) {
  return {
    ...Object.fromEntries(f),
    isbns: f.getAll("isbn").map((isbn, i) => ({
      isbn,
      nota: f.getAll("isbnNota")[i],
    })),
    materias: f.getAll("materia"),
  };
}

function ejemplares(f: FormData) {
  return f.getAll("numeroUtm").map((numeroUtm, i) => ({
    numeroUtm,
    volumen: f.getAll("volumen")[i],
    copia: f.getAll("copia")[i],
    obtencion: f.getAll("obtencion")[i],
  }));
}

const texto = (f: FormData, campo: string) => String(f.get(campo) ?? "");
const confirmados = (f: FormData) => f.getAll("confirmar").map(String);

/** Si un número ya estaba ocupado, trae la lista al día: si no, lo seguiría ofreciendo. */
function rechazo(r: Exclude<catalogo.Resultado, { id: string }>) {
  if (
    "errores" in r &&
    Object.keys(r.errores).some((c) => /numero(Ficha|Utm)$/.test(c))
  )
    refresh();
  return r;
}

function revalidarTitulo(tituloId: string) {
  revalidatePath(`/admin/catalogo/${tituloId}`);
  revalidatePath("/catalogo");
}

export async function buscarIsbn(isbn: string) {
  await exigir("catalogo");
  return buscarPorIsbn(String(isbn));
}

export async function revisarNumeros(
  tipo: "ficha" | "utm",
  valores: string[],
  ejemplarId?: string,
) {
  await exigir("catalogo");
  const lista = valores.slice(0, MAX_EJEMPLARES).map(String);
  return tipo === "ficha"
    ? [await catalogo.revisarFicha(lista[0])]
    : catalogo.revisarUtms(lista, esUuid(ejemplarId) ? ejemplarId : undefined);
}

export async function crearTitulo(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("catalogo");
  const r = await catalogo.crearTitulo({
    ficha: ficha(f),
    ejemplares: ejemplares(f),
    confirmar: confirmados(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return rechazo(r);
  revalidatePath("/admin/catalogo");
  revalidatePath("/catalogo");
  // Dentro de `aviso` y no como `ficha=`, que es un filtro de la búsqueda.
  redirect(`/admin/catalogo?aviso=ficha_${r.ficha}`);
}

export async function actualizarTitulo(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const id = f.get("id");
  if (!esUuid(id)) return ID_INVALIDO;
  const r = await catalogo.actualizarTitulo({
    id,
    ficha: ficha(f),
    version: texto(f, "version"),
    confirmar: confirmados(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return r;
  revalidatePath("/admin/catalogo");
  revalidatePath("/catalogo");
  const volver = rutaPropia(texto(f, "volver"), "/admin/catalogo");
  redirect(`${volver}${volver.includes("?") ? "&" : "?"}aviso=guardado`);
}

export async function eliminarTitulo(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("catalogo");
  const id = f.get("id");
  if (!esUuid(id)) return ID_INVALIDO;
  const r = await catalogo.eliminarTitulo({ id, usuarioId: usuario.id });
  if (!("id" in r)) return r;
  revalidatePath("/admin/catalogo");
  revalidatePath("/catalogo");
  redirect("/admin/catalogo?aviso=eliminado");
}

export async function agregarEjemplar(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("catalogo");
  const tituloId = f.get("tituloId");
  if (!esUuid(tituloId)) return ID_INVALIDO;
  const r = await catalogo.agregarEjemplar({
    tituloId,
    ejemplar: ejemplares(f)[0] ?? {},
    confirmar: confirmados(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return rechazo(r);
  revalidarTitulo(tituloId);
  return { mensaje: "Ejemplar agregado." };
}

export async function actualizarEjemplar(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const id = f.get("id");
  const tituloId = f.get("tituloId");
  if (!esUuid(id) || !esUuid(tituloId)) return ID_INVALIDO;
  const estado = z
    .enum(["disponible", "no_disponible"])
    .optional()
    .safeParse(f.get("estado") || undefined);
  if (!estado.success) return { errores: { estado: "Estado no válido." } };
  const r = await catalogo.actualizarEjemplar({
    id,
    ejemplar: ejemplares(f)[0] ?? {},
    estado: estado.data,
    confirmar: confirmados(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return rechazo(r);
  revalidarTitulo(tituloId);
  redirect(`/admin/catalogo/${tituloId}?aviso=ejemplar_actualizado`);
}

export async function darDeBajaEjemplar(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("catalogo");
  const id = f.get("id");
  const tituloId = f.get("tituloId");
  if (!esUuid(id) || !esUuid(tituloId)) return ID_INVALIDO;
  const r = await catalogo.darDeBajaEjemplar({
    id,
    motivo: f.get("motivo"),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return r;
  revalidarTitulo(tituloId);
  redirect(`/admin/catalogo/${tituloId}?aviso=ejemplar_baja`);
}
