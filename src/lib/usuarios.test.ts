import { describe, expect, it } from "vitest";
import { datosTipo, reglaRol } from "./usuarios";

const carreras = new Map([
  ["ICO", { etiqueta: "Ingeniería en Computación", semestreMax: 10 }],
]);

describe("datosTipo", () => {
  const alumno = {
    tipoSolicitado: "alumno",
    matricula: "2021001101",
    carrera: "ICO",
    semestre: "5",
    email: "a@gmail.com",
  };

  it("convierte el semestre del formulario y no exige correo institucional", () => {
    expect(datosTipo(alumno, carreras)).toEqual({
      datos: {
        tipoSolicitado: "alumno",
        matricula: "2021001101",
        carrera: "ICO",
        semestre: 5,
        numeroTrabajador: null,
      },
    });
  });

  it("semestre vacío es obligatorio", () => {
    expect(datosTipo({ ...alumno, semestre: "" }, carreras)).toEqual({
      error: "El semestre es obligatorio.",
      campo: "semestre",
    });
  });

  it("semestre no numérico lo dice", () => {
    expect(datosTipo({ ...alumno, semestre: "cinco" }, carreras)).toEqual({
      error: "El semestre debe ser un número.",
      campo: "semestre",
    });
  });

  it("público borra los datos de alumno y trabajador", () => {
    expect(
      datosTipo(
        { tipoSolicitado: "publico", matricula: "2021001101" },
        carreras,
      ),
    ).toEqual({
      datos: {
        tipoSolicitado: "publico",
        matricula: null,
        carrera: null,
        semestre: null,
        numeroTrabajador: null,
      },
    });
  });
});

describe("reglaRol", () => {
  const base = { actorId: "a1", objetivoId: "a2", administradores: 2 };

  it("nadie se quita su propio rol de administrador", () => {
    expect(
      reglaRol({
        ...base,
        objetivoId: "a1",
        rolActual: "administrador",
        rolNuevo: "bibliotecario",
      }),
    ).toBe("No puedes quitarte tu propio rol de administrador.");
  });

  it("debe quedar al menos un administrador", () => {
    expect(
      reglaRol({
        ...base,
        administradores: 1,
        rolActual: "administrador",
        rolNuevo: "usuario",
      }),
    ).toBe("Debe quedar al menos un administrador.");
  });

  it("lo demás pasa", () => {
    expect(
      reglaRol({ ...base, rolActual: "administrador", rolNuevo: "usuario" }),
    ).toBeNull();
    expect(
      reglaRol({ ...base, rolActual: "usuario", rolNuevo: "bibliotecario" }),
    ).toBeNull();
  });
});
