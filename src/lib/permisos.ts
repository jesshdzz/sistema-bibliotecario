import type { rolUsuario } from "@/db/schema";

type Rol = (typeof rolUsuario.enumValues)[number];

const PERSONAL: Rol[] = [
  "bibliotecario",
  "administrador_bibliotecario",
  "administrador",
];

// Lista blanca: un rol nuevo no hereda acceso
const PERMISOS = {
  // Ventanilla, usuarios y consulta del catálogo
  personal: PERSONAL,
  // Alta de títulos y ejemplares, eliminar títulos y baja de ejemplares
  catalogo: PERSONAL,
  // Editar títulos y ejemplares, configuración y condonar sanciones
  gestion: ["administrador_bibliotecario", "administrador"],
  // Cambiar el rol de una cuenta (RF-05)
  roles: ["administrador"],
  // Informes agregados; el rol consulta solo ve estos
  informes: [...PERSONAL, "consulta"],
} satisfies Record<string, Rol[]>;

export type Permiso = keyof typeof PERMISOS;

export const puede = (rol: string | undefined, permiso: Permiso) =>
  (PERMISOS[permiso] as string[]).includes(rol ?? "");
