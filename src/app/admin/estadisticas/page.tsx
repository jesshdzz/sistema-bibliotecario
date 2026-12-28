import type { Metadata } from "next";
import { Encabezado } from "@/components/ui/pagina";
import { uno } from "@/lib/biblioteca";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";
import { Pestanas } from "../prestamos/celdas";
import { Acervo } from "./acervo";
import { Prestamos } from "./prestamos";

export const metadata: Metadata = { title: "Estadísticas" };

export default async function Estadisticas({
  searchParams,
}: PageProps<"/admin/estadisticas">) {
  const usuario = await exigir("informes");
  const sp = await searchParams;
  const seccion = uno(sp.seccion) === "acervo" ? "acervo" : "";

  return (
    <>
      <Encabezado
        titulo="Estadísticas"
        descripcion="Préstamos desde octubre de 2004 y estado actual del acervo."
      />
      <Pestanas
        parametro="seccion"
        filtros={[
          { valor: "", etiqueta: "Préstamos" },
          { valor: "acervo", etiqueta: "Acervo" },
        ]}
        activo={seccion}
      />
      {seccion === "acervo" ? (
        <Acervo sp={sp} personal={puede(usuario.rol, "personal")} />
      ) : (
        <Prestamos sp={sp} enlaza={puede(usuario.rol, "catalogo")} />
      )}
    </>
  );
}
