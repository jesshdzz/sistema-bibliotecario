import { expect, it } from "vitest";
import { admite, leerCredencial, leerUtm, limpiar } from "./formatos";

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

it("el UTM escaneado queda como se guarda", () => {
  expect(leerUtm(" 0012931\r\n")).toBe("12931");
  expect(leerUtm("8120")).toBe("8120");
  expect(leerUtm("abc 0")).toBe("");
});

it.each([
  ["2022020011", "2022020011"],
  ["2022020011|ICO|7|ACTIVO|2027-08-15", "2022020011"],
  ["https://escolar.example/c?m=2022020011&s=7", "2022020011"],
  ["Matrícula: 2022020011 Matrícula: 2022020011", "2022020011"],
  ["2022020011 2023030042", undefined],
  ["12022020011", undefined],
  ["ana ruiz", undefined],
  ["21649", undefined],
])("de la credencial «%s» sale la matrícula %s", (texto, matricula) => {
  expect(leerCredencial(texto)).toBe(matricula);
});
