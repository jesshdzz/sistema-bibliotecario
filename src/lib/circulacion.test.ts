import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", async () => ({
  db: {},
  schema: await import("@/db/schema"),
}));

const { huecoRegistro, leerFiltrosPrestamos, textoUltimo } = await import(
  "./circulacion"
);

describe("leerFiltrosPrestamos", () => {
  it("sin criterios es todo el historial, por año", () => {
    expect(leerFiltrosPrestamos({})).toEqual({ agrupar: "anio" });
  });

  it("lee los criterios válidos", () => {
    const f = {
      desde: "2019-01-01",
      hasta: "2019-12-31",
      agrupar: "mes",
      modalidad: "sala",
      tipo: "profesor",
      categoria: "3f0e8a52-7d0b-4c5e-9d0a-0d6c0b1f2a3b",
    };
    expect(leerFiltrosPrestamos({ ...f, lcc: " QA76 " })).toEqual({
      ...f,
      lcc: "QA76",
    });
  });

  it("descarta lo que PostgreSQL rechazaría o no existe", () => {
    expect(
      leerFiltrosPrestamos({
        desde: "2019",
        hasta: "2019-02-30",
        agrupar: "x",
        modalidad: "x",
        tipo: "trabajador",
        categoria: "x",
      }),
    ).toEqual(leerFiltrosPrestamos({}));
  });
});

describe("huecoRegistro", () => {
  const HOY = "2026-12-27";
  const A_HOY = "de 2020 a hoy";
  const AL_3 = "entre 2020 y el 3 nov 2026";
  it.each([
    ["todo el historial", {}, "", A_HOY],
    ["antes del hueco", { hasta: "2019-12-31" }, "", undefined],
    ["toca su primer día", { hasta: "2020-01-01" }, "", A_HOY],
    ["solo hoy", { desde: HOY }, "", A_HOY],
    ["todavía no llega", { desde: "2026-12-28" }, "", undefined],
    ["todo, ya completo", {}, "2026-11-03", AL_3],
    ["toca su último día", { desde: "2026-11-02" }, "2026-11-03", AL_3],
    ["después del hueco", { desde: "2026-11-03" }, "2026-11-03", undefined],
    ["sin hueco", {}, "2020-01-01", undefined],
  ])("%s", (_, periodo, completoDesde, esperado) => {
    expect(huecoRegistro(periodo, completoDesde, HOY)).toBe(esperado);
  });
});

it("sin préstamos no dice «nunca»: el registro empieza en octubre de 2004", () => {
  expect(textoUltimo(null)).toBe("Ninguno desde 2004");
  expect(textoUltimo(new Date("2019-01-01T05:30Z"))).toBe("31 dic 2018");
});
