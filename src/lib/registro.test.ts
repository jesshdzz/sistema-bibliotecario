import { expect, test } from "vitest";
import { datosRegistro, NOMBRE_MAX, nombreRegistro } from "./registro";

const dominios = {
  alumno: ["gs.utm.mx"],
  trabajador: ["gs.utm.mx", "mixteco.utm.mx"],
};
const carreras = new Map([
  ["ICO", { etiqueta: "Ingeniería en Computación", semestreMax: 10 }],
  ["POS", { etiqueta: "Posgrado", semestreMax: 4 }],
]);
const ctx = { dominios, carreras };
const email = "a@gs.utm.mx";

const alumno = {
  email,
  tipoSolicitado: "alumno",
  matricula: " 2021001101 ",
  carrera: "ICO",
  semestre: 5,
};

test("alumno completo: recorta espacios", () => {
  expect(datosRegistro(alumno, ctx)).toEqual({
    datos: {
      tipoSolicitado: "alumno",
      matricula: "2021001101",
      carrera: "ICO",
      semestre: 5,
      numeroTrabajador: null,
    },
  });
});

test("alumno sin matrícula falla", () => {
  expect(datosRegistro({ ...alumno, matricula: "  " }, ctx)).toHaveProperty(
    "error",
  );
});

test("la matrícula lleva 10 dígitos, sin letras", () => {
  for (const matricula of ["202100110A", "ABCDEFGHIJ", "2021 01101", "123"])
    expect(datosRegistro({ ...alumno, matricula }, ctx)).toEqual({
      error: "La matrícula debe tener 10 dígitos, sin letras ni espacios.",
      campo: "matricula",
    });
});

test("el número de trabajador solo lleva dígitos", () => {
  const entrada = { email, tipoSolicitado: "empleado" };
  for (const numeroTrabajador of ["T-9", "1 09"])
    expect(datosRegistro({ ...entrada, numeroTrabajador }, ctx)).toEqual({
      error: "El número de trabajador solo lleva dígitos.",
      campo: "numeroTrabajador",
    });
});

test("semestre 0 falla", () => {
  expect(datosRegistro({ ...alumno, semestre: 0 }, ctx)).toHaveProperty(
    "error",
  );
});

test("carrera y semestre contra el catálogo", () => {
  const con = (carrera: string, semestre: number) =>
    datosRegistro({ ...alumno, carrera, semestre }, ctx);
  expect(con("XXX", 1)).toEqual({
    error: "Elige una carrera válida.",
    campo: "carrera",
  });
  expect(con("toString", 1)).toHaveProperty("error");
  expect(con("POS", 5)).toEqual({
    error: "El semestre debe estar entre 1 y 4.",
    campo: "semestre",
  });
  expect(con("POS", 4)).toHaveProperty("datos");
  expect(con("ICO", 10)).toHaveProperty("datos");
  expect(con("ICO", 11)).toHaveProperty("error");
});

test.each([
  "empleado",
  "profesor",
])("%s sin número falla; con número descarta datos de alumno", (tipoSolicitado) => {
  expect(datosRegistro({ tipoSolicitado, email }, ctx)).toEqual({
    error: "El número de trabajador es obligatorio.",
    campo: "numeroTrabajador",
  });
  expect(
    datosRegistro({ ...alumno, tipoSolicitado, numeroTrabajador: "109" }, ctx),
  ).toEqual({
    datos: {
      tipoSolicitado,
      matricula: null,
      carrera: null,
      semestre: null,
      numeroTrabajador: "109",
    },
  });
});

test("«trabajador» ya no es un tipo", () => {
  expect(
    datosRegistro(
      { email, tipoSolicitado: "trabajador", numeroTrabajador: "109" },
      ctx,
    ),
  ).toHaveProperty("error");
});

test("público (o ausente) descarta campos extra", () => {
  const vacio = {
    matricula: null,
    carrera: null,
    semestre: null,
    numeroTrabajador: null,
  };
  expect(datosRegistro({ ...alumno, tipoSolicitado: "publico" }, ctx)).toEqual({
    datos: { tipoSolicitado: "publico", ...vacio },
  });
  expect(datosRegistro({ matricula: "x" }, ctx)).toEqual({
    datos: { tipoSolicitado: "publico", ...vacio },
  });
});

const ok = (tipoSolicitado: string, email: string, extra = {}) =>
  datosRegistro(
    { ...alumno, tipoSolicitado, numeroTrabajador: "109", email, ...extra },
    ctx,
  );

test("correo institucional según tipo", () => {
  expect(ok("alumno", "a@gs.utm.mx")).toHaveProperty("datos");
  expect(ok("alumno", "a@mixteco.utm.mx")).toHaveProperty("error");
  for (const tipo of ["empleado", "profesor"]) {
    expect(ok(tipo, "a@gs.utm.mx")).toHaveProperty("datos");
    expect(ok(tipo, "a@mixteco.utm.mx")).toHaveProperty("datos");
    expect(ok(tipo, "a@gmail.com")).toHaveProperty("error");
  }
  expect(ok("publico", "a@gmail.com")).toHaveProperty("datos");
  expect(ok("alumno", "x@evilgs.utm.mx")).toHaveProperty("error");
  expect(ok("alumno", "X@GS.UTM.MX")).toHaveProperty("datos");
});

test("sin dominios no exige correo institucional", () => {
  const externo = { ...alumno, email: "a@gmail.com" };
  expect(datosRegistro(externo, ctx)).toHaveProperty("error");
  expect(datosRegistro(externo, { dominios: null, carreras })).toHaveProperty(
    "datos",
  );
});

test("el error dice en qué campo está", () => {
  expect(datosRegistro({ ...alumno, matricula: "123" }, ctx)).toHaveProperty(
    "campo",
    "matricula",
  );
  expect(
    datosRegistro({ ...alumno, email: "a@gmail.com" }, ctx),
  ).toHaveProperty("campo", "email");
});

test("nombre: recorta y exige de 1 a 120 caracteres, con alguna letra", () => {
  expect(nombreRegistro("  Ana López ")).toEqual({ nombre: "Ana López" });
  expect(nombreRegistro("Ma. José O’Neill-Peña")).toHaveProperty("nombre");
  for (const nombre of ["Ana 2", "Ana <b>"])
    expect(nombreRegistro(nombre)).toEqual({
      error: "El nombre solo lleva letras, sin números ni símbolos.",
    });
  expect(nombreRegistro("x".repeat(NOMBRE_MAX))).toHaveProperty("nombre");
  expect(nombreRegistro("x".repeat(NOMBRE_MAX + 1))).toHaveProperty("error");
  for (const vacio of ["", "   ", "\u200b", undefined])
    expect(nombreRegistro(vacio)).toEqual({
      error: "El nombre es obligatorio.",
    });
});
