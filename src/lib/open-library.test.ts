import { afterEach, describe, expect, it, vi } from "vitest";
import { buscarPorIsbn } from "./open-library";

// Respuesta real del 2026-12-23, recortada. Los acentos llegan descompuestos.
const VALLARINO = {
  title: "Exilio interior",
  subtitle: "poemas, 1979-1981",
  authors: [{ key: "/authors/OL197886A", name: "Roberto Vallarino" }],
  by_statement: "Roberto Vallarino.",
  publishers: ["Fondo de Cultura Econo\u0301mica"],
  publish_places: ["Me\u0301xico, D.F"],
  publish_date: "1982",
  edition_name: "1a ed.",
  pagination: "110 p. ; 21 cm.",
  number_of_pages: 110,
};

const responde = (details: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json(details ? { "ISBN:9681610628": { details } } : {}),
    ),
  );

async function campos(cambios: object) {
  responde({ ...VALLARINO, ...cambios });
  const r = await buscarPorIsbn("9681610628");
  if ("error" in r) throw new Error(r.error);
  return r.campos;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("datos del libro", () => {
  it("convierte la ficha completa", async () => {
    responde(VALLARINO);
    expect(await buscarPorIsbn("968-16-1062-8")).toEqual({
      isbn: "9681610628",
      autores: "Roberto Vallarino",
      campos: {
        titulo: "Exilio interior : poemas, 1979-1981",
        mencionResponsabilidad: "Roberto Vallarino.",
        autorPrincipal: "Vallarino, Roberto",
        edicion: "1a ed.",
        editorial: "Fondo de Cultura Econ\u00f3mica",
        lugarPublicacion: "M\u00e9xico, D.F",
        fechaPublicacion: "1982",
        descripcionFisica: "110 p. ; 21 cm.",
      },
    });
  });

  it("solo el título es indispensable", async () => {
    responde({ title: "Eclipse" });
    expect(await buscarPorIsbn("9681610628")).toEqual({
      isbn: "9681610628",
      autores: "",
      campos: { titulo: "Eclipse" },
    });
  });

  it.each([
    ["Juan Peña Razo", undefined],
    ["Shimizu, Yoshiharu", "Shimizu, Yoshiharu"],
    ["Osier", undefined],
  ])("autor principal de «%s»", async (name, esperado) => {
    const c = await campos({ authors: [{ name }] });
    expect(c.autorPrincipal).toBe(esperado);
  });

  it("sin mención de responsabilidad, usa los autores", async () => {
    const c = await campos({
      by_statement: undefined,
      authors: [{ name: "Juan Peña Razo" }, { name: "Yair Shapira" }],
    });
    expect(c.mencionResponsabilidad).toBe("Juan Peña Razo; Yair Shapira");
  });

  it.each([
    ["Mar 16, 1986", "1986"],
    ["July 1984", "1984"],
    ["19--", undefined],
    ["2999", undefined],
    [undefined, undefined],
  ])("año de «%s»", async (publish_date, esperado) => {
    expect((await campos({ publish_date })).fechaPublicacion).toBe(esperado);
  });

  it.each([
    ["xi, 235 p. :", 235, "xi, 235 p."],
    ["2 v. ;", undefined, "2 v."],
    [undefined, 734, "734 p."],
    ["328", 328, "328 p."],
    ["p. cm.", undefined, undefined],
    ["p. cm.", 412, "412 p."],
  ])("paginación «%s»", async (pagination, number_of_pages, esperado) => {
    const c = await campos({ pagination, number_of_pages });
    expect(c.descripcionFisica).toBe(esperado);
  });
});

describe("sin datos", () => {
  it("un ISBN no válido se avisa sin consultar", async () => {
    responde(VALLARINO);
    expect(await buscarPorIsbn("9681610629")).toEqual({
      error: "ISBN no válido. Revisa los dígitos.",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("no encontrado", async () => {
    responde(null);
    expect(await buscarPorIsbn("9681610628")).toEqual({
      error: "Open Library no tiene este ISBN. Captura los datos a mano.",
    });
  });

  it.each([
    [
      "sin red",
      async () => {
        throw new TypeError("fetch failed");
      },
    ],
    ["demasiadas consultas", async () => new Response("{}", { status: 429 })],
    ["HTML", async () => new Response("<html>")],
    [
      "otra forma",
      async () =>
        Response.json({ "ISBN:9681610628": { details: { title: 5 } } }),
    ],
  ])("falla de Open Library: %s", async (_, simulado) => {
    vi.stubGlobal("fetch", vi.fn(simulado));
    const registro = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await buscarPorIsbn("9681610628")).toEqual({
      error:
        "No se pudo consultar Open Library. Captura los datos a mano o intenta más tarde.",
    });
    expect(registro).toHaveBeenCalledOnce();
    registro.mockRestore();
  });
});

it("se identifica con el contacto configurado", async () => {
  vi.stubEnv("OPEN_LIBRARY_CONTACTO", "biblioteca@example.org");
  responde(VALLARINO);
  await buscarPorIsbn("9681610628");
  expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toEqual({
    "User-Agent": "sistema-bibliotecario (biblioteca@example.org)",
  });
});
