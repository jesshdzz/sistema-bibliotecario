const LCC = /^([A-Z]{1,3})\s*(\d+)(\.\d+)?\s*(.*)$/;

/** Letras de clase (1-3) y número al inicio; validación laxa (spec 02, sección 2). */
export const lccParsea = (lcc: string): boolean =>
  LCC.test(lcc.toUpperCase().trim());

/**
 * Clave de orden para `titulo.clasificacion_lcc_orden`: letras de clase en mayúscula y
 * número de clase con relleno, para que `PQ999` ordene antes que `PQ2226`.
 * Si el texto no parsea, devuelve el texto en mayúsculas y recortado.
 */
export function ordenLcc(lcc: string): string {
  const texto = lcc.toUpperCase().trim();
  const m = texto.match(LCC);
  if (!m) return texto;
  const [, letras, entero, decimal = "", resto] = m;
  const cutters = resto.replace(/\./g, "").replace(/\s+/g, " ").trim();
  return `${letras.padEnd(3, " ")}${entero.padStart(4, "0")}${decimal} ${cutters}`;
}
