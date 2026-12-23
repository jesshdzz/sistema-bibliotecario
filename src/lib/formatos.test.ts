import { expect, it } from "vitest";
import { admite, limpiar } from "./formatos";

it.each([
  ["digitos", " 2022-020011a", "2022020011"],
  ["isbn", "ISBN: 978-607-12 x", " 978-607-12 x"],
  ["anio", "año c1991", "c1991"],
  ["nombre", "Côte d’Ivoire 2 (EE. UU.)@", "Côte d’Ivoire  (EE. UU.)"],
  ["sinDigitos", "[S. l.] : 224 P.", "[S. l.] :  P."],
] as const)("%s: de «%s» queda «%s»", (tipo, texto, limpio) => {
  expect(limpiar(tipo, texto)).toBe(limpio);
  expect(admite(tipo, texto)).toBe(false);
  expect(admite(tipo, limpio)).toBe(true);
});
