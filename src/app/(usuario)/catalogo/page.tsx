import type { Metadata } from "next";
import Form from "next/form";
import {
  BusquedaAvanzada,
  FiltroCategoria,
  FiltroOrden,
} from "@/components/filtros-catalogo";
import { PanelLateral } from "@/components/panel-lateral";
import { TarjetaTitulo } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Opcion } from "@/components/ui/campo";
import { Encabezado } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { Mono } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import {
  buscarTitulos,
  leerBusqueda,
  opcionesFiltro,
  rutaBusqueda,
} from "@/lib/busqueda";

export const metadata: Metadata = { title: "Catálogo" };

const POR_PAGINA = 20;

export default async function Catalogo({
  searchParams,
}: PageProps<"/catalogo">) {
  // `false`: el catálogo público nunca acepta los criterios del personal.
  const b = leerBusqueda(await searchParams, false);
  const [{ filas, total, aproximada, patron }, opciones] = await Promise.all([
    buscarTitulos(b, POR_PAGINA),
    opcionesFiltro(),
  ]);

  const filtros = (
    <Form action="/catalogo" className="space-y-4">
      <Campo etiqueta="Buscar">
        <Entrada
          type="search"
          name="q"
          defaultValue={b.q}
          placeholder="Título, autor, tema, ISBN…"
        />
      </Campo>
      <FiltroCategoria b={b} opciones={opciones} />
      <FiltroOrden b={b} />
      <Opcion
        tipo="checkbox"
        etiqueta="Solo disponibles"
        name="disponibles"
        value="1"
        defaultChecked={!!b.disponibles}
      />
      <BusquedaAvanzada b={b} opciones={opciones} />
      <Boton type="submit" anchoCompleto>
        Buscar
      </Boton>
      <Boton href="/catalogo" variante="texto" anchoCompleto>
        Limpiar
      </Boton>
    </Form>
  );

  return (
    <main className="contenedor flex-1 py-8 space-y-6">
      <Encabezado
        titulo="Catálogo"
        descripcion="Busca por título, autor, tema, ISBN o signatura topográfica."
      />
      {/* key: al cambiar los filtros se vuelve a montar; cierra el drawer móvil y sincroniza el formulario con la URL */}
      <PanelLateral
        key={JSON.stringify(b)}
        id="filtros"
        etiqueta="Filtros"
        lateral={filtros}
      >
        {aproximada && total > 0 && (
          <Alerta tono="info" className="mb-4">
            No encontramos coincidencias exactas. Estos títulos se parecen a lo
            que buscaste.
          </Alerta>
        )}
        <h2 className="sr-only">Resultados</h2>
        <p className="mb-4 text-base-content/70">
          <Mono>
            {total.toLocaleString("es-MX")}{" "}
            {total === 1 ? "resultado" : "resultados"}
          </Mono>
        </p>
        {filas.length === 0 ? (
          <Vacio>No se encontraron títulos con esos criterios.</Vacio>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {filas.map((t) => (
              <TarjetaTitulo key={t.id} titulo={t} patron={patron} />
            ))}
          </div>
        )}
        <Paginacion
          pagina={b.pagina}
          total={total}
          porPagina={POR_PAGINA}
          enlace={(n) => rutaBusqueda("/catalogo", b, n)}
        />
      </PanelLateral>
    </main>
  );
}
