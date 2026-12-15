import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";
import type { Usuario } from "./biblioteca";
import { type Permiso, puede } from "./permisos";

export const usuarioSesion = cache(async (): Promise<Usuario | undefined> => {
  const sesion = await auth.api.getSession({ headers: await headers() });
  if (!sesion) return undefined;
  const { user } = sesion;
  return {
    id: user.id,
    nombre: user.name,
    correo: user.email,
    matricula: user.matricula ?? "",
    carrera: user.carrera ?? "",
    rol: user.rol,
    semestre: user.semestre ?? 0,
  };
});

export async function exigir(permiso: Permiso): Promise<Usuario> {
  const usuario = await usuarioSesion();
  if (!usuario) redirect("/iniciar-sesion");
  if (!puede(usuario.rol, permiso)) notFound();
  return usuario;
}
