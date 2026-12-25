import type { Metadata } from "next";
import { BarraResultados, Buscador } from "@/components/filtros-catalogo";
import { TarjetaTitulo } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Fundido } from "@/components/ui/movimiento";
import { Paginacion } from "@/components/ui/paginacion";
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

  return (
    <main className="flex-1">
      <div className="bg-hero-background text-neutral-content">
        <div className="contenedor pt-8 pb-5">
          <h1 className="mb-5 text-3xl font-bold sm:text-4xl">Catálogo</h1>
          <Buscador
            base="/catalogo"
            b={b}
            opciones={opciones}
            placeholder="Título, autor, tema, ISBN o signatura"
          />
        </div>
      </div>

      <div className="contenedor space-y-6 py-6">
        <h2 className="sr-only">Resultados</h2>
        <BarraResultados
          base="/catalogo"
          b={b}
          opciones={opciones}
          total={total}
        />
        {aproximada && total > 0 && (
          <Alerta tono="info">
            No encontramos coincidencias exactas. Estos títulos se parecen a lo
            que buscaste.
          </Alerta>
        )}
        <Fundido clave={JSON.stringify(b)}>
          {filas.length === 0 ? (
            <Vacio>
              Ningún título coincide. Prueba con menos palabras o quita algún
              filtro.
            </Vacio>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {filas.map((t) => (
                <TarjetaTitulo
                  key={t.id}
                  titulo={t}
                  patron={patron}
                  volver={rutaBusqueda("/catalogo", b, b.pagina)}
                />
              ))}
            </div>
          )}
        </Fundido>
        <Paginacion
          pagina={b.pagina}
          total={total}
          porPagina={POR_PAGINA}
          enlace={(n) => rutaBusqueda("/catalogo", b, n)}
        />
      </div>
    </main>
  );
}
