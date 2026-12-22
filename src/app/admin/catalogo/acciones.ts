"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rutaPropia } from "@/lib/biblioteca";
import * as catalogo from "@/lib/catalogo";
import { exigir } from "@/lib/sesion";

export type EstadoAccion =
  | {
      errores?: Record<string, string>;
      avisos?: { texto: string; href?: string }[];
      mensaje?: string;
      /** Valor con el que se confirman los avisos; «1» si falta. */
      confirmar?: string;
    }
  | undefined;

const ID_INVALIDO = { errores: { form: "Identificador no válido." } };
const esUuid = (v: unknown): v is string => z.uuid().safeParse(v).success;

function ficha(f: FormData) {
  return {
    ...Object.fromEntries(f),
    esTesis: f.has("esTesis"),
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
const confirmado = (f: FormData) => f.get("confirmar") === "1";

function revalidarTitulo(tituloId: string) {
  revalidatePath(`/admin/catalogo/${tituloId}`);
  revalidatePath("/catalogo");
}

export async function crearTitulo(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("catalogo");
  const r = await catalogo.crearTitulo({
    ficha: ficha(f),
    ejemplares: ejemplares(f),
    confirmar: confirmado(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return r;
  revalidatePath("/admin/catalogo");
  revalidatePath("/catalogo");
  redirect("/admin/catalogo?aviso=guardado");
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
    confirmar: texto(f, "confirmar"),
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
    confirmar: confirmado(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return r;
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
    confirmar: confirmado(f),
    usuarioId: usuario.id,
  });
  if (!("id" in r)) return r;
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
