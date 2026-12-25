import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { BotonEnviar, FormularioAccion } from "@/components/formulario-accion";
import { Identificadores } from "@/components/identificadores";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Encabezado } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import { obtenerTitulo } from "@/lib/catalogo";
import { exigir } from "@/lib/sesion";
import { eliminarTitulo } from "../../acciones";

export const metadata: Metadata = { title: "Eliminar título" };

/** Confirmación previa a eliminar un título: una página, sin estado de modal. */
export default async function EliminarTitulo({
  params,
}: PageProps<"/admin/catalogo/[id]/eliminar">) {
  await exigir("catalogo");
  const { id } = await params;
  const t = await obtenerTitulo(id);
  if (!t) notFound();
  const vigentes = t.ejemplares.filter((e) => e.estado !== "baja");
  const bajas = t.ejemplares.length - vigentes.length;
  const fuera = t.ejemplares.filter((e) =>
    ["prestado", "apartado", "en_sala"].includes(e.estado),
  ).length;
  const cita = [t.autorPrincipal, t.editorial, t.fechaPublicacion]
    .filter(Boolean)
    .join(". ");

  return (
    <>
      <Encabezado
        titulo="Eliminar título"
        descripcion="Se quitará del catálogo la ficha junto con todos sus ejemplares. Esta acción no se puede deshacer."
        volver="/admin/catalogo"
      />
      <Tarjeta className="max-w-2xl space-y-6 p-6">
        <div className="flex gap-4">
          {t.clasificacionLcc && (
            <EtiquetaLomo titulo={t.id} signatura={t.clasificacionLcc} />
          )}
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-snug">{t.titulo}</p>
            {cita && <p className="text-sm text-base-content/70">{cita}.</p>}
            <p className="mt-3 text-sm">
              Ejemplares que se eliminarán: {t.ejemplares.length}
              {bajas > 0 &&
                ` (${bajas} ${bajas === 1 ? "dado" : "dados"} de baja)`}
            </p>
            <Identificadores
              ficha={t.numeroFicha}
              utms={vigentes.map((e) => e.numeroUtm)}
            />
          </div>
        </div>
        {t.migrado && (
          <Alerta tono="error">
            Título migrado del sistema anterior: no se puede eliminar hasta
            migrar su historial de préstamos.
          </Alerta>
        )}
        {fuera > 0 && (
          <Alerta tono="warning">
            Ejemplares en préstamo, en sala o apartados: {fuera}. Conviene
            esperar su devolución antes de eliminar el título.
          </Alerta>
        )}
        <FormularioAccion
          accion={eliminarTitulo}
          exigirCambios={false}
          className="flex flex-wrap justify-end gap-3"
        >
          <input type="hidden" name="id" value={t.id} />
          <Boton href="/admin/catalogo" variante="texto">
            Cancelar
          </Boton>
          {t.migrado ? (
            <Boton disabled color="error">
              Eliminar título
            </Boton>
          ) : (
            <BotonEnviar color="error" ocupado="Eliminando…">
              Eliminar título
            </BotonEnviar>
          )}
        </FormularioAccion>
      </Tarjeta>
    </>
  );
}
