import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { bloqueoEjemplar, bloqueoModalidad } = await import("./prestamos");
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
