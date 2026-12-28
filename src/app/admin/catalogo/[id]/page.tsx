import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { Identificadores } from "@/components/identificadores";
import { Boton } from "@/components/ui/boton";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Cifra } from "@/components/ui/tarjeta";
import {
  bloqueoBaja,
  fecha,
  fechaHora,
  NO_ENCONTRADA,
  rutaPropia,
  uno,
} from "@/lib/biblioteca";
import { esUuid } from "@/lib/busqueda";
import {
  bloqueoEliminar,
  historialHeredadoCargado,
  obtenerTitulo,
  opcionesCatalogo,
} from "@/lib/catalogo";
import { huecoRegistro, prestamosDelTitulo } from "@/lib/circulacion";
import { fichasDisponibles, utmsDisponibles } from "@/lib/numeracion";
import { getParametro } from "@/lib/parametros";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";
import { FichaTitulo } from "./ficha-titulo";
import { FormularioTitulo } from "./formulario-titulo";
import { AltaEjemplar } from "./formularios-ejemplar";
import { HistorialTitulo } from "./historial-titulo";

export async function generateMetadata({
  params,
}: PageProps<"/admin/catalogo/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (id === "nuevo") return { title: "Nuevo título" };
  return { title: (await obtenerTitulo(id))?.titulo ?? NO_ENCONTRADA };
}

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
  const sp = await searchParams;
  const aviso = AVISOS[uno(sp.aviso)];
  const volver = rutaPropia(uno(sp.volver), "/admin/catalogo");
  const nuevo = id === "nuevo";
  const [
    titulo,
    opciones,
    obligatorios,
    utms,
    fichas,
    heredadoCargado,
    prestamos,
    completoDesde,
  ] = await Promise.all([
    nuevo ? undefined : obtenerTitulo(id),
    opcionesCatalogo(),
    getParametro("formulario.campos_obligatorios"),
    utmsDisponibles(),
    nuevo ? fichasDisponibles() : undefined,
    historialHeredadoCargado(),
    nuevo || !esUuid(id) ? undefined : prestamosDelTitulo(id),
    getParametro("prestamo.registro_completo_desde"),
  ]);
  if (!nuevo && !titulo) notFound();
  // El sistema anterior solo guardaba el día. En un alta es la hora actual; la definitiva la pone la base al registrar.
  const captura = (titulo?.creadoEn ?? new Date()).toISOString();
  const hueco = huecoRegistro({}, completoDesde);
  const fechaCaptura = titulo?.migrado ? fecha(captura) : fechaHora(captura);

  return (
    <>
      <Encabezado
        titulo={titulo ? (edita ? "Editar título" : "Título") : "Nuevo título"}
        descripcion={
          titulo
            ? "Ficha bibliográfica y ejemplares del título."
            : "Registra la ficha bibliográfica y sus ejemplares."
        }
        volver={volver}
        accion={
          titulo && (
            <Boton
              href={`/admin/catalogo/${titulo.id}/eliminar`}
              data-sentido="adelante"
              variante="contorno"
              color="error"
              bloqueo={bloqueoEliminar(titulo, heredadoCargado)}
            >
              Eliminar título
            </Boton>
          )
        }
      />

      {aviso && <AvisoGuardado>{aviso}</AvisoGuardado>}

      {titulo && (
        <div className="tarjeta sticky top-0 z-10 px-6 py-3">
          <Identificadores
            ficha={titulo.numeroFicha}
            utms={titulo.ejemplares
              .filter((e) => e.estado !== "baja")
              .map((e) => e.numeroUtm)}
          />
        </div>
      )}

      <h2 className="sr-only">Datos del título</h2>
      {titulo && !edita ? (
        <FichaTitulo
          titulo={titulo}
          opciones={opciones}
          fechaCaptura={fechaCaptura}
        />
      ) : (
        <FormularioTitulo
          inicial={titulo}
          opciones={opciones}
          nuevo={nuevo}
          fechaCaptura={fechaCaptura}
          volver={volver}
          obligatorios={obligatorios}
          numeros={fichas && { fichas, utms }}
        />
      )}

      {prestamos && (
        <Seccion titulo="Préstamos">
          <ul className="grid gap-4 sm:grid-cols-3">
            <li>
              <Cifra
                etiqueta="Veces prestado"
                valor={prestamos.total.toLocaleString("es-MX")}
              />
            </li>
            <li>
              <Cifra
                etiqueta="De ellas, en el sistema anterior"
                valor={prestamos.heredados.toLocaleString("es-MX")}
              />
            </li>
            <li>
              <Cifra
                etiqueta="Último préstamo"
                valor={
                  prestamos.ultimo
                    ? fecha(prestamos.ultimo.toISOString())
                    : "Nunca"
                }
                nota={hueco && `Faltan préstamos ${hueco}.`}
              />
            </li>
          </ul>
        </Seccion>
      )}

      {titulo && (
        <Seccion titulo="Ejemplares">
          <Tabla
            columnas={["Número UTM", "Tomo / copia", "Estado", "Acciones"]}
          >
            {titulo.ejemplares.map((e) => (
              <tr key={e.id}>
                <td>
                  <Mono>{e.numeroUtm}</Mono>
                </td>
                <td>
                  {[
                    e.volumen && `Tomo ${e.volumen}`,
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
                          data-sentido="adelante"
                          variante="contorno"
                          tamano="xs"
                        >
                          Editar
                        </Boton>
                      )}
                      <Boton
                        href={`/admin/catalogo/${titulo.id}/ejemplares/${e.id}#baja`}
                        data-sentido="adelante"
                        variante="texto"
                        color="error"
                        tamano="xs"
                        pista="Lo saca de circulación sin borrar su registro."
                        bloqueo={bloqueoBaja(e.estado)}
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
            utms={utms}
          />
        </Seccion>
      )}

      {titulo && (
        <Seccion titulo="Historial de cambios">
          <HistorialTitulo id={titulo.id} opciones={opciones} />
        </Seccion>
      )}
    </>
  );
}
