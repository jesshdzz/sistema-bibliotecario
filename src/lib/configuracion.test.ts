import { describe, expect, it, vi } from "vitest";
import type { TipoNoHabil } from "./biblioteca";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { agruparNoHabiles, codigoDe, validarRango, validarValor } = await import(
  "./configuracion"
);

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

const filas = (tipo: TipoNoHabil, motivo: string, ...fechas: string[]) =>
  fechas.map((fecha) => ({ fecha, tipo, motivo }));

it("agrupa las fechas seguidas con el mismo tipo y motivo", () => {
  expect(
    agruparNoHabiles([
      ...filas("vacaciones", "Invierno", "2027-12-31", "2028-01-01"),
      ...filas("suspension", "Paro", "2028-01-02"), // otro motivo
      ...filas("otro", "Paro", "2028-01-03"), // otro tipo
      ...filas("otro", "Obra", "2028-02-28", "2028-02-29", "2028-03-01"), // bisiesto
      ...filas("otro", "Obra", "2028-03-03"), // hueco
    ]).map((g) => Object.values(g)),
  ).toEqual([
    ["2027-12-31", "2028-01-01", "vacaciones", "Invierno", 2],
    ["2028-01-02", "2028-01-02", "suspension", "Paro", 1],
    ["2028-01-03", "2028-01-03", "otro", "Paro", 1],
    ["2028-02-28", "2028-03-01", "otro", "Obra", 3],
    ["2028-03-03", "2028-03-03", "otro", "Obra", 1],
  ]);
  expect(agruparNoHabiles([])).toEqual([]);
});

it.each([
  [
    "un día",
    {
      del: "2027-02-01",
      al: "2027-02-01",
      motivo: " Constitución ",
      tipo: "otro",
    },
    {},
  ],
  [
    "366 días",
    { del: "2027-01-01", al: "2028-01-01", motivo: "x", tipo: "otro" },
    {},
  ],
  [
    "367 días",
    { del: "2027-01-01", al: "2028-01-02", motivo: "x", tipo: "otro" },
    { al: "Captura 366 días como máximo." },
  ],
  [
    "al revés",
    { del: "2027-02-02", al: "2027-02-01", motivo: "x", tipo: "otro" },
    { al: "No puede ser anterior a «Del»." },
  ],
  [
    "fechas que no existen",
    { del: "2027-02-30", al: "2027-02-31", motivo: "x", tipo: "otro" },
    { del: "Escribe una fecha válida.", al: "Escribe una fecha válida." },
  ],
  [
    "«Al» vacío: un solo día",
    { del: "2027-02-01", al: "", motivo: "x", tipo: "otro" },
    {},
  ],
  [
    "año de dos dígitos",
    { del: "0026-12-24", al: "0026-12-24", motivo: "x", tipo: "otro" },
    {
      del: "Revisa el año: va de 2000 a 2100.",
      al: "Revisa el año: va de 2000 a 2100.",
    },
  ],
  [
    "último año posible",
    { del: "9998-12-31", al: "9999-12-31", motivo: "x", tipo: "otro" },
    {
      del: "Revisa el año: va de 2000 a 2100.",
      al: "Revisa el año: va de 2000 a 2100.",
    },
  ],
  [
    "sin motivo",
    { del: "2027-02-01", al: "2027-02-01", motivo: "  ", tipo: "otro" },
    { motivo: "Escribe el motivo." },
  ],
  [
    "motivo largo",
    {
      del: "2027-02-01",
      al: "2027-02-01",
      motivo: "x".repeat(121),
      tipo: "otro",
    },
    { motivo: "Usa 120 caracteres como máximo." },
  ],
])("validarRango: %s", (_, entrada, errores) => {
  expect(validarRango(entrada).errores).toEqual(errores);
});

it("validarRango: el motivo vacío toma el nombre del tipo, salvo en «Otro»", () => {
  const con = (tipo: string, motivo = " ") =>
    validarRango({ del: "2027-02-01", al: "", tipo, motivo });
  expect(con("festivo").datos.motivo).toBe("Día festivo");
  expect(con("festivo", "Constitución").datos).toEqual({
    del: "2027-02-01",
    al: "2027-02-01",
    tipo: "festivo",
    motivo: "Constitución",
  });
  expect(con("festivo").errores).toEqual({});
  expect(con("otro").errores).toEqual({ motivo: "Escribe el motivo." });
  for (const tipo of ["", "toString"])
    expect(con(tipo).errores).toEqual({ tipo: "Elige un tipo." });
});

it("validarRango: con «Al» vacío, el rango es de un día", () => {
  expect(
    validarRango({ del: "2027-02-01", al: "", tipo: "otro", motivo: "x" })
      .datos,
  ).toMatchObject({ del: "2027-02-01", al: "2027-02-01" });
  // Sin ninguna fecha, el error va solo en la que falta.
  expect(
    validarRango({ del: "", al: "", tipo: "otro", motivo: "x" }).errores,
  ).toEqual({
    del: "Escribe una fecha válida.",
  });
});
