import { expect, test } from "vitest";
import { cambios } from "./historial";

const base = {
  id: "x",
  titulo: "Redes",
  editorial: "Alfa",
  idioma: "espanol",
  esTesis: false,
  isbns: [
    { isbn: "2", nota: null },
    { isbn: "1", nota: "v. 1" },
  ],
  materias: ["b", "a"],
  actualizadoEn: "2026-12-15",
};

test("solo lo que cambió, con su etiqueta y el nombre de los códigos", () => {
  const despues = {
    ...base,
    editorial: null,
    idioma: "ingles",
    esTesis: true,
    materias: ["a", "b", "c"],
    actualizadoEn: "2026-12-16",
  };
  expect(
    cambios(base, despues, {
      idioma: { espanol: "Español", ingles: "Inglés" },
    }),
  ).toEqual([
    { etiqueta: "Editorial", antes: "Alfa", despues: "" },
    { etiqueta: "Idioma", antes: "Español", despues: "Inglés" },
    {
      etiqueta: "Encabezamientos de materia (temas)",
      antes: "a; b",
      despues: "a; b; c",
    },
    { etiqueta: "Es tesis", antes: "No", despues: "Sí" },
  ]);
});

test("el orden de ISBN y temas, o una columna que aún no existía, no son cambios", () => {
  const despues = {
    ...base,
    isbns: base.isbns.toReversed(),
    materias: base.materias.toReversed(),
    coautor: null,
  };
  expect(cambios(base, despues, {})).toEqual([]);
});

test("recorta los textos largos", () => {
  const [c] = cambios(base, { ...base, contenido: "x".repeat(5000) }, {});
  expect(c.despues).toHaveLength(201);
});
