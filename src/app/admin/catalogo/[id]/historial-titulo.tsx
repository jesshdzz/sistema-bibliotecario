import { etiquetaEstado } from "@/components/ui/insignia-estado";
import { Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { estadoEjemplar } from "@/db/schema";
import { fechaHora, TIPOS, TIPOS_AUTOR } from "@/lib/biblioteca";
import type { opcionesCatalogo } from "@/lib/catalogo";
import {
  cambios,
  historialTitulo,
  MAX_HISTORIAL,
  type Nombres,
} from "@/lib/historial";

type Fila = Awaited<ReturnType<typeof historialTitulo>>[number];

function descripcion({ accion, entidad, antes, despues }: Fila) {
  if (entidad === "titulo")
    return accion === "crear" ? "Registró el título" : "Editó la ficha";
  const e = (antes ?? despues) as { numeroUtm: string };
  if (accion === "crear") return `Agregó el ejemplar ${e.numeroUtm}`;
  if (accion === "baja")
    return `Dio de baja el ejemplar ${e.numeroUtm}: ${(despues as { motivoBaja: string }).motivoBaja}`;
  return `Editó el ejemplar ${e.numeroUtm}`;
}

const valor = (t: string) => (t ? `«${t}»` : "vacío");

/** Quién cambió el título o sus ejemplares, cuándo y qué (RF-15). */
export async function HistorialTitulo({
  id,
  opciones,
}: {
  id: string;
  opciones: Awaited<ReturnType<typeof opcionesCatalogo>>;
}) {
  const filas = await historialTitulo(id);
  if (filas.length === 0)
    return <Vacio>Nadie ha hecho cambios en este título.</Vacio>;

  const deLista = (lista: { codigo: string; etiqueta: string }[]) =>
    Object.fromEntries(lista.map((v) => [v.codigo, v.etiqueta]));
  const nombres: Nombres = {
    categoriaId: Object.fromEntries(
      opciones.categorias.map((c) => [c.id, c.nombre]),
    ),
    idioma: deLista(opciones.idiomas),
    paisPublicacion: deLista(opciones.paises),
    carrera: deLista(opciones.carreras),
    obtencion: deLista(opciones.obtenciones),
    tipo: TIPOS,
    tipoAutor: TIPOS_AUTOR,
    estado: Object.fromEntries(
      estadoEjemplar.enumValues.map((e) => [e, etiquetaEstado(e)]),
    ),
  };

  return (
    <>
      <Tabla columnas={["Fecha", "Quién", "Cambio"]}>
        {filas.map((f) => {
          const lista =
            f.accion === "editar"
              ? cambios(f.antes as object, f.despues as object, nombres)
              : [];
          return (
            <tr key={f.id} className="align-top">
              <td className="whitespace-nowrap">
                {fechaHora(f.creadoEn.toISOString())}
              </td>
              <td className="min-w-32 wrap-anywhere">{f.quien ?? "Sistema"}</td>
              <td className="w-full min-w-64 wrap-anywhere">
                <p className="font-medium">{descripcion(f)}</p>
                {lista.length > 0 && (
                  <ul className="mt-1 space-y-1 text-sm">
                    {lista.map((c) => (
                      <li key={c.etiqueta}>
                        <span className="text-base-content/70">
                          {c.etiqueta}:
                        </span>{" "}
                        {valor(c.antes)} → {valor(c.despues)}
                      </li>
                    ))}
                  </ul>
                )}
                {f.accion === "editar" && lista.length === 0 && (
                  <p className="text-sm text-base-content/70">
                    Guardó sin cambiar ningún dato.
                  </p>
                )}
              </td>
            </tr>
          );
        })}
      </Tabla>
      {filas.length === MAX_HISTORIAL && (
        <p className="mt-3 text-sm text-base-content/70">
          Se muestran los {MAX_HISTORIAL} cambios más recientes.
        </p>
      )}
    </>
  );
}
