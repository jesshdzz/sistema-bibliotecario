/** Caracteres que no van en cada tipo de campo. Autor, editorial, edición o tema no tienen: llevan números legítimos («1er Congreso», «Siglo XXI, 2a ed.»). */
const NO_ADMITE = {
  digitos: /[^0-9]/g,
  isbn: /[^0-9Xx\s-]/g,
  /** Fecha de publicación: «1991», «c1991» o «s.f.». */
  anio: /[^0-9cCsSfF.]/g,
  /** Nombres de personas, países, idiomas… */
  nombre: /[^\p{L}\p{M}\s.,'’()-]/gu,
  sinDigitos: /[0-9]/g,
} as const;
export type Admite = keyof typeof NO_ADMITE;

/** El campo lo aplica mientras se escribe o se pega. */
export const limpiar = (tipo: Admite, texto: string) =>
  texto.replace(NO_ADMITE[tipo], "");

/** El servidor lo comprueba al guardar. */
export const admite = (tipo: Admite, texto: string) =>
  limpiar(tipo, texto) === texto;

/** El número de un ejemplar como lo manda el lector o se teclea: sin espacios ni ceros a la izquierda, como se guarda. */
export const leerUtm = (texto: string) =>
  limpiar("digitos", texto).replace(/^0+/, "");

/**
 * La matrícula que trae el texto de una credencial.
 * shortcut: toma los únicos 10 dígitos seguidos; cuando se conozca el formato del QR (Q22), leerlo como es.
 */
export function leerCredencial(texto: string) {
  const matriculas = new Set(texto.match(/(?<!\d)\d{10}(?!\d)/g));
  return matriculas.size === 1 ? [...matriculas][0] : undefined;
}

/** Lo escrito en un buscador. PostgreSQL no admite el carácter nulo en un texto. */
export const textoBuscado = (q = "") => q.replaceAll("\0", "").trim();

/** Patrón de `ilike` para un texto en cualquier parte, con sus comodines como letras. */
export const contiene = (texto: string) =>
  `%${texto.replace(/[\\%_]/g, "\\$&")}%`;
