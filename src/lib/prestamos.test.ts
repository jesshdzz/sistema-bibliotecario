import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { bloqueoEjemplar, bloqueoModalidad, revisarEscaneo } = await import(
  "./prestamos"
);
const { PARAMETROS } = await import("./parametros");

const libro = (cambios = {}) => ({
  numeroUtm: "8120",
  estado: "disponible" as const,
  categoria: "Consulta",
  permiteDomicilio: true,
  permiteFotocopia: true,
  ...cambios,
});

describe("qué ejemplar se puede prestar", () => {
  it.each([
    ["apartado", "El 8120 está apartado."],
    ["prestado", "El 8120 está en préstamo."],
    ["en_sala", "El 8120 se está usando en sala."],
    ["no_disponible", "El 8120 está en reparación o revisión."],
    ["baja", "El 8120 está dado de baja."],
  ] as const)("%s no", (estado, mensaje) => {
    expect(bloqueoEjemplar(libro({ estado }), "sala")).toBe(mensaje);
    // Al escanear antes de elegir la modalidad también se avisa.
    expect(bloqueoEjemplar(libro({ estado }))).toBe(mensaje);
  });

  it("la categoría decide si sale a domicilio y si se fotocopia; en sala, siempre", () => {
    const cerrado = libro({ permiteDomicilio: false, permiteFotocopia: false });
    expect(bloqueoEjemplar(cerrado, "domicilio")).toBe(
      "El 8120 es de Consulta: no sale a domicilio.",
    );
    expect(bloqueoEjemplar(cerrado, "fotocopia")).toBe(
      "El 8120 es de Consulta: no se puede fotocopiar.",
    );
    expect(bloqueoEjemplar(cerrado, "sala")).toBeUndefined();
    expect(bloqueoEjemplar(cerrado)).toBeUndefined();
    for (const m of ["domicilio", "sala", "fotocopia"] as const)
      expect(bloqueoEjemplar(libro(), m)).toBeUndefined();
  });
});

it("la modalidad depende del tipo de usuario", () => {
  const { defecto } = PARAMETROS["usuarios.modalidades_por_tipo"];
  const permitidas = defecto as Parameters<typeof bloqueoModalidad>[2];
  expect(bloqueoModalidad("publico", "domicilio", permitidas)).toBe(
    "Una cuenta de tipo Público no puede pedir a domicilio.",
  );
  expect(bloqueoModalidad("publico", "sala", permitidas)).toBeUndefined();
  expect(bloqueoModalidad("alumno", "domicilio", permitidas)).toBeUndefined();
});

describe("lo escaneado para prestar", () => {
  const estante = ["1", "2", "3", "4"].map((numeroUtm) => ({
    ...libro({ numeroUtm }),
    id: `e${numeroUtm}`,
    titulo: `Libro ${numeroUtm}`,
  }));
  const revisar = (...utms: string[]) => {
    const { libros, avisos } = revisarEscaneo(utms, estante, 3);
    return [libros.map((l) => l.numeroUtm), avisos];
  };

  it("entran en el orden en que se escanearon", () => {
    expect(revisar("3", "1")).toEqual([["3", "1"], []]);
    expect(revisar()).toEqual([[], []]);
  });

  it("un número desconocido o repetido no entra, y se dice", () => {
    expect(revisar("1", "99", "1")).toEqual([
      ["1"],
      [
        {
          utm: "99",
          tono: "error",
          texto: "No hay ningún libro con el número 99",
          detalle: "Revisa la etiqueta o búscalo en Libros.",
          desconocido: true,
        },
        {
          utm: "1",
          tono: "warning",
          texto: "Ya está en la papeleta",
          detalle: "Libro 1",
        },
      ],
    ]);
  });

  it("uno que no está disponible no entra ni ocupa lugar", () => {
    const { libros, avisos } = revisarEscaneo(
      ["1", "2"],
      [{ ...estante[0], estado: "prestado" }, estante[1]],
      1,
    );
    expect(libros.map((l) => l.numeroUtm)).toEqual(["2"]);
    expect(avisos).toEqual([
      {
        utm: "1",
        tono: "error",
        texto: "Está en préstamo",
        detalle: "Libro 1, 1. No entró a la papeleta.",
      },
    ]);
  });

  it("uno de más no entra", () => {
    expect(revisar("1", "2", "3", "4")).toEqual([
      ["1", "2", "3"],
      [
        {
          utm: "4",
          tono: "error",
          texto: "Ya lleva 3 libros",
          detalle: "Libro 4 no entró. Quita uno si prefiere este.",
        },
      ],
    ]);
  });
});
