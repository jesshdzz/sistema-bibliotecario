import type { Metadata } from "next";
import { AvisoGuardado } from "@/components/aviso-guardado";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { BarraResultados, Buscador } from "@/components/filtros-catalogo";
import { Identificadores } from "@/components/identificadores";
import { Coincidencias, Resaltado } from "@/components/resaltado";
import { Disponibilidad } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Fundido } from "@/components/ui/movimiento";
import { Encabezado } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { uno } from "@/lib/biblioteca";
import {
  buscarTitulos,
  leerBusqueda,
  opcionesFiltro,
  rutaBusqueda,
} from "@/lib/busqueda";
import { bloqueoEliminar, historialHeredadoCargado } from "@/lib/catalogo";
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
  // La ficha que quedó al registrar un título: si no se eligió, es la primera vez que se ve.
  const ficha = /^ficha_(\d+)$/.exec(aviso)?.[1];
  const [{ filas, total, aproximada, patron }, opciones, heredadoCargado] =
    await Promise.all([
      buscarTitulos(b, POR_PAGINA),
      opcionesFiltro(true),
      historialHeredadoCargado(),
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
          escribe && (
            <Boton href="/admin/catalogo/nuevo" data-sentido="adelante">
              Nuevo título
            </Boton>
          )
        }
      />

      {(ficha || aviso === "guardado" || aviso === "eliminado") && (
        <AvisoGuardado>
          {ficha
            ? `Título guardado con la ficha ${ficha}.`
            : aviso === "guardado"
              ? "Título guardado."
              : "Título eliminado."}
        </AvisoGuardado>
      )}

      <Buscador
        base="/admin/catalogo"
        b={b}
        opciones={opciones}
        placeholder="Título, autor, tema, ISBN, signatura, ficha o UTM"
      />

      <BarraResultados
        base="/admin/catalogo"
        b={b}
        opciones={opciones}
        total={total}
      />

      {aproximada && total > 0 && (
        <Alerta tono="info">
          No hay coincidencias exactas. Estos títulos se parecen a lo que
          buscaste.
        </Alerta>
      )}

      <div>
        <Fundido clave={JSON.stringify(b)}>
          {filas.length === 0 ? (
            <Vacio>
              Ningún título coincide. Prueba con menos palabras o quita algún
              filtro.
            </Vacio>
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
                        titulo={t.id}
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
                      <Resaltado
                        texto={t.autorPrincipal ?? ""}
                        patron={patron}
                      />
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
                    <Disponibilidad
                      libres={t.disponibles}
                      total={t.ejemplares}
                    />
                  </td>
                  {escribe && (
                    <td>
                      <div className="flex gap-1">
                        <Boton
                          href={`/admin/catalogo/${t.id}?${volver}`}
                          data-sentido="adelante"
                          variante="contorno"
                          tamano="xs"
                        >
                          {edita ? "Editar" : "Ver"}
                        </Boton>
                        {/* Si no se puede eliminar, la página del título explica por qué. */}
                        {!bloqueoEliminar(t, heredadoCargado) && (
                          <Boton
                            href={`/admin/catalogo/${t.id}/eliminar`}
                            data-sentido="adelante"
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
        </Fundido>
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
