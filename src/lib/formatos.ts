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
