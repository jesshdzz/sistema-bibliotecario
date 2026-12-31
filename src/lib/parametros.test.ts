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
        "prestamo.max_libros": "2",
        "prestamo.dias_domicilio": "3",
        "prestamo.max_dias_profesor": "20",
        "prestamo.hora_vencimiento": "09:30",
        "sala.horas": "3",
      }),
    ).toMatchObject({
      "prestamo.max_libros": 2,
      "prestamo.dias_domicilio": 3,
      "prestamo.max_dias_profesor": 20,
      "prestamo.hora_vencimiento": "09:30",
      "sala.horas": 3,
    });
  });

  it.each([
    ["", ""],
    ["2027-02-15", "2027-02-15"],
    ["2020-01-01", "2020-01-01"],
    ["2027-02-30", "✗ Escribe una fecha válida."],
    ["ayer", "✗ Escribe una fecha válida."],
    // Un año mal escrito apagaría el aviso de las estadísticas.
    ["2002-02-15", "✗ Debe ser de 2020 en adelante."],
  ])("préstamos: registro completo desde «%s»", (texto, esperado) => {
    const clave = "prestamo.registro_completo_desde";
    expect(resultado("prestamos", { [clave]: texto })[clave]).toBe(esperado);
  });

  it("préstamos: vacío, cero, decimales y horas imposibles se rechazan", () => {
    expect(
      resultado("prestamos", {
        "prestamo.max_libros": "0",
        "prestamo.dias_domicilio": "0",
        "prestamo.max_dias_profesor": "0",
        "prestamo.hora_vencimiento": "25:00",
        "sala.horas": "1.5",
      }),
    ).toMatchObject({
      "prestamo.max_libros": "✗ Debe ser al menos 1.",
      "prestamo.dias_domicilio": "✗ Debe ser al menos 1.",
      "prestamo.max_dias_profesor": "✗ Debe ser al menos 1.",
      "prestamo.hora_vencimiento": "✗ Escribe una hora válida.",
      "sala.horas": "✗ Escribe un número entero.",
    });
  });

  it("modalidades por tipo: lo que no se marca no se puede pedir", () => {
    const CLAVE = "usuarios.modalidades_por_tipo";
    expect(
      resultado("prestamos", {
        [`${CLAVE}.alumno`]: ["domicilio", "sala"],
        [`${CLAVE}.empleado`]: "sala",
        [`${CLAVE}.profesor`]: ["domicilio", "sala", "fotocopia"],
      })[CLAVE],
    ).toEqual({
      alumno: ["domicilio", "sala"],
      empleado: ["sala"],
      profesor: ["domicilio", "sala", "fotocopia"],
      publico: [],
    });
    expect(
      resultado("prestamos", { [`${CLAVE}.publico`]: "regalo" })[CLAVE],
    ).toBe("✗ Modalidad no válida.");
  });

  it("modalidades por tipo: por defecto, el público no lleva libros a domicilio", () => {
    const { defecto, esquema } = PARAMETROS["usuarios.modalidades_por_tipo"];
    const todas = ["domicilio", "sala", "fotocopia"];
    expect(defecto).toEqual({
      alumno: todas,
      empleado: todas,
      profesor: todas,
      publico: ["sala", "fotocopia"],
    });
    const { publico: _, ...sinPublico } = defecto;
    expect(esquema.safeParse(sinPublico).success).toBe(false);
  });

  it("solicitud en línea: tipos por casillas y tope diario", () => {
    const TIPOS = "usuarios.solicitan_en_linea";
    const TOPE = "prestamo.max_sin_recoger_dia";
    expect(PARAMETROS[TIPOS].defecto).toEqual([
      "alumno",
      "empleado",
      "profesor",
    ]);
    expect(PARAMETROS[TOPE].defecto).toBe(3);
    expect(
      resultado("prestamos", { [TIPOS]: ["alumno", "publico"], [TOPE]: "5" }),
    ).toMatchObject({ [TIPOS]: ["alumno", "publico"], [TOPE]: 5 });
    // Sin ninguno, nadie solicita en línea.
    expect(resultado("prestamos", { [TOPE]: "0" })).toMatchObject({
      [TIPOS]: [],
      [TOPE]: "✗ Debe ser al menos 1.",
    });
    expect(resultado("prestamos", { [TIPOS]: "rector" })[TIPOS]).toBe(
      "✗ Tipo de usuario no válido.",
    );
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
  fin: "20:00",
  modalidades: ["domicilio", "sala", "fotocopia"],
  ...cambios,
});

describe("horario por bloques", () => {
  const revisar = (bloques: unknown) => {
    const r = PARAMETROS["biblioteca.horario"].esquema.safeParse(bloques);
    if (r.success) return r.data;
    const { path, message } = r.error.issues[0];
    return path.length ? `${path.join(".")}: ${message}` : message;
  };

  it.each([
    ["sin bloques", [], "Abre al menos un día."],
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
      "cierra al abrir",
      [bloque({ fin: "07:00" })],
      "0.fin: Debe ser después de abrir.",
    ],
    [
      "día repetido",
      [bloque(), bloque({ dias: [5, 6] })],
      "1.dias: Cada día lleva un solo horario.",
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

  it("los días de cada bloque no se repiten y lo guardado con «hasta» se lee sin él", () => {
    expect(
      revisar([bloque(), bloque({ dias: [6], fin: "14:00" })]),
    ).toHaveLength(2);
    expect(revisar([bloque({ hasta: "19:30" })])).toEqual([bloque()]);
  });

  it("el formulario manda el horario en un solo campo", () => {
    const enviar = (horario: string) =>
      resultado("biblioteca", {
        "biblioteca.horario": horario,
        "prestamo.ventana_recogida_min": "45",
      });
    expect(enviar(JSON.stringify([bloque()]))).toEqual({
      "biblioteca.horario": [bloque()],
      "prestamo.ventana_recogida_min": 45,
    });
    for (const roto of ["", "{", "null", "[3]"])
      expect(enviar(roto)["biblioteca.horario"]).toMatch(/^✗/);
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
