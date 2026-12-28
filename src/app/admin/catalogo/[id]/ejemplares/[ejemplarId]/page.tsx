import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alerta } from "@/components/ui/alerta";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import { bloqueoBaja, fecha } from "@/lib/biblioteca";
import { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { utmsDisponibles } from "@/lib/numeracion";
import { puede } from "@/lib/permisos";
import { ejemplaresPorRevisar } from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import { BajaEjemplar, EdicionEjemplar } from "../../formularios-ejemplar";

export const metadata: Metadata = { title: "Editar ejemplar" };

export default async function EditarEjemplar({
  params,
}: PageProps<"/admin/catalogo/[id]/ejemplares/[ejemplarId]">) {
  const usuario = await exigir("catalogo");
  const { id, ejemplarId } = await params;
  const [titulo, opciones, utms] = await Promise.all([
    obtenerTitulo(id),
    opcionesCatalogo(),
    utmsDisponibles(),
  ]);
  const ejemplar = titulo?.ejemplares.find((e) => e.id === ejemplarId);
  if (!titulo || !ejemplar || ejemplar.estado === "baja") notFound();
  const bloqueo = bloqueoBaja(ejemplar.estado);
  const [porRevisar] = await ejemplaresPorRevisar(ejemplar.id);

  return (
    <>
      <Encabezado
        titulo={`Ejemplar ${ejemplar.numeroUtm}`}
        descripcion={`Ficha ${titulo.numeroFicha} · ${titulo.titulo}`}
        volver={`/admin/catalogo/${titulo.id}`}
      />
      {porRevisar?.noEncontradoEn && (
        <Alerta tono="warning">
          No se encontró al buscarlo para entregarlo, el{" "}
          {fecha(porRevisar.noEncontradoEn.toISOString())}. Cuando aparezca,
          ponlo disponible.
        </Alerta>
      )}
      {porRevisar?.devueltoEn && (
        <Alerta tono="warning">
          Devuelto con daño el {fecha(porRevisar.devueltoEn.toISOString())},
          préstamo{" "}
          <Link
            href={`/admin/prestamos?q=${porRevisar.folio}`}
            className="link"
          >
            {porRevisar.folio}
          </Link>
          : <span className="wrap-anywhere">{porRevisar.nota}</span>
        </Alerta>
      )}
      {puede(usuario.rol, "gestion") && (
        <Tarjeta className="p-6">
          <EdicionEjemplar
            tituloId={titulo.id}
            ejemplar={ejemplar}
            obtenciones={opciones.obtenciones}
            utms={utms}
          />
        </Tarjeta>
      )}
      <div id="baja" className="scroll-mt-6">
        <Seccion titulo="Dar de baja">
          {bloqueo ? (
            <Alerta tono="info">{bloqueo}</Alerta>
          ) : (
            <Tarjeta className="p-6">
              <p className="mb-4 text-sm text-base-content/70">
                El ejemplar no se borra y su número UTM queda libre para
                reutilizarse.
              </p>
              <BajaEjemplar tituloId={titulo.id} id={ejemplar.id} />
            </Tarjeta>
          )}
        </Seccion>
      </div>
    </>
  );
}
