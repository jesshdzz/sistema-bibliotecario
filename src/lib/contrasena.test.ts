import { expect, test } from "vitest";
import { CONTRASENA, errorContrasena, REGLAS_CONTRASENA } from "./contrasena";

const [longitud, mayuscula, especial] = REGLAS_CONTRASENA;

test("longitud mínima", () => {
  expect(longitud.cumple("a".repeat(CONTRASENA.min - 1))).toBe(false);
  expect(longitud.cumple("a".repeat(CONTRASENA.min))).toBe(true);
});

test("mayúscula, incluidas las acentuadas y la Ñ", () => {
  expect(mayuscula.cumple("sin mayus")).toBe(false);
  expect(mayuscula.cumple("conA")).toBe(true);
  expect(mayuscula.cumple("ñandÚ")).toBe(true);
  expect(mayuscula.cumple("Ñandu")).toBe(true);
});

test("carácter especial: ni letras, ni números, ni espacios", () => {
  expect(especial.cumple("abcÁÑ123")).toBe(false);
  expect(especial.cumple("con espacio")).toBe(false);
  expect(especial.cumple("a!")).toBe(true);
  expect(especial.cumple("a_b")).toBe(true);
  expect(especial.cumple("a.b")).toBe(true);
});

test("errorContrasena", () => {
  expect(errorContrasena("Biblioteca#1")).toBeUndefined();
  expect(errorContrasena("Corta#")).toMatch(/al menos 8 caracteres/);
  expect(errorContrasena("biblioteca#1")).toMatch(/mayúscula/);
  expect(errorContrasena("Biblioteca1")).toMatch(/especial/);
  expect(errorContrasena(`A#${"a".repeat(CONTRASENA.max)}`)).toMatch(
    /máximo 128/,
  );
});
