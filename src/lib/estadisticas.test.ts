import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", async () => ({
  db: {},
  schema: await import("@/db/schema"),
}));

const { completar, leerFiltros, VISTAS } = await import("./estadisticas");

describe("leerFiltros", () => {
  it("sin criterios cuenta títulos por año y muestra todo", () => {
    expect(leerFiltros({}, true)).toEqual({
      contar: "titulos",
      agrupar: "anio",
      ver: Object.keys(VISTAS),
    });
  });

  it("lee los criterios válidos", () => {
    const sp = {
      contar: "ejemplares",
      agrupar: "mes",
      categoria: "3f0e8a52-7d0b-4c5e-9d0a-0d6c0b1f2a3b",
      lcc: " QA76 ",
      capturaDesde: "2025-01-01",
      capturaHasta: "2025-12-31",
      estado: "baja",
    };
    expect(leerFiltros({ ...sp, ver: ["temas", "altas"] }, true)).toEqual({
      ...sp,
      lcc: "QA76",
      ver: ["altas", "temas"],
    });
    expect(leerFiltros({ ver: "temas" }, true).ver).toEqual(["temas"]);
  });

  it("descarta lo que PostgreSQL rechazaría o no existe", () => {
    expect(
      leerFiltros(
        {
          contar: "x",
          agrupar: "x",
          categoria: "x",
          capturaDesde: "0000-01-01",
          capturaHasta: "2025-02-30",
          estado: "x",
          ver: ["x"],
        },
        true,
      ),
    ).toEqual(leerFiltros({}, true));
  });

  it("los motivos de baja son texto libre: solo los ve el personal", () => {
    expect(leerFiltros({}, false).ver).not.toContain("bajas");
    expect(leerFiltros({ ver: "bajas" }, false).ver).not.toContain("bajas");
  });
});

describe("completar", () => {
  it("ordena y agrega en cero los periodos sin datos; lo que no tiene fecha queda fuera", () => {
    expect(
      completar([
        { clave: 2004, total: 5 },
        { clave: null, total: 9 },
        { clave: 2001, total: 3 },
      ]),
    ).toEqual([
      { clave: 2001, total: 3 },
      { clave: 2002, total: 0 },
      { clave: 2003, total: 0 },
      { clave: 2004, total: 5 },
    ]);
  });

  it("sin fechas no hay serie", () => {
    expect(completar([])).toEqual([]);
    expect(completar([{ clave: null, total: 2 }])).toEqual([]);
  });
});
