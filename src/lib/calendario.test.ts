import { expect, it } from "vitest";
import { semanasDe, sumarMeses, textoMes, textoRango } from "./calendario";

it("semanasDe: de lunes a domingo, con huecos fuera del mes", () => {
  const diciembre = semanasDe("2026-12");
  expect(diciembre).toHaveLength(5);
  expect(diciembre[0]).toEqual([
    null,
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-06",
  ]);
  expect(diciembre[4]).toEqual([
    "2026-12-28",
    "2026-12-29",
    "2026-12-30",
    "2026-12-31",
    null,
    null,
    null,
  ]);
});

it.each([
  ["2027-02", 4, 28], // empieza en lunes
  ["2028-02", 5, 29], // bisiesto
  ["2027-08", 6, 31], // empieza en domingo
])("semanasDe %s: %i semanas y %i días", (mes, semanas, dias) => {
  const r = semanasDe(mes);
  expect(r).toHaveLength(semanas);
  expect(r.every((s) => s.length === 7)).toBe(true);
  const fechas = r.flat().filter(Boolean);
  expect(fechas).toHaveLength(dias);
  expect(fechas.at(-1)).toBe(`${mes}-${dias}`);
});

it("sumarMeses cruza el año", () => {
  expect(sumarMeses("2026-12", 1)).toBe("2027-01");
  expect(sumarMeses("2027-01", -1)).toBe("2026-12");
  expect(sumarMeses("2026-12", 0)).toBe("2026-12");
});

it("textoMes", () => {
  expect(textoMes("2026-12")).toBe("Diciembre 2026");
});

it("textoRango no se corre de día", () => {
  expect(textoRango("2026-12-21", "2027-01-08")).toBe(
    "Del 21 de diciembre de 2026 al 8 de enero de 2027",
  );
  expect(textoRango("2027-02-01", "2027-02-01")).toBe("1 de febrero de 2027");
});
