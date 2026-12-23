import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { CamposContrasenaNueva } from "@/components/campos-contrasena-nueva";
import { CamposRegistro } from "@/components/campos-registro";
import { FormularioAuth } from "@/components/formulario-auth";
import { Campo } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Encabezado } from "@/components/ui/pagina";
import { getCarreras } from "@/lib/carreras";
import { getParametro } from "@/lib/parametros";
import { NOMBRE_MAX } from "@/lib/registro";
import { usuarioSesion } from "@/lib/sesion";

export const metadata: Metadata = { title: "Crear cuenta" };

export default async function Registro() {
  await connection();
  if (await usuarioSesion()) redirect("/");
  const dominios = {
    alumno: await getParametro("registro.dominios_alumno"),
    trabajador: await getParametro("registro.dominios_trabajador"),
  };
  return (
    <>
      <div className="mb-6">
        <Encabezado
          titulo="Crear cuenta"
          descripcion="Crea tu cuenta para solicitar libros."
        />
      </div>
      <FormularioAuth modo="registro" boton="Crear cuenta">
        <Campo etiqueta="Nombre completo">
          <EntradaRestringida
            admite="nombre"
            type="text"
            name="name"
            required
            maxLength={NOMBRE_MAX}
            autoComplete="name"
          />
        </Campo>

        <CamposRegistro dominios={dominios} carreras={await getCarreras()} />

        <CamposContrasenaNueva />
      </FormularioAuth>
      <p className="text-sm text-center mt-6">
        ¿Ya tienes cuenta?{" "}
        <Link href="/iniciar-sesion" className="link">
          Inicia sesión
        </Link>
      </p>
    </>
  );
}
