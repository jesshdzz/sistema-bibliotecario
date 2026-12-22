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
    rol: user.rol,
    tipoUsuario: user.tipoUsuario,
    tipoSolicitado: user.tipoSolicitado ?? "publico",
    matricula: user.matricula ?? "",
    carrera: user.carrera ?? "",
    semestre: user.semestre ?? null,
    numeroTrabajador: user.numeroTrabajador ?? "",
  };
});

/** Lleva a «Iniciar sesión» y de ahí de vuelta a la página pedida, que `proxy.ts` deja en la cabecera. */
export async function pedirSesion(): Promise<never> {
  const ruta = (await headers()).get("x-ruta");
  redirect(
    ruta
      ? `/iniciar-sesion?${new URLSearchParams({ volver: ruta })}`
      : "/iniciar-sesion",
  );
}

export async function exigir(permiso: Permiso): Promise<Usuario> {
  const usuario = await usuarioSesion();
  if (!usuario) return pedirSesion();
  if (!puede(usuario.rol, permiso)) notFound();
  return usuario;
}
