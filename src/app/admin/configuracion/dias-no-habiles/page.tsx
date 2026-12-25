import type { Metadata } from "next";
import { Encabezado } from "@/components/ui/pagina";
import { agruparNoHabiles, listarNoHabiles } from "@/lib/configuracion";
import { fechaLocal } from "@/lib/plazos";
import { exigir } from "@/lib/sesion";
import { PanelNoHabiles } from "./panel";

export const metadata: Metadata = { title: "Días no hábiles" };

export default async function DiasNoHabiles() {
  await exigir("gestion");
  const grupos = agruparNoHabiles(await listarNoHabiles());

  return (
    <>
      <Encabezado
        titulo="Días no hábiles"
        descripcion="Feriados y suspensiones: esos días no se presta. Los préstamos a domicilio que vencían en uno de ellos pasan al siguiente día en que se puedan devolver."
        volver="/admin/configuracion"
      />
      <PanelNoHabiles grupos={grupos} hoy={fechaLocal(new Date())} />
    </>
  );
}
