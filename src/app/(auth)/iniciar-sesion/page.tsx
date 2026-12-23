import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormularioAuth } from "@/components/formulario-auth";
import { Campo, Entrada } from "@/components/ui/campo";
import { EntradaContrasena } from "@/components/ui/entrada-contrasena";
import { Encabezado } from "@/components/ui/pagina";
import { rutaPropia, uno } from "@/lib/biblioteca";
import { usuarioSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Iniciar sesión" };

export default async function IniciarSesion({
  searchParams,
}: PageProps<"/iniciar-sesion">) {
  const destino = rutaPropia(uno((await searchParams).volver));
  if (await usuarioSesion()) redirect(destino);
  return (
    <>
      <div className="mb-6">
        <Encabezado
          titulo="Iniciar sesión"
          descripcion="Accede con tu cuenta."
        />
      </div>
      <FormularioAuth modo="entrar" boton="Entrar" destino={destino}>
        <Campo etiqueta="Correo electrónico">
          <Entrada
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="correo@email.com"
          />
        </Campo>
        <Campo etiqueta="Contraseña">
          <EntradaContrasena
            name="password"
            aria-label="Contraseña"
            required
            autoComplete="current-password"
          />
        </Campo>
      </FormularioAuth>
      <p className="mt-6 text-center text-sm">
        ¿No tienes cuenta?{" "}
        <Link href="/registro" className="link">
          Crear cuenta
        </Link>
      </p>
    </>
  );
}
