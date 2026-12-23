import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", async () => ({
  db: {},
  schema: await import("@/db/schema"),
}));

const {
  hayFiltros,
  leerBusqueda,
  ordenEfectivo,
  palabras,
  pareceIsbn,
  rutaBusqueda,
} = await import("./busqueda");

describe("leerBusqueda", () => {
  it("recorta, quita vacíos y toma el primer valor repetido", () => {
    expect(
      leerBusqueda({ q: "  redes ", autor: "", lcc: ["QA", "PQ"] }, false),
    ).toEqual({ interno: false, pagina: 1, q: "redes", lcc: "QA" });
  });

  it("en la búsqueda pública descarta los criterios y órdenes del personal", () => {
    const sp = {
      ficha: "12",
      capturadoPor: "x",
      capturaDesde: "2026-01-01",
      capturaHasta: "2026-02-01",
      orden: "captura",
      otro: "y",
    };
    expect(leerBusqueda(sp, false)).toEqual({ interno: false, pagina: 1 });
    expect(leerBusqueda(sp, true)).toMatchObject({
      interno: true,
      ficha: "12",
      orden: "captura",
    });
    expect(leerBusqueda(sp, true)).not.toHaveProperty("otro");
  });

  it("acota la página y el largo del texto", () => {
    expect(leerBusqueda({ pagina: "-3" }, false).pagina).toBe(1);
    expect(leerBusqueda({ pagina: "9".repeat(30) }, false).pagina).toBe(10_000);
    expect(leerBusqueda({ q: "a".repeat(500) }, false).q).toHaveLength(200);
  });

  it("acepta ambos sentidos del orden; los del personal, solo en la búsqueda interna", () => {
    expect(leerBusqueda({ orden: "fecha-asc" }, false).orden).toBe("fecha-asc");
    expect(leerBusqueda({ orden: "ficha-asc" }, true).orden).toBe("ficha-asc");
    expect(leerBusqueda({ orden: "ficha-asc" }, false)).not.toHaveProperty(
      "orden",
    );
  });

  it("ignora un orden inventado", () => {
    expect(leerBusqueda({ orden: "; drop table" }, true)).not.toHaveProperty(
      "orden",
    );
  });
});

it("ordenEfectivo: relevancia solo si hay texto que comparar", () => {
  const orden = (sp: Record<string, string>, interno = false) =>
    ordenEfectivo(leerBusqueda(sp, interno));
  expect(orden({ q: "redes" })).toBe("relevancia");
  expect(orden({ orden: "relevancia" })).toBe("titulo");
  expect(orden({})).toBe("titulo");
  expect(orden({}, true)).toBe("ficha");
  expect(orden({ q: "redes", orden: "fecha" })).toBe("fecha");
});

it("los filtros de personas, materia y editorial son públicos y ordenan por relevancia", () => {
  for (const c of [
    "coautor",
    "colaborador",
    "traductor",
    "editor",
    "coordinador",
    "materia",
    "editorial",
  ]) {
    const b = leerBusqueda({ [c]: " x " }, false);
    expect(b).toMatchObject({ [c]: "x" });
    expect(ordenEfectivo(b)).toBe("relevancia");
  }
});

it("rutaBusqueda conserva los filtros y cambia la página", () => {
  const b = leerBusqueda({ q: "c++ y más", disponibles: "1" }, false);
  expect(rutaBusqueda("/catalogo", b, 2)).toBe(
    "/catalogo?q=c%2B%2B+y+m%C3%A1s&disponibles=1&pagina=2",
  );
});

it("rutaBusqueda quita un criterio que llega vacío", () => {
  const b = leerBusqueda({ q: "redes", autor: "tanenbaum" }, false);
  expect(rutaBusqueda("/catalogo", { ...b, autor: undefined }, 1)).toBe(
    "/catalogo?q=redes&pagina=1",
  );
});

it("hayFiltros no cuenta el orden ni la página", () => {
  expect(
    hayFiltros(leerBusqueda({ orden: "titulo", pagina: "2" }, false)),
  ).toBe(false);
  expect(hayFiltros(leerBusqueda({ disponibles: "1" }, false))).toBe(true);
});

it("palabras: sin signos, sin repetir y con tope", () => {
  expect(palabras("García Márquez, Gabriel (1967). ¿C++?")).toEqual([
    "García",
    "Márquez",
    "Gabriel",
    "1967",
    "C++",
  ]);
  expect(palabras("redes redes")).toEqual(["redes"]);
  expect(palabras("¿? %_\\")).toEqual([]);
  expect(
    palabras(Array.from({ length: 50 }, (_, i) => `p${i}`).join(" ")),
  ).toHaveLength(12);
});

it("pareceIsbn: un trozo de ISBN de al menos 4 cifras, con o sin guiones", () => {
  for (const t of ["96838", "968-38", "968 380 932 4", "0-306-40615-x"])
    expect(pareceIsbn(t)).toBe(true);
  for (const t of ["", "123", "redes", "QA76", "96838%", "x"])
    expect(pareceIsbn(t)).toBe(false);
});
