import { describe, expect, it } from "vitest";
import { lccParsea, ordenLcc } from "./lcc";

describe("ordenLcc", () => {
  it("ordena por letras de clase", () => {
    expect(ordenLcc("Q") < ordenLcc("QA")).toBe(true);
  });

  it("rellena el número de clase", () => {
    expect(ordenLcc("PQ999") < ordenLcc("PQ2226")).toBe(true);
  });

  it("ordena la clase sin decimal antes que con decimal", () => {
    expect(ordenLcc("QA76 T44") < ordenLcc("QA76.73 T44")).toBe(true);
  });

  it("ignora los puntos y espacios de los cutters", () => {
    expect(ordenLcc("QA76.73 .T44 N44")).toBe(ordenLcc("QA76.73 T44 N44"));
  });

  it("ordena cutters", () => {
    expect(ordenLcc("PQ2226 .C65 D8") < ordenLcc("PQ2226 .C7 D8")).toBe(true);
  });

  it("devuelve el texto en mayúsculas si no parsea", () => {
    expect(ordenLcc(" sin clase ")).toBe("SIN CLASE");
  });
});

describe("lccParsea", () => {
  it("acepta clase y número con cutters", () => {
    expect(lccParsea("PQ2226 .C65 D8")).toBe(true);
    expect(lccParsea(" qa76.73 .T44")).toBe(true);
  });

  it("rechaza texto sin clase o con prefijo de categoría", () => {
    expect(lccParsea("sin clase")).toBe(false);
    expect(lccParsea("T PQ2226")).toBe(false);
    expect(lccParsea("")).toBe(false);
  });
});
