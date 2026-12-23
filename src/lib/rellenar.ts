import { normalizarIsbn } from "./isbn";
import type { LibroEncontrado } from "./open-library";

type Campos = Record<string, string>;
/** Lo que puso la última búsqueda por ISBN. */
export type Puesto = { campos: Campos; isbn?: string };

/**
 * Cómo queda el alta de un título al traer un libro: `campos` son los que hay que escribir e `isbns`, todos los renglones.
 * Se llena lo vacío y se reemplaza lo que puso la búsqueda anterior, para no mezclar dos libros; lo escrito a mano no se toca.
 */
export function rellenar(
  actual: { campos: Campos; isbns: string[] },
  anterior: Puesto | undefined,
  libro: Pick<LibroEncontrado, "isbn" | "campos">,
): { campos: Campos; isbns: string[]; puesto: Puesto } {
  const datos: Campos = libro.campos;
  const campos = Object.fromEntries(
    Object.entries(actual.campos)
      .filter(([k, v]) => !v.trim() || v === anterior?.campos[k])
      .map(([k]) => [k, datos[k] ?? ""]),
  );
  const isbns = actual.isbns.map((v) => (v === anterior?.isbn ? "" : v));
  if (isbns.some((v) => normalizarIsbn(v) === libro.isbn))
    return { campos, isbns, puesto: { campos } };
  const vacio = isbns.findIndex((v) => !v.trim());
  isbns[vacio < 0 ? isbns.length : vacio] = libro.isbn;
  return { campos, isbns, puesto: { campos, isbn: libro.isbn } };
}
