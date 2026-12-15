"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import { exigir } from "@/lib/sesion";
import * as usuarios from "@/lib/usuarios";

// Redirige en lugar de devolver `mensaje`: FormularioAccion reinicia el formulario con un mensaje,
// y el reinicio devolvería los valores de la carga, que un segundo envío guardaría.
function guardado(
  id: string,
  aviso: "tipo_validado" | "rol_actualizado",
): never {
  revalidatePath("/admin/usuarios");
  revalidatePath(`/admin/usuarios/${id}`);
  redirect(`/admin/usuarios/${encodeURIComponent(id)}?aviso=${aviso}`);
}

export async function validarTipo(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("personal");
  const id = String(f.get("id") ?? "");
  const r = await usuarios.validarTipo({
    id,
    entrada: Object.fromEntries(f),
    usuarioId: usuario.id,
  });
  if ("errores" in r) return r;
  guardado(id, "tipo_validado");
}

export async function cambiarRol(
  _estado: EstadoAccion,
  f: FormData,
): Promise<EstadoAccion> {
  const usuario = await exigir("roles");
  const id = String(f.get("id") ?? "");
  const r = await usuarios.cambiarRol({
    id,
    rol: String(f.get("rol") ?? ""),
    usuarioId: usuario.id,
  });
  if ("errores" in r) return r;
  guardado(id, "rol_actualizado");
}
