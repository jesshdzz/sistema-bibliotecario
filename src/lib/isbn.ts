export const normalizarIsbn = (texto: string) =>
  texto.replace(/[-\s]/g, "").toUpperCase();

/** Tiene forma de ISBN-10 o ISBN-13 sin guiones, aunque el dígito verificador no cuadre: hay libros con el ISBN mal impreso. */
export const formaIsbn = (isbn: string) =>
  /^(\d{9}[\dX]|97[89]\d{10})$/.test(isbn);

/** ISBN-10 o ISBN-13 sin guiones, con dígito verificador correcto. */
export function isbnValido(isbn: string): boolean {
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const suma = [...isbn].reduce(
      (acc, c, i) => acc + (c === "X" ? 10 : Number(c)) * (10 - i),
      0,
    );
    return suma % 11 === 0;
  }
  if (/^97[89]\d{10}$/.test(isbn)) {
    const suma = [...isbn].reduce(
      (acc, c, i) => acc + Number(c) * (i % 2 ? 3 : 1),
      0,
    );
    return suma % 10 === 0;
  }
  return false;
}
