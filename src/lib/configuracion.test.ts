import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { codigoDe, validarValor } = await import("./configuracion");

describe("validarValor", () => {
  const base = { etiqueta: "Ingeniería Civil", orden: "1", activo: "1" };

  it("convierte lo que llega del formulario", () => {
    expect(
      validarValor({ ...base, etiqueta: "  Ingeniería Civil " }, "idioma"),
    ).toEqual({
      datos: { etiqueta: "Ingeniería Civil", orden: 1, activo: true },
      errores: {},
    });
  });

  it("sin casilla, el valor queda desactivado", () => {
    const { datos } = validarValor({ etiqueta: "Latín", orden: "" }, "idioma");
    expect(datos).toEqual({ etiqueta: "Latín", orden: null, activo: false });
  });

  it("nombre vacío y orden inválido se señalan en su campo", () => {
    expect(
      validarValor({ etiqueta: " ", orden: "-1" }, "idioma").errores,
    ).toEqual({
      etiqueta: "Escribe un nombre.",
      orden: "Escribe un número entero de 0 a 9999.",
    });
  });

  it("la carrera acepta semestre máximo propio o vacío", () => {
    const semestre = (v: string) =>
      validarValor({ ...base, semestreMax: v }, "carrera");
    expect(semestre("8").datos.semestreMax).toBe(8);
    expect(semestre("").datos.semestreMax).toBeNull();
    expect(semestre("0").errores).toEqual({
      semestreMax: "Escribe un número entero de 1 a 20.",
    });
  });
});

describe("codigoDe", () => {
  it("la carrera usa el código que escribe el personal, en mayúsculas", () => {
    expect(codigoDe("carrera", { codigo: " ico " })).toBe("ICO");
    expect(codigoDe("carrera", { codigo: "I C" })).toBeNull();
    expect(codigoDe("carrera", {})).toBeNull();
  });

  it("los demás catálogos lo derivan del nombre", () => {
    expect(codigoDe("idioma", { etiqueta: "Español" })).toBe("espanol");
    expect(codigoDe("pais", { etiqueta: " Estados Unidos (EE. UU.) " })).toBe(
      "estados_unidos_ee_uu",
    );
    expect(codigoDe("pais", { etiqueta: "¿?" })).toBeNull();
  });
});
