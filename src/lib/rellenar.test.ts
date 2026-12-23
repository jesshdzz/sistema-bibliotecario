import { describe, expect, it } from "vitest";
import { rellenar } from "./rellenar";

const EXILIO = {
  isbn: "9681610628",
  campos: { titulo: "Exilio interior", autorPrincipal: "Vallarino, Roberto" },
};
const CONCRETE = {
  isbn: "0201558025",
  campos: { titulo: "Concrete mathematics", editorial: "Addison-Wesley" },
};
const VACIO = { titulo: "", autorPrincipal: "", editorial: "" };

describe("rellenar", () => {
  it("la primera vez llena lo vacío y agrega el ISBN", () => {
    expect(rellenar({ campos: VACIO, isbns: [] }, undefined, EXILIO)).toEqual({
      campos: { ...VACIO, ...EXILIO.campos },
      isbns: ["9681610628"],
      puesto: {
        campos: { ...VACIO, ...EXILIO.campos },
        isbn: "9681610628",
      },
    });
  });

  it("otro libro reemplaza al anterior, también lo que ya no trae", () => {
    const uno = rellenar({ campos: VACIO, isbns: [] }, undefined, EXILIO);
    const dos = rellenar(uno, uno.puesto, CONCRETE);
    expect(dos.campos).toEqual({
      titulo: "Concrete mathematics",
      autorPrincipal: "",
      editorial: "Addison-Wesley",
    });
    expect(dos.isbns).toEqual(["0201558025"]);
  });

  it("respeta lo escrito a mano, aunque sea sobre lo que puso la búsqueda", () => {
    const uno = rellenar(
      { campos: { ...VACIO, editorial: "FCE" }, isbns: ["9780306406157"] },
      undefined,
      EXILIO,
    );
    const corregido = {
      campos: { ...VACIO, ...uno.campos, titulo: "Exilio", editorial: "FCE" },
      isbns: uno.isbns,
    };
    const dos = rellenar(corregido, uno.puesto, CONCRETE);
    expect(dos.campos).toEqual({ autorPrincipal: "" });
    expect(dos.isbns).toEqual(["9780306406157", "0201558025"]);
  });

  it("un ISBN escrito a mano no se repite ni se reemplaza después", () => {
    const uno = rellenar(
      { campos: VACIO, isbns: ["968-16-1062-8"] },
      undefined,
      EXILIO,
    );
    expect(uno.isbns).toEqual(["968-16-1062-8"]);
    const dos = rellenar(
      { campos: VACIO, isbns: uno.isbns },
      uno.puesto,
      CONCRETE,
    );
    expect(dos.isbns).toEqual(["968-16-1062-8", "0201558025"]);
  });

  it("usa el renglón de ISBN vacío", () => {
    const r = rellenar(
      { campos: VACIO, isbns: ["", "9780306406157"] },
      undefined,
      EXILIO,
    );
    expect(r.isbns).toEqual(["9681610628", "9780306406157"]);
  });
});
