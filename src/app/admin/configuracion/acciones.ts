"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import * as configuracion from "@/lib/configuracion";
import { cambiosFormulario, GRUPOS, type Grupo } from "@/lib/parametros";
import { exigir } from "@/lib/sesion";

const noValido = (que: string) => ({ errores: { form: `${que} no válido.` } });
const efectos = ({
  movidos = 0,
  canceladas = 0,
}: Partial<configuracion.Efectos>) =>
  [
    movidos &&
      ` ${movidos === 1 ? "1 préstamo cambió" : `${movidos} préstamos cambiaron`} de fecha.`,
    canceladas &&
      ` ${canceladas === 1 ? "Se canceló 1 solicitud" : `Se cancelaron ${canceladas} solicitudes`} por recoger.`,
  ]
    .filter(Boolean)
    .join("");
const idOpcional = z.uuid().optional();
const rangoGuardado = z.object({ del: z.iso.date(), al: z.iso.date() });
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
  const r = await configuracion.guardarParametros(
    cambiosFormulario(grupo as Grupo, f),
    usuario.id,
  );
  return r.errores ? r : listo(`Cambios guardados.${efectos(r)}`);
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

const yaEstaban = (repetidos = 0) =>
  repetidos ? ` Ya estaban: ${repetidos}.` : "";

export async function agregarNoHabiles(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const r = await configuracion.agregarNoHabiles({
    entrada: Object.fromEntries(f),
    usuarioId: usuario.id,
  });
  if (r.errores) return { errores: r.errores };
  return listo(
    `Días agregados: ${r.agregados}.${yaEstaban(r.repetidos)}${efectos(r)}`,
  );
}

export async function editarNoHabiles(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const { originalDel, originalAl, ...entrada } = Object.fromEntries(f);
  const original = rangoGuardado.safeParse({
    del: originalDel,
    al: originalAl,
  });
  if (!original.success) return noValido("Rango");
  const r = await configuracion.editarNoHabiles({
    original: original.data,
    entrada,
    usuarioId: usuario.id,
  });
  if (r.errores?.form) refresh();
  if (r.errores) return { errores: r.errores };
  return listo(`Cambios guardados.${yaEstaban(r.repetidos)}${efectos(r)}`);
}

export async function quitarNoHabiles(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("gestion");
  const rango = rangoGuardado.safeParse(Object.fromEntries(f));
  if (!rango.success) return noValido("Rango");
  const { errores, quitados } = await configuracion.quitarNoHabiles({
    ...rango.data,
    usuarioId: usuario.id,
  });
  if (errores) {
    refresh();
    return { errores };
  }
  return listo(`Días quitados: ${quitados}.`);
}
