import { z } from "zod";
import { fechaPublicacionValida } from "./fecha-publicacion";
import { isbnValido, normalizarIsbn } from "./isbn";

// Open Library considera antigua esta consulta y podría retirarla; es la única que trae todo en una petición.
const URL_LIBROS = "https://openlibrary.org/api/books";

const Detalle = z.object({
  title: z.string(),
  subtitle: z.string().optional(),
  authors: z.array(z.object({ name: z.string().optional() })).optional(),
  by_statement: z.string().optional(),
  publishers: z.array(z.string()).optional(),
  publish_places: z.array(z.string()).optional(),
  publish_date: z.string().optional(),
  edition_name: z.string().optional(),
  pagination: z.string().optional(),
  number_of_pages: z.number().optional(),
});
const Respuesta = z.record(z.string(), z.object({ details: Detalle }));

type Campo =
  | "mencionResponsabilidad"
  | "autorPrincipal"
  | "edicion"
  | "editorial"
  | "lugarPublicacion"
  | "fechaPublicacion"
  | "descripcionFisica";

export type LibroEncontrado = {
  isbn: string;
  /** Como vienen, separados por punto y coma. */
  autores: string;
  /** Por `name` del formulario de títulos; solo los que traen dato. */
  campos: { titulo: string } & Partial<Record<Campo, string>>;
};

/** Los acentos llegan descompuestos y los textos, con la puntuación que los unía al dato siguiente. */
const limpio = (texto = "") =>
  texto
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[\s:;,/]+$/, "")
    .trim();

/** «Apellido, Nombre». Con más de dos palabras no se sabe dónde empieza el apellido. */
function invertido(nombre = "") {
  const [a, b, ...mas] = nombre.split(" ");
  if (!b || mas.length) return "";
  return a.endsWith(",") ? nombre : `${b}, ${a}`;
}

function convertir(d: z.infer<typeof Detalle>) {
  const nombres = (d.authors ?? []).flatMap((a) => limpio(a.name) || []);
  const autores = nombres.join("; ");
  const anio = d.publish_date?.match(/\d{4}/)?.[0] ?? "";
  // «p. cm.» es de un registro hecho antes de imprimir el libro: no dice cuántas.
  const paginas = /\d/.test(d.pagination ?? "")
    ? limpio(d.pagination)
    : String(d.number_of_pages || "");
  const opcionales: Record<Campo, string> = {
    mencionResponsabilidad: limpio(d.by_statement) || autores,
    autorPrincipal: invertido(nombres[0]),
    edicion: limpio(d.edition_name),
    editorial: limpio(d.publishers?.[0]),
    lugarPublicacion: limpio(d.publish_places?.[0]),
    fechaPublicacion: fechaPublicacionValida(anio) ? anio : "",
    descripcionFisica: paginas.replace(/^\d+$/, "$& p."),
  };
  return {
    autores,
    campos: {
      titulo: [d.title, d.subtitle].map(limpio).filter(Boolean).join(" : "),
      ...Object.fromEntries(Object.entries(opcionales).filter(([, v]) => v)),
    },
  };
}

/** Datos de un libro en Open Library, para rellenar el alta de un título (RF-10). */
export async function buscarPorIsbn(
  texto: string,
): Promise<LibroEncontrado | { error: string }> {
  const isbn = normalizarIsbn(texto);
  if (!isbnValido(isbn))
    return { error: "ISBN no válido. Revisa los dígitos." };
  const contacto = process.env.OPEN_LIBRARY_CONTACTO;
  try {
    const r = await fetch(
      `${URL_LIBROS}?bibkeys=ISBN:${isbn}&format=json&jscmd=details`,
      {
        headers: {
          "User-Agent": `sistema-bibliotecario${contacto ? ` (${contacto})` : ""}`,
        },
        signal: AbortSignal.timeout(5000),
        next: { revalidate: 86_400 },
      },
    );
    if (!r.ok) throw new Error(`Open Library respondió ${r.status}`);
    const libro = Respuesta.parse(await r.json())[`ISBN:${isbn}`];
    return libro
      ? { isbn, ...convertir(libro.details) }
      : { error: "Open Library no tiene este ISBN. Captura los datos a mano." };
  } catch (e) {
    console.error("Open Library:", e);
    return {
      error:
        "No se pudo consultar Open Library. Captura los datos a mano o intenta más tarde.",
    };
  }
}
