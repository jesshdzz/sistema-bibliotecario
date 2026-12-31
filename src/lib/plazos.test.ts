import { describe, expect, it } from "vitest";
import {
  ajustarVencimiento,
  type Calendario,
  limiteRecogida,
  proximaApertura,
  vencimiento,
} from "./plazos";

// El 15 de diciembre de 2026 es martes.
const mx = (t: string) => new Date(`${t}:00-06:00`);
const DEFECTO: Calendario["horario"] = [
  {
    dias: [1, 2, 3, 4, 5],
    desde: "07:00",
    fin: "20:00",
    modalidades: ["domicilio", "sala", "fotocopia"],
  },
];
// Parte del horario del CSV (Q50).
const CSV: Calendario["horario"] = [
  {
    dias: [1, 2, 3, 4],
    desde: "06:30",
    fin: "17:40",
    modalidades: ["sala"],
  },
  {
    dias: [1, 2, 3, 4],
    desde: "18:30",
    fin: "23:50",
    modalidades: ["sala"],
  },
  {
    dias: [1, 2, 3, 4, 5],
    desde: "06:30",
    fin: "23:50",
    modalidades: ["domicilio"],
  },
  {
    dias: [6],
    desde: "09:00",
    fin: "13:50",
    modalidades: ["domicilio"],
  },
];
const cal = (horario = DEFECTO, ...noHabiles: string[]): Calendario => ({
  horario,
  noHabiles: new Set(noHabiles),
});
const P = {
  "prestamo.dias_domicilio": 1,
  "prestamo.hora_vencimiento": "10:00",
  "prestamo.max_dias_profesor": 15,
  "sala.horas": 2,
};
const CERRADO = { error: "La biblioteca está cerrada ese día." };

it.each([
  ["sala", "alumno", "2026-12-15T10:15", cal(), "2026-12-15T12:15"],
  ["sala", "alumno", "2026-12-15T19:10", cal(), "2026-12-15T20:00"],
  ["fotocopia", "publico", "2026-12-15T10:15", cal(), "2026-12-15T12:15"],
  ["domicilio", "alumno", "2026-12-15T08:00", cal(), "2026-12-16T10:00"],
  ["domicilio", "publico", "2026-12-15T08:00", cal(), "2026-12-16T10:00"],
  ["domicilio", "alumno", "2026-12-15T19:00", cal(), "2026-12-16T10:00"], // en UTC ya es miércoles
  [
    "domicilio",
    "empleado",
    "2026-12-18T12:00",
    cal(DEFECTO, "2026-12-21"),
    "2026-12-22T10:00",
  ],
  ["domicilio", "alumno", "2026-12-19T10:00", cal(CSV), "2026-12-21T10:00"], // sábado
  ["sala", "alumno", "2026-12-14T10:00", cal(CSV), "2026-12-14T12:00"],
  ["sala", "alumno", "2026-12-14T16:30", cal(CSV), "2026-12-14T17:40"],
] as const)("%s, %s, entregado %s", (modalidad, tipoUsuario, entrega, calendario, vence) => {
  expect(
    vencimiento(
      { entrega: mx(entrega), modalidad, tipoUsuario },
      calendario,
      P,
    ),
  ).toEqual({ fecha: mx(vence) });
});

it("domicilio: cuenta varios días sin fines de semana", () => {
  expect(
    vencimiento(
      {
        entrega: mx("2026-12-18T12:00"),
        modalidad: "domicilio",
        tipoUsuario: "alumno",
      },
      cal(),
      { ...P, "prestamo.dias_domicilio": 3 },
    ),
  ).toEqual({ fecha: mx("2026-12-23T10:00") });
});

it("domicilio: no vence un día sin horario", () => {
  const sinMiercoles = [{ ...DEFECTO[0], dias: [1, 2, 4, 5] }];
  expect(
    vencimiento(
      {
        entrega: mx("2026-12-15T08:00"),
        modalidad: "domicilio",
        tipoUsuario: "alumno",
      },
      cal(sinMiercoles),
      P,
    ),
  ).toEqual({ fecha: mx("2026-12-17T10:00") });
});

it.each([
  ["12:00", "18:00"],
  ["10:00", "18:00"],
  ["09:00", "10:00"],
])("domicilio: si el día en que vence abre a las %s, vence a las %s", (desde, vence) => {
  const miercoles = { ...DEFECTO[0], dias: [3], desde, fin: "18:00" };
  expect(
    vencimiento(
      {
        entrega: mx("2026-12-15T08:00"),
        modalidad: "domicilio",
        tipoUsuario: "alumno",
      },
      cal([{ ...DEFECTO[0], dias: [1, 2, 4, 5] }, miercoles]),
      P,
    ),
  ).toEqual({ fecha: mx(`2026-12-16T${vence}`) });
});

it("domicilio: si solo abre en sábado, no hay día en que venza", () => {
  expect(
    vencimiento(
      {
        entrega: mx("2026-12-19T10:00"),
        modalidad: "domicilio",
        tipoUsuario: "alumno",
      },
      cal([{ ...DEFECTO[0], dias: [6] }]),
      P,
    ),
  ).toEqual({
    error:
      "No hay ningún día para devolverlo en los próximos 366 días. Revisa el horario y los días no hábiles.",
  });
});

it.each([
  ["a las 20:00 en punto", "2026-12-15T20:00", "sala", cal()],
  ["entre dos bloques de sala", "2026-12-14T17:50", "sala", cal(CSV)],
  ["modalidad que ese día no se presta", "2026-12-19T10:00", "sala", cal(CSV)],
  [
    "en día no hábil",
    "2026-12-15T10:00",
    "domicilio",
    cal(DEFECTO, "2026-12-15"),
  ],
] as const)("rechaza la entrega %s", (_, entrega, modalidad, calendario) => {
  expect(
    vencimiento(
      { entrega: mx(entrega), modalidad, tipoUsuario: "alumno" },
      calendario,
      P,
    ),
  ).toEqual({ error: "Fuera del horario de entrega." });
});

it.each([
  ["el mismo día", "2026-12-15", cal(), { fecha: mx("2026-12-15T20:00") }],
  ["15 días exactos", "2026-12-30", cal(), { fecha: mx("2026-12-30T20:00") }],
  [
    "cierre del último bloque",
    "2026-12-19",
    cal(CSV),
    { fecha: mx("2026-12-19T13:50") },
  ],
  [
    "16 días",
    "2026-12-31",
    cal(),
    {
      error:
        "La fecha de devolución puede ser, como máximo, 15 días después de la entrega.",
    },
  ],
  [
    "anterior a la entrega",
    "2026-12-14",
    cal(),
    { error: "La fecha de devolución no puede ser anterior a la entrega." },
  ],
  ["en sábado cerrado", "2026-12-19", cal(), CERRADO],
  ["en día no hábil", "2026-12-16", cal(DEFECTO, "2026-12-16"), CERRADO],
  ["sin fecha", undefined, cal(), { error: "Indica la fecha de devolución." }],
] as const)("profesor: %s", (_, fechaSenalada, calendario, esperado) => {
  expect(
    vencimiento(
      {
        entrega: mx("2026-12-15T10:00"),
        modalidad: "domicilio",
        tipoUsuario: "profesor",
        fechaSenalada,
      },
      calendario,
      P,
    ),
  ).toEqual(esperado);
});

it.each([
  "2027-02-30",
  "2027-13-01",
  "mañana",
  "",
])("profesor: la fecha %j no existe y se rechaza", (fechaSenalada) => {
  expect(
    vencimiento(
      {
        entrega: mx("2027-02-23T10:00"),
        modalidad: "domicilio",
        tipoUsuario: "profesor",
        fechaSenalada,
      },
      cal(),
      P,
    ),
  ).toEqual({ error: "Indica la fecha de devolución." });
});

it.each([
  ["2026-12-15T10:00", 30, { fecha: mx("2026-12-15T10:30") }],
  ["2026-12-15T19:29", 30, { fecha: mx("2026-12-15T19:59") }],
  ["2026-12-15T19:30", 30, { error: "A esta hora no se aceptan solicitudes." }],
  ["2026-12-15T19:45", 30, { error: "A esta hora no se aceptan solicitudes." }],
  ["2026-12-15T06:59", 30, { error: "A esta hora no se aceptan solicitudes." }],
  ["2026-12-15T19:45", 10, { fecha: mx("2026-12-15T19:55") }],
  ["2026-12-15T19:00", 60, { error: "A esta hora no se aceptan solicitudes." }],
])("límite de recogida de %s con %i minutos", (solicitud, ventana, esperado) => {
  expect(limiteRecogida(mx(solicitud), "sala", cal(), ventana)).toEqual(
    esperado,
  );
});

describe("próxima apertura", () => {
  // Jueves 17 y viernes 18 de diciembre de 2026.
  it.each([
    ["antes de abrir es hoy", "2026-12-17T06:00", cal(), "2026-12-17"],
    ["ya abierto es otro día", "2026-12-17T07:00", cal(), "2026-12-18"],
    ["el viernes, el lunes", "2026-12-18T19:45", cal(), "2026-12-21"],
    [
      "se salta los días no hábiles",
      "2026-12-18T19:45",
      cal(DEFECTO, "2026-12-21"),
      "2026-12-22",
    ],
  ])("%s", (_, ahora, calendario, fecha) => {
    expect(proximaApertura(mx(ahora), calendario)).toEqual({
      fecha,
      desde: "07:00",
    });
  });

  it("puede saltarse hoy o pedir una modalidad", () => {
    const temprano = mx("2026-12-17T06:00");
    expect(proximaApertura(temprano, cal(), { saltaHoy: true })?.fecha).toBe(
      "2026-12-18",
    );
    expect(
      proximaApertura(mx("2026-12-17T12:00"), cal(CSV), { modalidad: "sala" }),
    ).toEqual({ fecha: "2026-12-17", desde: "18:30" });
  });

  it("si nunca abre, no hay", () => {
    expect(proximaApertura(mx("2026-12-17T12:00"), cal([]))).toBeUndefined();
  });
});

describe("ajustar el vencimiento de un préstamo ya entregado", () => {
  // Miércoles 16, viernes 18 y sábado 19 de diciembre de 2026.
  const MIE = "2026-12-16T10:00";
  const VIE = "2026-12-18T10:00";
  /** El horario por defecto con otras horas en un día; sin horas, ese día cierra. */
  const conDia = (dia: number, desde?: string, fin = "18:00") => [
    { ...DEFECTO[0], dias: DEFECTO[0].dias.filter((d) => d !== dia) },
    ...(desde ? [{ ...DEFECTO[0], dias: [dia], desde, fin }] : []),
  ];
  const SABADO = conDia(6, "09:00", "13:00");

  it.each([
    ["sin cambios", "alumno", MIE, cal(), MIE],
    [
      "el miércoles no es hábil",
      "alumno",
      MIE,
      cal(DEFECTO, "2026-12-16"),
      "2026-12-17T10:00",
    ],
    ["cierra los miércoles", "alumno", MIE, cal(conDia(3)), "2026-12-17T10:00"],
    [
      "de miércoles a viernes no hay labores",
      "alumno",
      MIE,
      cal(DEFECTO, "2026-12-16", "2026-12-17", "2026-12-18"),
      "2026-12-21T10:00",
    ],
    [
      "abre después de la hora",
      "alumno",
      MIE,
      cal(conDia(3, "12:00")),
      "2026-12-16T18:00",
    ],
    [
      "abre justo a la hora",
      "alumno",
      MIE,
      cal(conDia(3, "10:00")),
      "2026-12-16T18:00",
    ],
    ["abre antes de la hora", "alumno", MIE, cal(conDia(3, "09:00")), MIE],
    [
      "el siguiente día abre tarde",
      "alumno",
      MIE,
      cal(conDia(4, "12:00"), "2026-12-16"),
      "2026-12-17T18:00",
    ],
    [
      "el sábado no cuenta aunque abra",
      "empleado",
      VIE,
      cal(SABADO, "2026-12-18"),
      "2026-12-21T10:00",
    ],
    [
      "a un profesor el sábado sí le cuenta",
      "profesor",
      "2026-12-18T20:00",
      cal(SABADO, "2026-12-18"),
      "2026-12-19T13:00",
    ],
    [
      "el nuevo cierre es más temprano",
      "profesor",
      "2026-12-16T20:00",
      cal(conDia(3, "07:00")),
      "2026-12-16T20:00",
    ],
    [
      "el nuevo cierre es más tarde",
      "profesor",
      "2026-12-16T20:00",
      cal(conDia(3, "07:00", "21:00")),
      "2026-12-16T20:00",
    ],
  ] as const)("%s (%s)", (_, tipoUsuario, vence, calendario, esperado) => {
    expect(
      ajustarVencimiento(mx(vence), tipoUsuario, calendario, "10:00"),
    ).toEqual({ fecha: mx(esperado) });
  });

  it("en el mismo día compara con la hora del préstamo, no con la del parámetro", () => {
    const abreA = (desde: string) =>
      ajustarVencimiento(mx(MIE), "alumno", cal(conDia(3, desde)), "12:00");
    expect(abreA("07:00")).toEqual({ fecha: mx(MIE) });
    expect(abreA("11:00")).toEqual({ fecha: mx("2026-12-16T18:00") });
  });

  it("al pasar a otro día usa la hora vigente", () => {
    expect(
      ajustarVencimiento(mx(MIE), "alumno", cal(conDia(3)), "12:00"),
    ).toEqual({ fecha: mx("2026-12-17T12:00") });
  });

  it("si solo abre en sábado, un alumno se queda sin día y un profesor no", () => {
    const soloSabado = cal([{ ...DEFECTO[0], dias: [6], fin: "13:00" }]);
    expect(
      ajustarVencimiento(mx(MIE), "alumno", soloSabado, "10:00"),
    ).toHaveProperty("error");
    expect(
      ajustarVencimiento(mx(MIE), "profesor", soloSabado, "10:00"),
    ).toEqual({ fecha: mx("2026-12-19T13:00") });
  });
});

it("la Ciudad de México sigue en UTC−6 todo el año", () => {
  const anio = new Date().getUTCFullYear();
  for (const mes of [0, 3, 6, 9])
    expect(
      new Intl.DateTimeFormat("en", {
        timeZone: "America/Mexico_City",
        timeZoneName: "longOffset",
      }).format(new Date(Date.UTC(anio, mes, 15))),
    ).toContain("GMT-06:00");
});
