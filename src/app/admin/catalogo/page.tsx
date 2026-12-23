import type { Metadata } from "next";
import Form from "next/form";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import {
  BusquedaAvanzada,
  FiltroCategoria,
  FiltroOrden,
} from "@/components/filtros-catalogo";
import { Identificadores } from "@/components/identificadores";
import { Coincidencias, Resaltado } from "@/components/resaltado";
import { Disponibilidad } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Opcion } from "@/components/ui/campo";
import { Encabezado } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { uno } from "@/lib/biblioteca";
import {
  buscarTitulos,
  hayFiltros,
  leerBusqueda,
  opcionesFiltro,
  rutaBusqueda,
} from "@/lib/busqueda";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";

export const metadata: Metadata = { title: "Libros" };

const POR_PAGINA = 50;

export default async function Libros({
  searchParams,
}: PageProps<"/admin/catalogo">) {
  const usuario = await exigir("personal");
  const escribe = puede(usuario.rol, "catalogo");
  const edita = puede(usuario.rol, "gestion");
  const sp = await searchParams;
  const b = leerBusqueda(sp, true);
  const aviso = uno(sp.aviso);
  const [{ filas, total, aproximada, patron }, opciones] = await Promise.all([
    buscarTitulos(b, POR_PAGINA),
    opcionesFiltro(true),
  ]);

  const volver = new URLSearchParams({
    volver: rutaBusqueda("/admin/catalogo", b, b.pagina),
  });

  return (
    <>
      <Encabezado
        titulo="Libros"
        descripcion="Títulos y ejemplares del acervo: libros, revistas y artículos."
        accion={
          escribe && <Boton href="/admin/catalogo/nuevo">Nuevo título</Boton>
        }
      />

      {(aviso === "guardado" || aviso === "eliminado") && (
        <AvisoGuardado>
          {aviso === "guardado" ? "Título guardado." : "Título eliminado."}
        </AvisoGuardado>
      )}

      {/* key: al cambiar los filtros se vuelve a montar y los campos coinciden con la URL */}
      <Form
        key={JSON.stringify(b)}
        action="/admin/catalogo"
        className="tarjeta space-y-2 p-4"
      >
        <div className="grid items-end gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="sm:col-span-2">
            <Campo etiqueta="Buscar en el acervo">
              <Entrada
                type="search"
                name="q"
                defaultValue={b.q}
                placeholder="Título, autor, tema, ISBN, signatura, ficha o UTM"
              />
            </Campo>
          </div>
          <FiltroCategoria b={b} opciones={opciones} />
          <FiltroOrden b={b} />
        </div>
        <BusquedaAvanzada
          b={b}
          opciones={opciones}
          className="grid gap-x-4 sm:grid-cols-2 xl:grid-cols-4"
        />
        <div className="flex flex-wrap items-center justify-end gap-3">
          <div className="mr-auto">
            <Opcion
              tipo="checkbox"
              etiqueta="Solo disponibles"
              name="disponibles"
              value="1"
              defaultChecked={!!b.disponibles}
            />
          </div>
          {hayFiltros(b) && (
            <Boton href="/admin/catalogo" variante="texto">
              Limpiar
            </Boton>
          )}
          <Boton type="submit">Buscar</Boton>
        </div>
      </Form>

      {aproximada && total > 0 && (
        <Alerta tono="info">
          No hay coincidencias exactas. Estos títulos se parecen a lo que
          buscaste.
        </Alerta>
      )}

      <div>
        <p className="mb-3 text-sm text-base-content/70">
          {total.toLocaleString("es-MX")} {total === 1 ? "título" : "títulos"}
        </p>
        {filas.length === 0 ? (
          <Vacio>No se encontraron títulos con esos criterios.</Vacio>
        ) : (
          <Tabla
            columnas={[
              "Signatura",
              "Título",
              "Categoría",
              "Ejemplares",
              ...(escribe ? ["Acciones"] : []),
            ]}
          >
            {filas.map((t) => (
              <tr key={t.id}>
                <td>
                  {t.clasificacionLcc ? (
                    <EtiquetaLomo
                      signatura={t.clasificacionLcc}
                      patron={patron}
                    />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="min-w-56">
                  <p className="font-medium">
                    <Resaltado texto={t.titulo} patron={patron} />
                  </p>
                  <p className="text-sm text-base-content/70">
                    <Resaltado texto={t.autorPrincipal ?? ""} patron={patron} />
                  </p>
                  <Coincidencias titulo={t} patron={patron} />
                  <Identificadores
                    ficha={t.numeroFicha}
                    utms={t.utms}
                    patron={patron}
                  />
                </td>
                <td>{t.categoria}</td>
                <td className="whitespace-nowrap">
                  <Disponibilidad libres={t.disponibles} total={t.ejemplares} />
                </td>
                {escribe && (
                  <td>
                    <div className="flex gap-1">
                      <Boton
                        href={`/admin/catalogo/${t.id}?${volver}`}
                        tamano="xs"
                      >
                        {edita ? "Editar" : "Ver"}
                      </Boton>
                      {t.migrado ? (
                        <span
                          className="tooltip tooltip-left"
                          data-tip="Título migrado: no se puede eliminar hasta migrar su historial de préstamos."
                        >
                          <Boton
                            disabled
                            variante="texto"
                            color="error"
                            tamano="xs"
                          >
                            Eliminar
                          </Boton>
                        </span>
                      ) : (
                        <Boton
                          href={`/admin/catalogo/${t.id}/eliminar`}
                          variante="texto"
                          color="error"
                          tamano="xs"
                        >
                          Eliminar
                        </Boton>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </Tabla>
        )}
        <Paginacion
          pagina={b.pagina}
          total={total}
          porPagina={POR_PAGINA}
          enlace={(n) => rutaBusqueda("/admin/catalogo", b, n)}
        />
      </div>
    </>
  );
}
