import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Boton } from "@/components/ui/boton";
import { Dato } from "@/components/ui/pagina";
import { Mono } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  DATOS_ANEXOS,
  type DatoAnexo,
  TIPOS,
  TIPOS_AUTOR,
} from "@/lib/biblioteca";
import type { obtenerTitulo, opcionesCatalogo } from "@/lib/catalogo";

/** Ficha para quien no puede editarla: como texto, para leer completos los valores largos, y solo los campos con dato. */
export function FichaTitulo({
  titulo: t,
  opciones,
  fechaCaptura,
  volver,
}: {
  titulo: NonNullable<Awaited<ReturnType<typeof obtenerTitulo>>>;
  opciones: Awaited<ReturnType<typeof opcionesCatalogo>>;
  fechaCaptura: string;
  volver: string;
}) {
  const etiqueta = (
    lista: { codigo: string; etiqueta: string }[],
    codigo: string | null,
  ) => lista.find((v) => v.codigo === codigo)?.etiqueta ?? codigo;

  const secciones: [string, [string, React.ReactNode][]][] = [
    [
      "Ficha",
      [
        ["Título", t.titulo],
        ["Mención de responsabilidad", t.mencionResponsabilidad],
        ["Autor principal", t.autorPrincipal],
        ["Tipo de autor", t.tipoAutor && TIPOS_AUTOR[t.tipoAutor]],
        [
          "Categoría",
          opciones.categorias.find((c) => c.id === t.categoriaId)?.nombre,
        ],
        ["Tipo de material", t.tipo && TIPOS[t.tipo]],
        [
          "Clasificación LCC",
          t.clasificacionLcc && <Mono>{t.clasificacionLcc}</Mono>,
        ],
        ["Fecha de captura", fechaCaptura],
      ],
    ],
    [
      "Publicación",
      [
        ["Edición", t.edicion],
        ["Editorial", t.editorial],
        ["Lugar de publicación", t.lugarPublicacion],
        ["País", etiqueta(opciones.paises, t.paisPublicacion)],
        ["Idioma", etiqueta(opciones.idiomas, t.idioma)],
        ["Fecha de publicación", t.fechaPublicacion],
        ["Pie de imprenta", t.pieImprenta],
        ["Descripción física", t.descripcionFisica],
        ["Colección o serie", t.coleccionSerie],
      ],
    ],
    [
      "Datos anexos",
      Object.entries(DATOS_ANEXOS).map(([campo, etiqueta]) => [
        etiqueta,
        t[campo as DatoAnexo],
      ]),
    ],
    [
      "Notas",
      [
        ["Notas generales", t.notasGenerales],
        ["Notas de contenido", t.notasContenido],
        ["Contenido (índice)", t.contenido],
      ],
    ],
    [
      "Tesis",
      t.esTesis
        ? [
            ["Carrera", etiqueta(opciones.carreras, t.carrera) ?? "—"],
            ["Notas de tesis", t.notasTesis],
          ]
        : [],
    ],
    [
      "ISBN y temas",
      [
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
        ["Encabezamientos de materia (temas)", t.materias.join("\n")],
      ],
    ],
  ];

  return (
    <Tarjeta className="flex flex-col gap-6 p-6 sm:flex-row">
      {t.clasificacionLcc && <EtiquetaLomo signatura={t.clasificacionLcc} />}
      <div className="min-w-0 flex-1 space-y-6">
        {secciones.map(([nombre, campos]) => {
          const conDato = campos.filter(([, valor]) => valor);
          return (
            conDato.length > 0 && (
              <div key={nombre}>
                <h3 className="text-lg font-semibold">{nombre}</h3>
                <dl
                  className={`mt-3 grid gap-x-6 gap-y-3 wrap-anywhere whitespace-pre-line ${nombre === "Notas" ? "" : "sm:grid-cols-2"}`.trim()}
                >
                  {conDato.map(([campo, valor]) => (
                    <Dato key={campo} etiqueta={campo}>
                      {valor}
                    </Dato>
                  ))}
                </dl>
              </div>
            )
          );
        })}
        <div className="flex justify-end">
          <Boton href={volver} variante="texto">
            Volver
          </Boton>
        </div>
      </div>
    </Tarjeta>
  );
}
