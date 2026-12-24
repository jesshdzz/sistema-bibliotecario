import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const {
  agruparNoHabiles,
  avisosHorario,
  codigoDe,
  textoRango,
  validarRango,
  validarValor,
} = await import("./configuracion");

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

it("avisa de cada bloque en el que no cabe la ventana de recogida", () => {
  const b = (hasta: string, desde = "07:00") => ({
    dias: [1],
    desde,
    hasta,
    fin: "20:00",
    modalidades: ["sala" as const],
  });
  expect(avisosHorario([b("19:30")], 30)).toEqual([]);
  expect(avisosHorario([b("19:30"), b("19:50")], 30)).toEqual([
    {
      texto:
        "Bloque 2: quien pida al final tendrá 10 minutos para recoger, no 30. Para dar los 30, termina las solicitudes a las 19:30.",
    },
  ]);
  // No cabe adelantar las solicitudes: el bloque es más corto que la ventana.
  expect(avisosHorario([b("19:59", "19:40")], 30)).toEqual([
    {
      texto:
        "Bloque 1: quien pida al final tendrá 1 minuto para recoger, no 30. Para dar los 30, pon un cierre más tarde.",
    },
  ]);
});

const filas = (motivo: string, ...fechas: string[]) =>
  fechas.map((fecha) => ({ fecha, motivo }));

it("agrupa las fechas seguidas con el mismo motivo", () => {
  expect(
    agruparNoHabiles([
      ...filas("Vacaciones", "2027-12-31", "2028-01-01"),
      ...filas("Paro", "2028-01-02"), // otro motivo
      ...filas("Vacaciones", "2028-01-03"),
      ...filas("Mantenimiento", "2028-02-28", "2028-02-29", "2028-03-01"), // bisiesto
      ...filas("Mantenimiento", "2028-03-03"), // hueco
    ]),
  ).toEqual([
    { del: "2027-12-31", al: "2028-01-01", motivo: "Vacaciones", dias: 2 },
    { del: "2028-01-02", al: "2028-01-02", motivo: "Paro", dias: 1 },
    { del: "2028-01-03", al: "2028-01-03", motivo: "Vacaciones", dias: 1 },
    { del: "2028-02-28", al: "2028-03-01", motivo: "Mantenimiento", dias: 3 },
    { del: "2028-03-03", al: "2028-03-03", motivo: "Mantenimiento", dias: 1 },
  ]);
  expect(agruparNoHabiles([])).toEqual([]);
});

it("textoRango no se corre de día", () => {
  expect(textoRango("2026-12-21", "2027-01-08")).toBe(
    "Del 21 de diciembre de 2026 al 8 de enero de 2027",
  );
  expect(textoRango("2027-02-01", "2027-02-01")).toBe("1 de febrero de 2027");
});

it.each([
  [
    "un día",
    { del: "2027-02-01", al: "2027-02-01", motivo: " Constitución " },
    {},
  ],
  ["366 días", { del: "2027-01-01", al: "2028-01-01", motivo: "x" }, {}],
  [
    "367 días",
    { del: "2027-01-01", al: "2028-01-02", motivo: "x" },
    { al: "Captura 366 días como máximo." },
  ],
  [
    "al revés",
    { del: "2027-02-02", al: "2027-02-01", motivo: "x" },
    { al: "No puede ser anterior a «Del»." },
  ],
  [
    "fechas que no existen",
    { del: "2027-02-30", al: "2027-02-31", motivo: "x" },
    { del: "Escribe una fecha válida.", al: "Escribe una fecha válida." },
  ],
  ["«Al» vacío: un solo día", { del: "2027-02-01", al: "", motivo: "x" }, {}],
  [
    "año de dos dígitos",
    { del: "0026-12-24", al: "0026-12-24", motivo: "x" },
    {
      del: "Revisa el año: va de 2000 a 2100.",
      al: "Revisa el año: va de 2000 a 2100.",
    },
  ],
  [
    "último año posible",
    { del: "9998-12-31", al: "9999-12-31", motivo: "x" },
    {
      del: "Revisa el año: va de 2000 a 2100.",
      al: "Revisa el año: va de 2000 a 2100.",
    },
  ],
  [
    "sin motivo",
    { del: "2027-02-01", al: "2027-02-01", motivo: "  " },
    { motivo: "Escribe el motivo." },
  ],
  [
    "motivo largo",
    { del: "2027-02-01", al: "2027-02-01", motivo: "x".repeat(121) },
    { motivo: "Usa 120 caracteres como máximo." },
  ],
])("validarRango: %s", (_, entrada, errores) => {
  expect(validarRango(entrada).errores).toEqual(errores);
});

it("validarRango: con «Al» vacío, el rango es de un día", () => {
  expect(
    validarRango({ del: "2027-02-01", al: "", motivo: "x" }).datos,
  ).toEqual({ del: "2027-02-01", al: "2027-02-01", motivo: "x" });
  // Sin ninguna fecha, el error va solo en la que falta.
  expect(validarRango({ del: "", al: "", motivo: "x" }).errores).toEqual({
    del: "Escribe una fecha válida.",
  });
});
