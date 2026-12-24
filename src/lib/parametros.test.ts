import { describe, expect, it, vi } from "vitest";
import { DATOS_ANEXOS, textoHorario } from "./biblioteca";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { CAMPOS_EXIGIBLES, cambiosFormulario, PARAMETROS } = await import(
  "./parametros"
);

function formulario(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos))
    for (const x of [v].flat()) f.append(k, x);
  return f;
}

// Aplica los cambios del formulario sobre los valores por defecto, como al guardar.
function resultado(
  grupo: Parameters<typeof cambiosFormulario>[0],
  campos: Record<string, string | string[]>,
) {
  return Object.fromEntries(
    Object.entries(cambiosFormulario(grupo, formulario(campos))).map(
      ([clave, cambio]) => {
        const p = PARAMETROS[clave as keyof typeof PARAMETROS];
        const r = p.esquema.safeParse(cambio(p.defecto as never));
        return [clave, r.success ? r.data : `✗ ${r.error.issues[0].message}`];
      },
    ),
  );
}

it("los valores por defecto cumplen su propio esquema", () => {
  for (const [clave, p] of Object.entries(PARAMETROS))
    expect(p.esquema.safeParse(p.defecto).success, clave).toBe(true);
});

describe("formulario de configuración", () => {
  it("préstamos: convierte números y horas", () => {
    expect(
      resultado("prestamos", {
        "prestamo.ventana_recogida_min": "45",
        "prestamo.max_libros": "2",
        "prestamo.dias_domicilio": "3",
        "prestamo.max_dias_profesor": "20",
        "prestamo.hora_vencimiento": "09:30",
        "sala.horas": "3",
      }),
    ).toEqual({
      "prestamo.ventana_recogida_min": 45,
      "prestamo.max_libros": 2,
      "prestamo.dias_domicilio": 3,
      "prestamo.max_dias_profesor": 20,
      "prestamo.hora_vencimiento": "09:30",
      "sala.horas": 3,
    });
  });

  it("préstamos: vacío, cero, decimales y horas imposibles se rechazan", () => {
    expect(
      resultado("prestamos", {
        "prestamo.ventana_recogida_min": "",
        "prestamo.max_libros": "0",
        "prestamo.dias_domicilio": "0",
        "prestamo.max_dias_profesor": "0",
        "prestamo.hora_vencimiento": "25:00",
        "sala.horas": "1.5",
      }),
    ).toEqual({
      "prestamo.ventana_recogida_min": "✗ Escribe un número entero.",
      "prestamo.max_libros": "✗ Debe ser al menos 1.",
      "prestamo.dias_domicilio": "✗ Debe ser al menos 1.",
      "prestamo.max_dias_profesor": "✗ Debe ser al menos 1.",
      "prestamo.hora_vencimiento": "✗ Escribe una hora válida.",
      "sala.horas": "✗ Escribe un número entero.",
    });
  });

  it("sanciones: la casilla sin marcar es falso", () => {
    expect(
      resultado("sanciones", { "sancion.llamados_para_sancion": "3" }),
    ).toMatchObject({ "sancion.multas_activas": false });
  });

  it("registro: limpia los dominios y no toca los semestres por carrera", () => {
    expect(
      resultado("registro", {
        "registro.dominios_alumno": " @GS.utm.mx\r\n\r\ngs.utm.mx ",
        "registro.dominios_trabajador": "gs.utm.mx, mixteco.utm.mx",
        "registro.semestre_max": "12",
      }),
    ).toEqual({
      "registro.dominios_alumno": ["gs.utm.mx"],
      "registro.dominios_trabajador": ["gs.utm.mx", "mixteco.utm.mx"],
      "registro.semestre_max": {
        por_defecto: 12,
        por_carrera: { POS: 4, MAE: 4 },
      },
    });
  });

  it("registro: sin dominios nadie podría registrarse, y un correo no es un dominio", () => {
    expect(
      resultado("registro", {
        "registro.dominios_alumno": "",
        "registro.dominios_trabajador": "ana@utm.mx",
        "registro.semestre_max": "10",
      }),
    ).toMatchObject({
      "registro.dominios_alumno": "✗ Escribe al menos un dominio.",
      "registro.dominios_trabajador":
        "✗ Escribe solo el dominio, por ejemplo gs.utm.mx.",
    });
  });

  it("libros: título y categoría se exigen siempre; un campo inventado se rechaza", () => {
    expect(
      resultado("libros", { "formulario.campos_obligatorios": "isbns" }),
    ).toEqual({
      "formulario.campos_obligatorios": ["titulo", "categoriaId", "isbns"],
    });
    expect(
      resultado("libros", { "formulario.campos_obligatorios": "rol" }),
    ).toEqual({ "formulario.campos_obligatorios": "✗ Campo no válido." });
  });
});

const L_V = [1, 2, 3, 4, 5];
const bloque = (cambios = {}) => ({
  dias: L_V,
  desde: "07:00",
  hasta: "19:30",
  fin: "20:00",
  modalidades: ["domicilio", "sala", "fotocopia"],
  ...cambios,
});

describe("horario por bloques", () => {
  const revisar = (bloques: object[]) => {
    const r = PARAMETROS["biblioteca.horario"].esquema.safeParse(bloques);
    if (r.success) return "ok";
    const { path, message } = r.error.issues[0];
    return path.length ? `${path.join(".")}: ${message}` : message;
  };

  it.each([
    ["por defecto", [bloque()], "ok"],
    ["hasta igual a fin", [bloque({ hasta: "20:00" })], "ok"],
    [
      "contiguos",
      [bloque({ hasta: "12:00", fin: "12:30" }), bloque({ desde: "12:30" })],
      "ok",
    ],
    [
      "encimados con otra modalidad",
      [
        bloque({ modalidades: ["sala"] }),
        bloque({ modalidades: ["domicilio"] }),
      ],
      "ok",
    ],
    ["encimados otros días", [bloque(), bloque({ dias: [6] })], "ok"],
    ["sin bloques", [], "Agrega al menos un bloque."],
    [
      "sin días",
      [bloque(), bloque({ dias: [] })],
      "1.dias: Elige al menos un día.",
    ],
    [
      "sin modalidades",
      [bloque({ modalidades: [] })],
      "0.modalidades: Elige al menos una modalidad.",
    ],
    [
      "desde igual a hasta",
      [bloque({ desde: "19:30" })],
      "0.hasta: Debe ser posterior a «Solicitudes desde».",
    ],
    [
      "fin antes de hasta",
      [bloque({ fin: "19:00" })],
      "0.fin: No puede ser anterior a «Solicitudes hasta».",
    ],
    [
      "encimados solo por fin",
      [bloque({ hasta: "12:00", fin: "12:30" }), bloque({ desde: "12:15" })],
      "Los bloques 1 y 2 se enciman: comparten días y modalidades.",
    ],
    ["día inventado", [bloque({ dias: [8] })], "0.dias.0: Día no válido."],
    [
      "hora inventada",
      [bloque({ desde: "7:00" })],
      "0.desde: Escribe una hora válida.",
    ],
  ])("%s", (_, bloques, esperado) => {
    expect(revisar(bloques)).toBe(esperado);
  });

  it("al quitar un bloque de en medio no se mezclan los campos de los demás", () => {
    const campos = (key: string, desde: string, dias: string[]) => ({
      [`biblioteca.horario.${key}.dias`]: dias,
      [`biblioteca.horario.${key}.desde`]: desde,
      [`biblioteca.horario.${key}.hasta`]: "19:30",
      [`biblioteca.horario.${key}.fin`]: "20:00",
      [`biblioteca.horario.${key}.modalidades`]: ["sala"],
    });
    expect(
      resultado("biblioteca", {
        "biblioteca.horario": ["0", "2"],
        ...campos("0", "07:00", ["1"]),
        ...campos("2", "09:00", ["6", "7"]),
      }),
    ).toEqual({
      "biblioteca.horario": [
        bloque({ dias: [1], modalidades: ["sala"] }),
        bloque({ dias: [6, 7], desde: "09:00", modalidades: ["sala"] }),
      ],
    });
  });

  it.each([
    [L_V, "Lunes a viernes, de 07:00 a 20:00"],
    [[1, 3, 5], "Lunes, miércoles y viernes, de 07:00 a 20:00"],
    [[1, 2, 3, 4, 5, 7], "Lunes a viernes y domingo, de 07:00 a 20:00"],
    [[6, 7], "Sábado y domingo, de 07:00 a 20:00"],
    [[6], "Sábado, de 07:00 a 20:00"],
  ])("textoHorario %j", (dias, esperado) => {
    expect(textoHorario([bloque({ dias })] as never)).toEqual([esperado]);
  });

  it("textoHorario: una línea por bloque, con las modalidades si no son todas", () => {
    expect(
      textoHorario([
        bloque({ modalidades: ["sala", "fotocopia"] }),
        bloque({ dias: [6] }),
      ] as never),
    ).toEqual([
      "Lunes a viernes, de 07:00 a 20:00 (en sala y fotocopia)",
      "Sábado, de 07:00 a 20:00",
    ]);
  });
});

it("los datos anexos se pueden exigir al capturar", () => {
  expect(CAMPOS_EXIGIBLES).toMatchObject(DATOS_ANEXOS);
});
