import Form from "next/form";
import Link from "next/link";
import { FiltroCategoria } from "@/components/filtros-catalogo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo, Entrada, Selector } from "@/components/ui/campo";
import { Fundido } from "@/components/ui/movimiento";
import { Seccion } from "@/components/ui/pagina";
import { Paginacion } from "@/components/ui/paginacion";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Cifra } from "@/components/ui/tarjeta";
import {
  fecha,
  leerPagina,
  MODALIDADES,
  TIPOS_USUARIO,
  uno,
} from "@/lib/biblioteca";
import { opcionesFiltro } from "@/lib/busqueda";
import {
  estadisticasPrestamos,
  type FiltrosPrestamos,
  huecoRegistro,
  leerFiltrosPrestamos,
  TITULOS_POR_PAGINA,
  textoUltimo,
  titulosSinPrestamos,
} from "@/lib/circulacion";
import { getParametro } from "@/lib/parametros";
import { Barras, Grafica, numero, Serie } from "./graficas";

const LISTA = "titulos-sin-prestamos";

const ruta = (f: FiltrosPrestamos, pagina: number) =>
  `/admin/estadisticas?${new URLSearchParams({
    ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)),
    pagina: String(pagina),
  })}#${LISTA}`;

const porcentaje = (fraccion: number) =>
  fraccion > 0 && fraccion < 0.005
    ? "< 1 %"
    : `${Math.round(fraccion * 100)} %`;

const Opciones = ({
  todos,
  valores,
}: {
  todos: string;
  valores: Record<string, string>;
}) => (
  <>
    <option value="">{todos}</option>
    {Object.entries(valores).map(([valor, etiqueta]) => (
      <option key={valor} value={valor}>
        {etiqueta}
      </option>
    ))}
  </>
);

export async function Prestamos({
  sp,
  enlaza,
}: {
  sp: Record<string, string | string[] | undefined>;
  enlaza: boolean;
}) {
  const f = leerFiltrosPrestamos(sp);
  const pagina = leerPagina(uno(sp.pagina));
  const [r, sinPrestamos, opciones, completoDesde] = await Promise.all([
    estadisticasPrestamos(f),
    titulosSinPrestamos(f, pagina),
    opcionesFiltro(),
    getParametro("prestamo.registro_completo_desde"),
  ]);
  const hueco = huecoRegistro(f, completoDesde);
  const clave = JSON.stringify(f);

  const partes = (
    filas: { clave: string | null; total: number }[],
    nombres: Record<string, string>,
  ) =>
    filas.map(({ clave, total }) => ({
      clave: clave ?? "",
      etiqueta: clave === null ? "Sin dato" : nombres[clave],
      total,
      nota: porcentaje(total / r.total),
    }));
  const enlace = (id: string, titulo: string) =>
    enlaza ? (
      <Link
        href={`/admin/catalogo/${id}?${new URLSearchParams({ volver: ruta(f, pagina) })}`}
        data-sentido="adelante"
        className="link link-hover"
      >
        {titulo}
      </Link>
    ) : (
      titulo
    );

  return (
    <>
      <div className="space-y-4">
        <h2 className="sr-only">Préstamos</h2>
        {/* key: al cambiar los filtros se vuelve a montar y los campos coinciden con la URL */}
        <Form
          key={clave}
          action="/admin/estadisticas"
          className="tarjeta space-y-2 p-4"
        >
          <div className="grid items-start gap-x-4 sm:grid-cols-2 xl:grid-cols-4">
            <Campo etiqueta="Prestado desde">
              <Entrada type="date" name="desde" defaultValue={f.desde} />
            </Campo>
            <Campo etiqueta="Prestado hasta">
              <Entrada type="date" name="hasta" defaultValue={f.hasta} />
            </Campo>
            <Campo etiqueta="Agrupar por">
              <Selector name="agrupar" defaultValue={f.agrupar}>
                <option value="anio">Año</option>
                <option value="mes">Mes</option>
              </Selector>
            </Campo>
            <Campo etiqueta="Modalidad">
              <Selector name="modalidad" defaultValue={f.modalidad ?? ""}>
                <Opciones todos="Todas" valores={MODALIDADES} />
              </Selector>
            </Campo>
            <Campo etiqueta="Tipo de usuario">
              <Selector name="tipo" defaultValue={f.tipo ?? ""}>
                <Opciones todos="Todos" valores={TIPOS_USUARIO} />
              </Selector>
            </Campo>
            <FiltroCategoria b={f} opciones={opciones} />
            <Campo etiqueta="Clasificación">
              <Entrada
                name="lcc"
                mono
                placeholder="QA76.73"
                defaultValue={f.lcc}
              />
            </Campo>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {clave !== JSON.stringify(leerFiltrosPrestamos({})) && (
              <Boton href="/admin/estadisticas" variante="texto">
                Limpiar
              </Boton>
            )}
            <Boton type="submit">Aplicar</Boton>
          </div>
        </Form>

        {hueco && (
          <Alerta tono="warning">
            Faltan préstamos {hueco}: el sistema anterior dejó de registrar la
            mayoría. Las cifras de esas fechas no miden cuánto se usó la
            biblioteca.
          </Alerta>
        )}

        <Fundido clave={clave}>
          <ul className="mb-4 grid gap-4 sm:grid-cols-3">
            <li>
              <Cifra
                etiqueta="Libros prestados"
                valor={numero(r.total)}
                nota={
                  r.heredados
                    ? `${numero(r.heredados)} en el sistema anterior`
                    : undefined
                }
              />
            </li>
            <li>
              <Cifra
                etiqueta="Títulos con préstamos"
                valor={numero(r.titulos)}
              />
            </li>
            <li>
              <Cifra
                etiqueta="Títulos sin préstamos, con ejemplares vigentes"
                valor={numero(sinPrestamos.total)}
                nota="Ver la lista"
                href={`#${LISTA}`}
              />
            </li>
          </ul>

          <div className="grid gap-4 lg:grid-cols-2">
            <Serie
              titulo="Préstamos"
              nota={`Libros prestados, por fecha de entrega.${
                f.agrupar === "anio" && r.serie.some((x) => x.clave === 2004)
                  ? " 2004 solo incluye de octubre a diciembre."
                  : ""
              }`}
              agrupar={f.agrupar}
              filas={r.serie}
            />
            <Grafica
              titulo="Por modalidad"
              nota="Libros prestados y parte del total."
            >
              <Barras filas={partes(r.modalidad, MODALIDADES)} />
            </Grafica>
            <Grafica
              titulo="Por tipo de usuario"
              nota="El tipo que tenía la persona al recibir el libro."
            >
              <Barras filas={partes(r.tipo, TIPOS_USUARIO)} />
            </Grafica>
            <Grafica
              titulo="Por categoría"
              nota="Libros prestados y parte del total."
            >
              <Barras
                filas={partes(
                  r.categoria,
                  Object.fromEntries(
                    opciones.categorias.map((c) => [c.id, c.nombre]),
                  ),
                )}
              />
            </Grafica>
            <Grafica
              titulo="Devoluciones a tiempo"
              nota="Solo préstamos de este sistema: el anterior no guardaba la fecha de vencimiento."
            >
              {r.devueltos > 0 ? (
                <>
                  <p className="text-3xl font-semibold">
                    {porcentaje(r.aTiempo / r.devueltos)}
                  </p>
                  <div
                    aria-hidden="true"
                    className="mt-3 h-2.5 rounded-full bg-primary/15"
                  >
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${(r.aTiempo / r.devueltos) * 100}%` }}
                    />
                  </div>
                  <p className="mt-3 text-sm text-base-content/70">
                    {numero(r.aTiempo)} de {numero(r.devueltos)} libros
                    devueltos.
                  </p>
                </>
              ) : (
                <p className="text-base-content/70">
                  No hay devoluciones de préstamos de este sistema con estos
                  filtros.
                </p>
              )}
              {r.vencidos > 0 && (
                <p className="mt-1 text-sm text-base-content/70">
                  Aparte, vencidos y sin devolver: {numero(r.vencidos)}.
                </p>
              )}
            </Grafica>
            <Grafica
              ancha
              titulo="Títulos más prestados"
              nota="Libros prestados por título; los diez primeros."
            >
              <Barras
                dosColumnas
                filas={r.masPrestados.map(({ id, titulo, autor, total }) => ({
                  clave: id,
                  etiqueta: (
                    <>
                      {enlace(id, titulo)}
                      {autor && (
                        <span className="block text-sm text-base-content/70">
                          {autor}
                        </span>
                      )}
                    </>
                  ),
                  total,
                }))}
              />
            </Grafica>
          </div>
        </Fundido>
      </div>

      <div id={LISTA} className="scroll-mt-6">
        <Seccion titulo="Títulos sin préstamos">
          <p className="mb-4 max-w-[68ch]">
            <span className="font-semibold">{numero(sinPrestamos.total)}</span>{" "}
            títulos con ejemplares vigentes que no se prestaron con estos
            filtros, en orden de clasificación.
            {f.hasta && " No cuenta los capturados después del periodo."}
          </p>
          {hueco && (
            <Alerta tono="warning" className="mb-4">
              Un título puede estar en esta lista y sí haberse prestado: faltan
              préstamos {hueco}. No des de baja un libro solo por aparecer aquí.
            </Alerta>
          )}
          <Fundido clave={`${clave}|${pagina}`}>
            <Tabla
              columnas={[
                "Clasificación",
                "Título",
                "Ficha",
                "Último préstamo",
                "Fecha de captura",
              ]}
            >
              {sinPrestamos.filas.map((t) => (
                <tr key={t.id}>
                  <td>
                    {t.clasificacionLcc ? (
                      <Mono>{t.clasificacionLcc}</Mono>
                    ) : (
                      <span className="text-base-content/70">
                        Sin clasificación
                      </span>
                    )}
                  </td>
                  <td className="min-w-64">
                    <p className="font-medium">{enlace(t.id, t.titulo)}</p>
                    <p className="text-base-content/70">{t.autor}</p>
                  </td>
                  <td>
                    <Mono>{t.numeroFicha}</Mono>
                  </td>
                  <td className="whitespace-nowrap">{textoUltimo(t.ultimo)}</td>
                  <td className="whitespace-nowrap">
                    {fecha(t.creadoEn.toISOString())}
                  </td>
                </tr>
              ))}
            </Tabla>
          </Fundido>
          <Paginacion
            pagina={pagina}
            total={sinPrestamos.total}
            porPagina={TITULOS_POR_PAGINA}
            enlace={(n) => ruta(f, n)}
          />
        </Seccion>
      </div>
    </>
  );
}
