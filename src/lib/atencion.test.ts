import { expect, it } from "vitest";
import { atencion, fueraDeHora } from "./atencion";
import type { Bloque } from "./horario";

const b = (
  dias: number[],
  desde = "07:00",
  fin = "20:00",
  modalidades: Bloque["modalidades"] = ["domicilio", "sala", "fotocopia"],
): Bloque => ({ dias, desde, fin, modalidades });
const NORMAL = [b([1, 2, 3, 4, 5])];
const DISTINTO = [
  b([1, 2, 3, 4]),
  b([5], "07:00", "17:00"),
  b([6], "09:00", "14:00", ["sala"]),
];
const INVIERNO = "Vacaciones de invierno";
const cierre = (del: number, al: number, motivo = INVIERNO, mes = "2026-12") =>
  Array.from({ length: al - del + 1 }, (_, i) => ({
    fecha: `${mes}-${String(del + i).padStart(2, "0")}`,
    motivo,
  }));
// El 23 de diciembre de 2026 es miércoles.
const ver = (
  cuando: string,
  horario = NORMAL,
  noHabiles: { fecha: string; motivo: string }[] = [],
) =>
  atencion(new Date(`${cuando}:00-06:00`), { horario, ventana: 30, noHabiles });
const cinta = (tramos: ReturnType<typeof ver>["semana"]) =>
  tramos.map((t) => `${t.dias.map((d) => d.dia).join("")} ${t.horas}`);

it.each([
  ["2026-12-23T06:59", "cerrado", "Cerrado por ahora", "Abre hoy a las 07:00."],
  ["2026-12-23T07:00", "abierto", "Abierto", "Cierra a las 20:00."],
  ["2026-12-23T19:29", "abierto", "Abierto", "Cierra a las 20:00."],
  [
    "2026-12-23T19:30",
    "por_cerrar",
    "Por cerrar",
    "Ya no se aceptan solicitudes. Se recoge y se devuelve hasta las 20:00.",
  ],
  [
    "2026-12-23T20:00",
    "cerrado",
    "Cerrado por ahora",
    "Abre mañana a las 07:00.",
  ], // en UTC ya es jueves
  [
    "2026-12-25T21:00",
    "cerrado",
    "Cerrado por ahora",
    "Abre el lunes a las 07:00.",
  ],
  [
    "2026-12-27T12:00",
    "cerrado",
    "Cerrado por ahora",
    "Abre mañana a las 07:00.",
  ],
] as const)("%s: %s", (cuando, estado, titulo, detalle) => {
  expect(ver(cuando)).toMatchObject({ estado, titulo, detalle });
});

it("una semana normal: hoy, sus horas y la cinta", () => {
  const a = ver("2026-12-23T19:00"); // en UTC ya es jueves
  expect([a.hoy, a.horas]).toEqual(["miércoles", "07:00 a 20:00"]);
  expect(cinta(a.semana)).toEqual(["12345 07:00 a 20:00", "67 Cerrado"]);
  expect(a.semana.flatMap((t) => t.dias).filter((d) => d.esHoy)).toEqual([
    { dia: 3, esHoy: true },
  ]);
  expect(a.notas).toEqual([]);
  expect(a.regreso).toBeUndefined();
});

it("un festivo suelto se ve cerrado, con su motivo", () => {
  const a = ver("2026-12-23T10:00", DISTINTO, cierre(25, 25, "Navidad"));
  expect(a.titulo).toBe("Abierto");
  expect(cinta(a.semana)).toEqual([
    "1234 07:00 a 20:00",
    "5 Cerrado",
    "6 09:00 a 14:00",
    "7 Cerrado",
  ]);
  expect(a.notas).toEqual(["Viernes 25: Navidad.", "Sábado: solo en sala."]);
});

it("vacaciones: todo cerrado, y el horario normal al volver", () => {
  const a = ver("2026-12-23T10:00", NORMAL, [
    ...cierre(21, 31),
    ...cierre(1, 8, INVIERNO, "2027-01"), // el viernes 8: abre hasta el lunes
  ]);
  expect(a).toMatchObject({
    horas: "Cerrado",
    estado: "cerrado",
    titulo: INVIERNO,
    detalle: "Abre el lunes 11 de enero a las 07:00.",
    notas: [],
  });
  expect(cinta(a.semana)).toEqual(["1234567 Cerrado"]);
  expect(a.regreso?.fecha).toBe("lunes 11 de enero");
  expect(cinta(a.regreso?.semana ?? [])).toEqual([
    "12345 07:00 a 20:00",
    "67 Cerrado",
  ]);
});

it("vacaciones que empiezan a media semana", () => {
  const a = ver("2026-12-23T10:00", NORMAL, cierre(24, 31));
  expect(cinta(a.semana)).toEqual(["123 07:00 a 20:00", "4567 Cerrado"]);
  expect(a.notas).toEqual([`Del jueves 24 al viernes 25: ${INVIERNO}.`]);
  expect(a.regreso).toBeUndefined();
  // El día siguiente ya son vacaciones: el motivo pasa arriba y no se repite.
  const manana = ver("2026-12-24T10:00", NORMAL, cierre(24, 31));
  expect(manana.titulo).toBe(INVIERNO);
  expect(manana.detalle).toBe("Abre el viernes 1 de enero a las 07:00.");
  expect(manana.notas).toEqual([]);
});

it("vacaciones que terminan a media semana", () => {
  const a = ver("2026-12-21T21:00", NORMAL, cierre(14, 22));
  expect(cinta(a.semana)).toEqual([
    "12 Cerrado",
    "345 07:00 a 20:00",
    "67 Cerrado",
  ]);
  expect([a.titulo, a.detalle]).toEqual([
    INVIERNO,
    "Abre el miércoles a las 07:00.",
  ]);
});

it("un día no hábil que de todos modos cierra no cambia nada", () => {
  const a = ver("2026-12-26T10:00", NORMAL, cierre(26, 27));
  expect([a.titulo, a.detalle]).toEqual([
    "Cerrado por ahora",
    "Abre el lunes a las 07:00.",
  ]);
  expect(a.notas).toEqual([]);
});

it("sin un día abierto en el próximo año no promete fecha", () => {
  const todos = Array.from({ length: 400 }, (_, i) => ({
    fecha: new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10),
    motivo: "Obras",
  }));
  const a = ver("2026-12-23T10:00", NORMAL, todos);
  expect(a).toMatchObject({ titulo: "Obras", detalle: "" });
  expect(a.regreso).toBeUndefined();
});

it.each([
  ["2026-12-23T19:29", undefined, NORMAL],
  [
    "2026-12-23T19:30",
    "La biblioteca cierra a las 20:00 y ya no da tiempo de recoger. Podrás solicitar mañana a las 07:00.",
    NORMAL,
  ],
  [
    "2026-12-23T20:00",
    "La biblioteca está cerrada. Podrás solicitar mañana a las 07:00.",
    NORMAL,
  ],
  [
    "2026-12-23T06:00",
    "La biblioteca está cerrada. Podrás solicitar hoy a las 07:00.",
    NORMAL,
  ],
  // El sábado abre, pero solo para usarlos en sala.
  [
    "2026-12-26T10:00",
    "Hoy no se puede pedir a domicilio. Podrás solicitar el lunes a las 07:00.",
    DISTINTO,
  ],
])("%s: por qué no se puede solicitar a domicilio", (cuando, texto, horario) => {
  expect(
    fueraDeHora(
      new Date(`${cuando}:00-06:00`),
      ["domicilio"],
      { horario, noHabiles: new Set() },
      30,
    )?.texto,
  ).toBe(texto);
});

it("basta con que una modalidad se pueda pedir; si ninguna, cuenta la primera que abra", () => {
  const ver = (cuando: string, noHabiles: string[] = []) =>
    fueraDeHora(
      new Date(`${cuando}:00-06:00`),
      ["domicilio", "sala"],
      { horario: DISTINTO, noHabiles: new Set(noHabiles) },
      30,
    );
  expect(ver("2026-12-26T10:00")).toBeUndefined();
  expect(ver("2026-12-25T18:00")).toEqual({
    texto: "La biblioteca está cerrada. Podrás solicitar mañana a las 09:00.",
    abre: { fecha: "2026-12-26", desde: "09:00" },
  });
  expect(ver("2026-12-23T10:00", ["2026-12-23"])?.texto).toBe(
    "La biblioteca está cerrada. Podrás solicitar mañana a las 07:00.",
  );
});
