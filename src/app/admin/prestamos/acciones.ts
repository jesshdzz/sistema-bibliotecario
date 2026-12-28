"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import { MODALIDADES, type Modalidad } from "@/lib/biblioteca";
import * as prestamos from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import * as sugerencias from "@/lib/sugerencias";

const NO_VALIDO = {
  errores: {
    form: "Datos no válidos. Recarga la página y vuelve a intentarlo.",
  },
};

const ENTREGA = z.object({
  personaId: z.string().min(1),
  modalidad: z.enum(Object.keys(MODALIDADES) as Modalidad[]),
  ejemplares: z.array(z.uuid()),
});
/** Una solicitud y qué pasó con los ejemplares apartados que no se escanearon. */
const SOLICITUD = z.object({
  prestamoId: z.uuid(),
  noLleva: z.array(z.uuid()),
  noEncontrados: z.array(z.uuid()),
});
const leerSolicitud = (f: FormData) =>
  SOLICITUD.safeParse({
    prestamoId: f.get("solicitud"),
    noLleva: f.getAll("no_lleva"),
    noEncontrados: f.getAll("no_encontrado"),
  });
const DEVOLUCION = z.object({
  prestamoId: z.uuid(),
  items: z.array(
    z.object({
      id: z.uuid(),
      condicion: z.enum(["bueno", "danado"]),
      nota: z.string().optional(),
    }),
  ),
});

function listo(ruta: string): never {
  revalidatePath("/", "layout");
  redirect(ruta);
}

function alDia(r: { errores: Record<string, string> }) {
  if (r.errores.form) refresh();
  return r;
}

const loEscrito = (q: unknown) => String(q).slice(0, 200);

export async function sugerirPersonas(q: string) {
  await exigir("personal");
  return sugerencias.sugerirPersonas(loEscrito(q));
}

export async function sugerirLibros(q: string) {
  await exigir("personal");
  return sugerencias.sugerirLibros(loEscrito(q));
}

export async function entregar(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("personal");
  const datos = ENTREGA.safeParse({
    personaId: f.get("usuario"),
    modalidad: f.get("modalidad"),
    ejemplares: f.getAll("ejemplar"),
  });
  const solicitud = f.has("solicitud") ? leerSolicitud(f) : undefined;
  if (!datos.success || solicitud?.success === false) return NO_VALIDO;
  const r = await prestamos.entregar({
    ...datos.data,
    ...(solicitud && { apartado: solicitud.data }),
    fechaSenalada: String(f.get("fecha") ?? "") || undefined,
    credencialRetenida: f.has("credencial"),
    usuarioId: usuario.id,
  });
  if ("errores" in r) return alDia(r);
  const p = new URLSearchParams({ entregado: String(r.folio) });
  for (const id of solicitud?.data.noEncontrados ?? []) p.append("perdido", id);
  listo(`/admin/prestamos/nuevo?${p}`);
}

/** Cuando la persona no se lleva nada de lo que apartó. */
export async function cancelarSolicitud(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("personal");
  const datos = leerSolicitud(f);
  if (!datos.success) return NO_VALIDO;
  const { prestamoId, noEncontrados } = datos.data;
  const r = await prestamos.cancelar({
    prestamoId,
    noEncontrados,
    usuarioId: usuario.id,
  });
  if ("errores" in r) return alDia(r);
  listo(`/admin/prestamos/nuevo?cancelada=${r.folio}`);
}

export async function devolver(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("personal");
  const datos = DEVOLUCION.safeParse({
    prestamoId: f.get("prestamo"),
    items: f.getAll("item").map((id) => ({
      id,
      condicion: f.get(`items.${id}.condicion`),
      nota: f.get(`items.${id}.nota`) ?? undefined,
    })),
  });
  if (!datos.success) return NO_VALIDO;
  const r = await prestamos.devolver({
    ...datos.data,
    credencialEntregada: f.has("credencial"),
    usuarioId: usuario.id,
  });
  if ("errores" in r) return alDia(r);
  listo(`/admin/devoluciones?aviso=${r.folio}`);
}

export async function entregarCredencial(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("personal");
  const prestamoId = z.uuid().safeParse(f.get("prestamo"));
  if (!prestamoId.success) return NO_VALIDO;
  const r = await prestamos.marcarCredencialEntregada({
    prestamoId: prestamoId.data,
    usuarioId: usuario.id,
  });
  if ("errores" in r) return r;
  const persona = encodeURIComponent(String(f.get("usuario") ?? ""));
  listo(`/admin/usuarios/${persona}?aviso=credencial_entregada`);
}
