import { describe, expect, it, vi } from "vitest";
import { valorDe } from "./parametros";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/db", () => ({ db: {}, schema: {} }));
const { escribirLista, leerLibro, leerLista, opcionesDe, tomosDe } =
  await import("./solicitudes");

const [A, B] = [
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0001",
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0002",
];
const LISTA = [
  { tituloId: A, volumen: "2" },
  { tituloId: A, volumen: null },
];

describe("la lista del dispositivo", () => {
  it("se lee como se escribió, solo con la cuenta que la juntó", () => {
    expect(leerLista(escribirLista("ana", LISTA), "ana")).toEqual(LISTA);
    expect(leerLista(escribirLista("ana", LISTA), "luis")).toEqual([]);
  });

  it("dañada o cambiada a mano no vale; lo repetido se junta", () => {
    for (const valor of [
      undefined,
      "",
      "{",
      "[]",
      JSON.stringify({ de: "ana", libros: [["x", null]] }),
      JSON.stringify({ de: "ana", libros: [[A, 2]] }),
      JSON.stringify({ de: "ana", libros: Array(500).fill([A, null]) }),
    ])
      expect(leerLista(valor, "ana")).toEqual([]);
    expect(
      leerLista(escribirLista("ana", [LISTA[0], LISTA[0]]), "ana"),
    ).toEqual([LISTA[0]]);
  });

  it("un libro que manda la pantalla se valida igual", () => {
    expect(leerLibro(JSON.stringify([B, "1"]))).toEqual({
      tituloId: B,
      volumen: "1",
    });
    for (const texto of ["", "x", JSON.stringify([B]), JSON.stringify(B), 3])
      expect(leerLibro(texto)).toBeUndefined();
  });
});

it("los tomos van en orden, sin repetir, y dicen si queda alguno", () => {
  const e = (
    volumen: string | null,
    estado: "disponible" | "prestado" | "baja",
  ) => ({ volumen, estado });
  expect(
    tomosDe([
      e(null, "prestado"),
      e("10", "disponible"),
      e("2", "prestado"),
      e("2", "disponible"),
      e("1", "prestado"),
      e("7", "baja"),
    ]),
  ).toEqual([
    { volumen: "1", libre: false },
    { volumen: "2", libre: true },
    { volumen: "10", libre: true },
    { volumen: null, libre: false },
  ]);
});

describe("cómo se pueden pedir", () => {
  const libro = (titulo: string, cambios = {}) => ({
    titulo,
    volumen: null,
    categoria: "Libros y revistas",
    permiteDomicilio: true,
    permiteFotocopia: true,
    ...cambios,
  });
  const parametros = Object.fromEntries(
    (
      [
        "prestamo.dias_domicilio",
        "prestamo.hora_vencimiento",
        "prestamo.max_dias_profesor",
        "prestamo.ventana_recogida_min",
        "sala.horas",
        "usuarios.modalidades_por_tipo",
      ] as const
    ).map((k) => [k, valorDe(k, undefined)]),
  ) as Parameters<typeof opcionesDe>[1]["parametros"];
  const calendario = {
    horario: valorDe("biblioteca.horario", undefined),
    noHabiles: new Set<string>(),
  };
  const ver = (
    cuando: string,
    libros = [libro("Cálculo")],
    tipoUsuario: "alumno" | "profesor" | "publico" = "alumno",
  ) =>
    Object.fromEntries(
      opcionesDe(libros, {
        ahora: new Date(`${cuando}:00-06:00`),
        tipoUsuario,
        parametros,
        calendario,
      }).map((o) => [o.modalidad, o.bloqueo ?? o.texto]),
    );

  it("dicen cuándo se devuelve", () => {
    expect(ver("2027-01-12T10:00")).toEqual({
      domicilio:
        "Si lo recoges hoy, lo devuelves mañana, miércoles 13 de enero, a las 10:00 a.m.",
      sala: "Hasta 2 horas en la biblioteca, desde que lo recoges.",
      fotocopia: "Hasta 2 horas en la biblioteca, desde que lo recoges.",
    });
    expect(
      ver("2027-01-12T10:00", [libro("Cálculo"), libro("Álgebra")]).domicilio,
    ).toMatch(/^Si los recoges hoy, los devuelves mañana/);
  });

  it("con la biblioteca cerrada, cuentan desde que abra", () => {
    expect(ver("2027-01-12T21:00").domicilio).toBe(
      "Si lo recoges mañana, lo devuelves el jueves 14 de enero a las 10:00 a.m.",
    );
  });

  it("a un profesor, la fecha se la fijan en ventanilla", () => {
    expect(
      ver("2027-01-12T10:00", [libro("Cálculo")], "profesor").domicilio,
    ).toBe("La fecha para devolverlo se fija en ventanilla.");
  });

  it("solo las de su tipo, y dicen qué libro no se puede llevar así", () => {
    expect(ver("2027-01-12T10:00", undefined, "publico")).not.toHaveProperty(
      "domicilio",
    );
    const consulta = libro("Diccionario", {
      volumen: "2",
      categoria: "Consulta",
      permiteDomicilio: false,
    });
    expect(ver("2027-01-12T10:00", [libro("Cálculo"), consulta])).toMatchObject(
      {
        domicilio: "«Diccionario, tomo 2» es de Consulta: no sale a domicilio.",
        sala: expect.stringMatching(/^Hasta 2 horas/),
      },
    );
  });
});
