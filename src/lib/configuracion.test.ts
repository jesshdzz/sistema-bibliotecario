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

  it("países, idiomas, carreras y obtenciones no llevan números; las categorías sí", () => {
    const etiqueta = "Corea 2";
    for (const c of ["pais", "idioma", "carrera", "obtencion"] as const)
      expect(validarValor({ ...base, etiqueta }, c).errores).toEqual({
        etiqueta: "Usa solo letras, sin números ni símbolos.",
      });
    expect(validarValor({ ...base, etiqueta }, "categoria").errores).toEqual(
      {},
    );
    for (const e of ["Guinea-Bisáu", "Estados Unidos (EE. UU.)"])
      expect(validarValor({ ...base, etiqueta: e }, "pais").errores).toEqual(
        {},
      );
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
  it("la carrera usa el código que escribe el personal, solo con dígitos", () => {
    expect(codigoDe("carrera", { codigo: " 012 " })).toBe("012");
    for (const codigo of ["ICO", "1 2", "1.5", "-1", "1".repeat(11), ""])
      expect(codigoDe("carrera", { codigo })).toBeNull();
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
