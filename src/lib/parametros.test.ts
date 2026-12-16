import { describe, expect, it, vi } from "vitest";
import { DATOS_ANEXOS } from "./biblioteca";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const { CAMPOS_EXIGIBLES, cambiosFormulario, PARAMETROS, textoHorario } =
  await import("./parametros");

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
        "prestamo.hora_vencimiento": "09:30",
        "sala.horas": "3",
      }),
    ).toEqual({
      "prestamo.ventana_recogida_min": 45,
      "prestamo.max_libros": 2,
      "prestamo.hora_vencimiento": "09:30",
      "sala.horas": 3,
    });
  });

  it("préstamos: vacío, cero, decimales y horas imposibles se rechazan", () => {
    expect(
      resultado("prestamos", {
        "prestamo.ventana_recogida_min": "",
        "prestamo.max_libros": "0",
        "prestamo.hora_vencimiento": "25:00",
        "sala.horas": "1.5",
      }),
    ).toEqual({
      "prestamo.ventana_recogida_min": "✗ Escribe un número entero.",
      "prestamo.max_libros": "✗ Debe ser al menos 1.",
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

  it("horario: exige un día y que cierre después de abrir", () => {
    const horario = (dias: string[], abre: string, cierra: string) =>
      resultado("biblioteca", {
        "biblioteca.horario.dias": dias,
        "biblioteca.horario.abre": abre,
        "biblioteca.horario.cierra": cierra,
      })["biblioteca.horario"];
    expect(horario(["1", "6"], "08:00", "14:00")).toEqual({
      dias: [1, 6],
      abre: "08:00",
      cierra: "14:00",
    });
    expect(horario([], "08:00", "14:00")).toBe("✗ Elige al menos un día.");
    expect(horario(["1"], "14:00", "08:00")).toBe(
      "✗ La hora de cierre debe ser posterior a la de apertura.",
    );
    expect(horario(["8"], "08:00", "14:00")).toBe("✗ Día no válido.");
  });
});

it.each([
  [[1, 2, 3, 4, 5], "Lunes a viernes, de 07:00 a 20:00"],
  [[1, 3, 5], "Lunes, miércoles y viernes, de 07:00 a 20:00"],
  [[1, 2, 3, 4, 5, 7], "Lunes a viernes y domingo, de 07:00 a 20:00"],
  [[6, 7], "Sábado y domingo, de 07:00 a 20:00"],
  [[6], "Sábado, de 07:00 a 20:00"],
])("textoHorario %j", (dias, esperado) => {
  expect(textoHorario({ dias, abre: "07:00", cierra: "20:00" })).toBe(esperado);
});

it("los datos anexos se pueden exigir al capturar", () => {
  expect(CAMPOS_EXIGIBLES).toMatchObject(DATOS_ANEXOS);
});
