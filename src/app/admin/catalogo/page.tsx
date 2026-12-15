import Form from "next/form";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Disponibilidad } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Entrada, Selector } from "@/components/ui/campo";
import { Encabezado } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Vacio } from "@/components/ui/tarjeta";
import { uno } from "@/lib/biblioteca";
import { buscarTitulos, opcionesCatalogo } from "@/lib/catalogo";
import { puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";

export default async function Libros({
  searchParams,
}: PageProps<"/admin/catalogo">) {
  const usuario = await exigir("personal");
  const escribe = puede(usuario.rol, "catalogo");
  const edita = puede(usuario.rol, "gestion");
  const sp = await searchParams;
  const q = uno(sp.q);
  const categoria = uno(sp.categoria);
  const aviso = uno(sp.aviso);
  const pagina = Math.max(1, Number.parseInt(uno(sp.pagina), 10) || 1);
  const [{ filas, total }, { categorias }] = await Promise.all([
    buscarTitulos({ q, categoriaId: categoria, pagina }),
    opcionesCatalogo(),
  ]);
  const porPagina = 50;
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (categoria) p.set("categoria", categoria);
    p.set("pagina", String(n));
    return `/admin/catalogo?${p}`;
  };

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
        <Alerta tono="success">
          {aviso === "guardado" ? "Título guardado." : "Título eliminado."}
        </Alerta>
      )}

      {/* key: al cambiar los filtros se vuelve a montar y los campos coinciden con la URL */}
      <Form
        key={`${q}|${categoria}`}
        action="/admin/catalogo"
        className="tarjeta flex flex-wrap gap-3 p-4"
      >
        <Entrada
          type="search"
          name="q"
          defaultValue={q}
          aria-label="Buscar en el acervo"
          placeholder="Título, autor, ISBN o signatura"
          className="min-w-0 grow basis-64"
        />
        <Selector
          name="categoria"
          defaultValue={categoria}
          aria-label="Categoría"
          className="w-auto grow sm:grow-0"
        >
          <option value="">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </Selector>
        <Boton type="submit">Buscar</Boton>
        {(q || categoria) && (
          <Boton href="/admin/catalogo" variante="texto">
            Limpiar
          </Boton>
        )}
      </Form>

      <div>
        <p className="mb-3 text-sm text-base-content/70">
          {filas.length} de {total} títulos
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
                    <EtiquetaLomo signatura={t.clasificacionLcc} />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="min-w-56">
                  <p className="font-medium">{t.titulo}</p>
                  <p className="text-sm text-base-content/70">
                    {t.autorPrincipal}
                  </p>
                  <p className="text-sm text-base-content/70">
                    Ficha <Mono>{t.numeroFicha}</Mono>
                  </p>
                </td>
                <td>{t.categoria}</td>
                <td className="whitespace-nowrap">
                  <Disponibilidad libres={t.disponibles} total={t.ejemplares} />
                </td>
                {escribe && (
                  <td>
                    <div className="flex gap-1">
                      <Boton href={`/admin/catalogo/${t.id}`} tamano="xs">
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
        {paginas > 1 && (
          <nav
            aria-label="Paginación"
            className="mt-4 flex items-center justify-between gap-3"
          >
            {pagina > 1 ? (
              <Boton href={enlace(pagina - 1)} variante="contorno">
                Anterior
              </Boton>
            ) : (
              <Boton disabled variante="contorno">
                Anterior
              </Boton>
            )}
            <Mono>
              Página {pagina} de {paginas}
            </Mono>
            {pagina < paginas ? (
              <Boton href={enlace(pagina + 1)} variante="contorno">
                Siguiente
              </Boton>
            ) : (
              <Boton disabled variante="contorno">
                Siguiente
              </Boton>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
