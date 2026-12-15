import { describe, expect, it } from "vitest";
import { fechaPublicacionValida } from "./fecha-publicacion";

const ahora = new Date("2026-12-02");

describe("fechaPublicacionValida", () => {
  it.each(["1994", "c1991", "s.f.", "2027"])("acepta %s", (f) => {
    expect(fechaPublicacionValida(f, ahora)).toBe(true);
  });
  it.each([
    "[1994]",
    "1971, 1972",
    "1988-1991",
    "it press",
    "2020.",
    "2028",
  ])("rechaza %s", (f) => {
    expect(fechaPublicacionValida(f, ahora)).toBe(false);
  });
});
