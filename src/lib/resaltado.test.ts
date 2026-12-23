import { describe, expect, it } from "vitest";
import { crearPatron, otrasCoincidencias, trozos } from "./resaltado";

/** El texto con lo resaltado entre corchetes. */
const marcar = (texto: string, terminos: Parameters<typeof crearPatron>[0]) =>
  trozos(texto, crearPatron(terminos))
    .map((t) => (t.marcado ? `[${t.texto}]` : t.texto))
    .join("");

describe("resaltado", () => {
  it("un código coincide en cualquier parte, con o sin separadores", () => {
    expect(marcar("9683809324", { dentro: ["96838"] })).toBe("[96838]09324");
    expect(marcar("9683809324", { dentro: ["380-93"] })).toBe("968[38093]24");
    expect(marcar("PQ2226\n.C65 D8", { codigos: ["pq2226 c65"] })).toBe(
      "[PQ2226\n.C65] D8",
    );
  });

  it("una palabra coincide al inicio de otra, sin acentos ni mayúsculas", () => {
    expect(marcar("Física y metafísica", { inicio: ["fisi"] })).toBe(
      "[Físi]ca y metafísica",
    );
    expect(marcar("El Niño", { inicio: ["NIÑO"] })).toBe("El [Niño]");
    expect(marcar("C++ y C#", { inicio: ["c++"] })).toBe("[C++] y C#");
  });

  it("una palabra entera no marca las que empiezan igual", () => {
    expect(marcar("La red de reducción", { enteras: ["red"] })).toBe(
      "La [red] de reducción",
    );
  });

  it("sin nada que buscar no marca nada", () => {
    expect(crearPatron({ dentro: ["-"], inicio: [] })).toBeNull();
    expect(trozos("Redes", null)).toEqual([
      { inicio: 0, texto: "Redes", marcado: false },
    ]);
  });
});

describe("otrasCoincidencias", () => {
  const patron = crearPatron({ inicio: ["redes", "lopez"] });

  it("agrega solo los datos con algo que no está ya a la vista", () => {
    expect(
      otrasCoincidencias(
        ["Redes de computadoras"],
        [
          ["Tema", "Redes"],
          ["Coautor", "López, Ana"],
          ["Editor", "López, Ana"],
          ["Traductor", null],
        ],
        patron,
      ),
    ).toEqual([{ etiqueta: "Coautor", texto: "López, Ana" }]);
  });

  it("de un texto largo muestra solo el fragmento que coincide", () => {
    const largo = `${"uno dos ".repeat(100)}redes ${"tres cuatro ".repeat(100)}`;
    const [{ texto }] = otrasCoincidencias([], [["Contenido", largo]], patron);
    expect(texto).toMatch(/^…(uno|dos) .*redes tres.*…$/);
    expect(texto.length).toBeLessThan(170);
  });

  it("sin patrón no hay coincidencias", () => {
    expect(otrasCoincidencias([], [["Tema", "Redes"]], null)).toEqual([]);
  });
});
