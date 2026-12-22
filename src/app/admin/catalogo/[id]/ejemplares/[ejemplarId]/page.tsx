import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Boton } from "@/components/ui/boton";
import { Encabezado } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";
import { BajaEjemplar, EdicionEjemplar } from "../../formularios-ejemplar";

export const metadata: Metadata = { title: "Editar ejemplar" };

export default async function EditarEjemplar({
  params,
}: PageProps<"/admin/catalogo/[id]/ejemplares/[ejemplarId]">) {
  const usuario = await exigir("catalogo");
  const { id, ejemplarId } = await params;
  const [titulo, opciones] = await Promise.all([
    obtenerTitulo(id),
    opcionesCatalogo(),
  ]);
  const ejemplar = titulo?.ejemplares.find((e) => e.id === ejemplarId);
  if (!titulo || !ejemplar || ejemplar.estado === "baja") notFound();

  return (
    <>
      <Encabezado
        titulo={`Ejemplar ${ejemplar.numeroUtm}`}
        descripcion={`Ficha ${titulo.numeroFicha} · ${titulo.titulo}`}
        accion={
          <Boton href={`/admin/catalogo/${titulo.id}`} variante="texto">
            Volver
          </Boton>
        }
      />
      {puede(usuario.rol, "gestion") && (
        <Tarjeta className="p-6">
          <EdicionEjemplar
            tituloId={titulo.id}
            ejemplar={ejemplar}
            obtenciones={opciones.obtenciones}
          />
        </Tarjeta>
      )}
      <Tarjeta className="p-6">
        <div id="baja" className="scroll-mt-6">
          <h2 className="text-lg font-semibold">Dar de baja</h2>
          <p className="mb-4 text-sm text-base-content/70">
            El ejemplar no se borra y su número UTM queda libre para
            reutilizarse.
          </p>
          <BajaEjemplar tituloId={titulo.id} id={ejemplar.id} />
        </div>
      </Tarjeta>
    </>
  );
}
