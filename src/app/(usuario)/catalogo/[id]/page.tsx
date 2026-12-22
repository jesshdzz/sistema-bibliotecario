import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Disponibilidad } from "@/components/tarjeta-titulo";
import { Alerta } from "@/components/ui/alerta";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Dato, Encabezado, Seccion } from "@/components/ui/pagina";
import { Mono, Tabla } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  cita,
  DATOS_ANEXOS,
  type DatoAnexo,
  NO_ENCONTRADA,
  pieDeImprenta,
} from "@/lib/biblioteca";
import { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";
import { puede } from "@/lib/permisos";
import { usuarioSesion } from "@/lib/sesion";

export async function generateMetadata({
  params,
}: PageProps<"/catalogo/[id]">): Promise<Metadata> {
  const t = await obtenerTitulo((await params).id);
  return { title: t?.titulo ?? NO_ENCONTRADA };
}

/** Ficha bibliográfica (RF-51): los 13 elementos en el orden de la biblioteca y los datos anexos, solo los que tienen dato. */
export default async function DetalleTitulo({
  params,
}: PageProps<"/catalogo/[id]">) {
  const { id } = await params;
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
      t.clasificacionLcc && <Mono key="lcc">{t.clasificacionLcc}</Mono>,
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
    <main className="contenedor flex-1 py-8 space-y-6">
      <nav aria-label="Ruta" className="breadcrumbs text-sm">
        <ul>
          <li>
            <Link href="/catalogo">Catálogo</Link>
          </li>
          <li>
            <span className="truncate">{t.titulo}</span>
          </li>
        </ul>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px] items-start">
        <div className="space-y-8 min-w-0">
          <div className="flex items-start gap-5">
            {t.clasificacionLcc && (
              <EtiquetaLomo signatura={t.clasificacionLcc} />
            )}
            <div className="min-w-0 flex-1 wrap-anywhere">
              <Encabezado titulo={t.titulo} descripcion={cita(t)} />
            </div>
          </div>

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

          {/* El UTM de cada ejemplar solo lo ve el personal (Q16). */}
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

        <Tarjeta elemento="aside" className="p-6 space-y-4">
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
          {/* shortcut: sin botón «Solicitar préstamo»; agregarlo cuando la solicitud se guarde (RF-18). */}
        </Tarjeta>
      </div>
    </main>
  );
}
