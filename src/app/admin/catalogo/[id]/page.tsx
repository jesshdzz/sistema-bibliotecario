import { notFound } from "next/navigation";
import { AvisoGuardado } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { fecha, uno } from "@/lib/biblioteca";
import { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";
import { FichaTitulo } from "./ficha-titulo";
import { FormularioTitulo } from "./formulario-titulo";
import { AltaEjemplar } from "./formularios-ejemplar";

const AVISOS: Record<string, string> = {
  ejemplar_actualizado: "Ejemplar actualizado.",
  ejemplar_baja: "Ejemplar dado de baja.",
};

/** Alta (`/admin/catalogo/nuevo`) y edición de un título con el mismo formulario; sin `gestion`, la ficha es de solo lectura. */
export default async function EditarTitulo({
  params,
  searchParams,
}: PageProps<"/admin/catalogo/[id]">) {
  const usuario = await exigir("catalogo");
  const edita = puede(usuario.rol, "gestion");
  const { id } = await params;
  const aviso = AVISOS[uno((await searchParams).aviso)];
  const nuevo = id === "nuevo";
  const [titulo, opciones] = await Promise.all([
    nuevo ? undefined : obtenerTitulo(id),
    opcionesCatalogo(),
  ]);
  if (!nuevo && !titulo) notFound();

  return (
    <>
      <Encabezado
        titulo={titulo ? (edita ? "Editar título" : "Título") : "Nuevo título"}
        descripcion={
          titulo
            ? "Ficha bibliográfica y ejemplares del título."
            : "Registra la ficha bibliográfica y sus ejemplares."
        }
        accion={
          titulo &&
          (titulo.migrado ? (
            <span
              className="tooltip tooltip-left"
              data-tip="Título migrado: no se puede eliminar hasta migrar su historial de préstamos."
            >
              <Boton disabled variante="contorno" color="error">
                Eliminar título
              </Boton>
            </span>
          ) : (
            <Boton
              href={`/admin/catalogo/${titulo.id}/eliminar`}
              variante="contorno"
              color="error"
            >
              Eliminar título
            </Boton>
          ))
        }
      />

      {aviso && <AvisoGuardado>{aviso}</AvisoGuardado>}

      {titulo && !edita ? (
        <FichaTitulo titulo={titulo} opciones={opciones} />
      ) : (
        <FormularioTitulo inicial={titulo} opciones={opciones} nuevo={nuevo} />
      )}

      {titulo && (
        <Seccion titulo="Ejemplares">
          <Tabla
            columnas={["Número UTM", "Volumen / copia", "Estado", "Acciones"]}
          >
            {titulo.ejemplares.map((e) => (
              <tr key={e.id}>
                <td>
                  <Mono>{e.numeroUtm}</Mono>
                </td>
                <td>
                  {[
                    e.volumen && `Vol. ${e.volumen}`,
                    e.copia && `Copia ${e.copia}`,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </td>
                <td>
                  <InsigniaEstado estado={e.estado} />
                </td>
                <td>
                  {e.estado === "baja" ? (
                    <span className="text-sm text-base-content/70">
                      {e.motivoBaja} ({fecha(e.bajaEn?.toISOString())})
                    </span>
                  ) : (
                    <div className="flex gap-1">
                      {edita && (
                        <Boton
                          href={`/admin/catalogo/${titulo.id}/ejemplares/${e.id}`}
                          tamano="xs"
                        >
                          Editar
                        </Boton>
                      )}
                      <Boton
                        href={`/admin/catalogo/${titulo.id}/ejemplares/${e.id}#baja`}
                        variante="texto"
                        color="error"
                        tamano="xs"
                      >
                        Dar de baja
                      </Boton>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </Tabla>
          <AltaEjemplar
            tituloId={titulo.id}
            obtenciones={opciones.obtenciones}
          />
        </Seccion>
      )}
    </>
  );
}
