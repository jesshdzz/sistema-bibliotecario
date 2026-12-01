import { describe, expect, it } from "vitest";
import { leerFila } from "./dump.ts";

describe("leerFila", () => {
  it("cadena con comilla doblada", () => {
    expect(leerFila("'O''Brien')", 0)[0]).toEqual(["O'Brien"]);
  });

  it("barra invertida escapa el carácter siguiente (standard_conforming_strings = off)", () => {
    // `\\` es una sola barra y no cierra ni escapa la comilla que sigue
    expect(leerFila("'a\\\\b')", 0)[0]).toEqual(["a\\b"]);
    expect(leerFila("'a\\\\')", 0)[0]).toEqual(["a\\"]);
  });

  it("NULL, números y espacios → null o texto", () => {
    expect(leerFila("NULL, 42, '   ', '' )", 0)[0]).toEqual([
      null,
      "42",
      null,
      null,
    ]);
  });

  it("coma y paréntesis dentro de comillas", () => {
    expect(leerFila("'a, (b)', 'c')", 0)[0]).toEqual(["a, (b)", "c"]);
  });

  it("devuelve la posición justo después del `)`", () => {
    const s = "(1, 'x');\nINSERT";
    const [valores, fin] = leerFila(s, 1);
    expect(valores).toEqual(["1", "x"]);
    expect(s.slice(fin)).toBe(";\nINSERT");
  });
});
