import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActualizarSolo } from "@/components/actualizar-solo";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Disponibilidad } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Dato, Encabezado, Seccion, Volver } from "@/components/ui/pagina";
import { ConPista } from "@/components/ui/pista";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  cita,
  DATOS_ANEXOS,
  type DatoAnexo,
  NO_ENCONTRADA,
  pieDeImprenta,
  rutaPropia,
  type Usuario,
  uno,
} from "@/lib/biblioteca";
import { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { puede } from "@/lib/permisos";
import { claveLibro } from "@/lib/prestamos";
import { usuarioSesion } from "@/lib/sesion";
import { listaSolicitud, situacion, tomosDe } from "@/lib/solicitudes";
import { NoPuede } from "../../solicitud/no-puede";
import { Agregar } from "./agregar";

export async function generateMetadata({
  params,
}: PageProps<"/catalogo/[id]">): Promise<Metadata> {
  const t = await obtenerTitulo((await params).id);
  return { title: t?.titulo ?? NO_ENCONTRADA };
}

/** Ficha bibliográfica (RF-51): los 13 elementos en el orden de la biblioteca y los datos anexos, solo los que tienen dato. */
export default async function DetalleTitulo({
  params,
  searchParams,
}: PageProps<"/catalogo/[id]">) {
  const { id } = await params;
  const volver = rutaPropia(uno((await searchParams).volver), "/catalogo");
  const [t, opciones, usuario] = await Promise.all([
    obtenerTitulo(id),
    opcionesCatalogo(),
    usuarioSesion(),
  ]);
  if (!t) notFound();
  const categoria = opciones.categorias.find((c) => c.id === t.categoriaId);
  const vigentes = t.ejemplares.filter((e) => e.estado !== "baja");
  const libres = vigentes.filter((e) => e.estado === "disponible").length;

  const ficha: [string, React.ReactNode][] = [
    ["Número de ficha", <Mono key="ficha">{t.numeroFicha}</Mono>],
    [
      "Clasificación",
      t.clasificacionLcc && (
        <ConPista
          key="lcc"
          texto="Signatura: el código con el que se ubica el libro en la biblioteca."
        >
          <Mono>{t.clasificacionLcc}</Mono>
        </ConPista>
      ),
    ],
    ["Autor principal", t.autorPrincipal],
    [
      "Título y mención de responsabilidad",
      [t.titulo, t.mencionResponsabilidad].filter(Boolean).join(" / "),
    ],
    ...Object.entries(DATOS_ANEXOS).map(
      ([campo, etiqueta]): [string, React.ReactNode] => [
        etiqueta,
        t[campo as DatoAnexo],
      ],
    ),
    ["Edición", t.edicion],
    ["Lugar, editorial y año", pieDeImprenta(t)],
    ["Descripción física", t.descripcionFisica],
    ["Colección o serie", t.coleccionSerie],
    ["Notas", [t.notasGenerales, t.notasContenido].filter(Boolean).join("\n")],
    ["Notas de tesis", t.esTesis && t.notasTesis],
    [
      "ISBN",
      t.isbns.length > 0 &&
        t.isbns.map(({ isbn, nota }) => (
          <span key={isbn} className="block">
            <Mono>{isbn}</Mono>
            {nota && ` (${nota})`}
          </span>
        )),
    ],
    ["Temas", t.materias.join("\n")],
    ["Ejemplares disponibles", `${libres} de ${vigentes.length}`],
    ["Tabla de contenido", t.contenido],
  ];

  return (
    <main className="contenedor flex-1 py-8">
      <Volver href={volver} />
      <div className="grid items-start gap-x-6 gap-y-8 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 items-start gap-5">
          {t.clasificacionLcc && (
            <EtiquetaLomo titulo={t.id} signatura={t.clasificacionLcc} />
          )}
          <div className="min-w-0 flex-1 wrap-anywhere">
            <Encabezado titulo={t.titulo} descripcion={cita(t)} />
          </div>
        </div>

        <Tarjeta
          elemento="aside"
          className="space-y-4 p-6 lg:sticky lg:top-8 lg:col-start-2 lg:row-span-2 lg:row-start-1"
        >
          <p className="font-semibold">
            <Disponibilidad libres={libres} total={vigentes.length} />
          </p>
          <dl>
            <Dato etiqueta="Categoría">{categoria?.nombre}</Dato>
          </dl>
          {categoria && !categoria.permiteDomicilio && (
            <Alerta tono="info">
              Solo uso en la biblioteca: este material no se presta a domicilio.
            </Alerta>
          )}
          {vigentes.length > 0 && (
            <div className="space-y-4 border-t border-base-300 pt-4">
              {usuario ? (
                <Solicitar
                  usuario={usuario}
                  titulo={t.titulo}
                  tomos={tomosDe(t.ejemplares).map((tomo) => ({
                    ...tomo,
                    clave: claveLibro({
                      tituloId: t.id,
                      volumen: tomo.volumen,
                    }),
                  }))}
                />
              ) : (
                <Boton
                  href={`/iniciar-sesion?${new URLSearchParams({ volver: `/catalogo/${t.id}?${new URLSearchParams({ volver })}` })}`}
                  anchoCompleto
                >
                  Iniciar sesión para solicitar
                </Boton>
              )}
            </div>
          )}
        </Tarjeta>

        <div className="min-w-0 space-y-8">
          <Seccion titulo="Ficha bibliográfica">
            <Tarjeta
              elemento="dl"
              className="space-y-3 p-6 wrap-anywhere whitespace-pre-line"
            >
              {ficha
                .filter(([, valor]) => valor)
                .map(([etiqueta, valor]) => (
                  <Dato key={etiqueta} etiqueta={etiqueta}>
                    {valor}
                  </Dato>
                ))}
            </Tarjeta>
          </Seccion>

          {puede(usuario?.rol, "personal") && (
            <Seccion titulo="Ejemplares">
              <Tabla columnas={["Número UTM", "Tomo / copia", "Estado"]}>
                {vigentes.map((e) => (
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
                  </tr>
                ))}
              </Tabla>
            </Seccion>
          )}
        </div>
      </div>
    </main>
  );
}

/** Lo que impide solicitar se dice aquí, antes de que elija libros (RF-18). */
async function Solicitar({
  usuario,
  titulo,
  tomos,
}: {
  usuario: Usuario;
  titulo: string;
  tomos: { clave: string; volumen: string | null; libre: boolean }[];
}) {
  const [s, lista] = await Promise.all([
    situacion(usuario),
    listaSolicitud(usuario.id),
  ]);
  if (s.bloqueo) return <NoPuede {...s} />;
  const maximo = s.parametros["prestamo.max_libros"];
  const claves = lista.map(claveLibro);
  return (
    <>
      <ActualizarSolo />
      {s.fuera && (
        <Alerta tono="warning">
          {s.fuera.texto} Mientras, puedes ir juntando tus libros.
        </Alerta>
      )}
      <Agregar
        titulo={titulo}
        tomos={tomos.map((t) => ({ ...t, enLista: claves.includes(t.clave) }))}
        lleva={lista.length}
        maximo={maximo}
      />
      {lista.length > 0 && (
        <div className="rounded-field bg-base-200 p-3">
          <p className="mb-2" aria-live="polite">
            Llevas{" "}
            <strong className="font-semibold">
              {lista.length} de {maximo}
            </strong>{" "}
            libros. Aún no están apartados.
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton href="/solicitud" variante="contorno" tamano="sm">
              Ver mi solicitud
            </Boton>
            {lista.length < maximo && (
              <Boton href="/catalogo" variante="texto" tamano="sm">
                Seguir buscando
              </Boton>
            )}
          </div>
        </div>
      )}
    </>
  );
}
