"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import * as configuracion from "@/lib/configuracion";
import { cambiosFormulario, GRUPOS, type Grupo } from "@/lib/parametros";
import { exigir } from "@/lib/sesion";

const noValido = (que: string) => ({ errores: { form: `${que} no válido.` } });
const idOpcional = z.uuid().optional();
const catalogos = z.enum(
  Object.values(configuracion.CATALOGOS).map((c) => c.catalogo),
);

// Con `mensaje` el formulario se reinicia a los valores recién guardados (revalidatePath los trae).
function listo(mensaje: string): EstadoAccion {
  revalidatePath("/admin/configuracion", "layout");
  return { mensaje };
}

export async function guardarParametros(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const grupo = String(f.get("grupo"));
  if (!Object.hasOwn(GRUPOS, grupo)) return noValido("Grupo");
  const { errores } = await configuracion.guardarParametros(
    cambiosFormulario(grupo as Grupo, f),
    usuario.id,
  );
  return errores ? { errores } : listo("Cambios guardados.");
}

export async function guardarValor(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const catalogo = catalogos.safeParse(f.get("catalogo"));
  if (!catalogo.success) return noValido("Catálogo");
  const id = idOpcional.safeParse(f.get("id") ?? undefined);
  if (!id.success) return noValido("Identificador");
  const { errores } = await configuracion.guardarValor({
    catalogo: catalogo.data,
    id: id.data,
    entrada: Object.fromEntries(f),
    usuarioId: usuario.id,
  });
  return errores ? { errores } : listo(id.data ? "Guardado." : "Agregado.");
}

export async function guardarCategoria(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const id = idOpcional.safeParse(f.get("id") ?? undefined);
  if (!id.success) return noValido("Identificador");
  const { errores } = await configuracion.guardarCategoria({
    id: id.data,
    entrada: Object.fromEntries(f),
    usuarioId: usuario.id,
  });
  return errores ? { errores } : listo(id.data ? "Guardado." : "Agregado.");
}
