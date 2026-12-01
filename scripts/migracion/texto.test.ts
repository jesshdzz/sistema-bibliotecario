import { describe, expect, it } from "vitest";
import {
  aNombre,
  aOracion,
  carreraDe,
  categoriaDe,
  materialAudiovisual,
  obtencionDe,
  quitarPrefijo,
  separarIsbn,
  separarMaterias,
} from "./texto.ts";

describe("aOracion", () => {
  it("las abreviaturas sin vocales y las letras sueltas con punto van en minúscula", () => {
    expect(aOracion("TR. ELVIO GANDOLFO ; ED. 1 V. (TOMO I)")).toBe(
      "Tr. Elvio gandolfo ; ed. 1 v. (Tomo I)",
    );
    expect(aOracion("T. II. XML")).toBe("T. II. XML");
  });

  it("convierte a oración", () => {
    expect(aOracion("EL MUNDO DE ANTON CHEJOV : CUENTOS")).toBe(
      "El mundo de anton chejov : cuentos",
    );
  });
  it("capitaliza tras signos de fin y de apertura", () => {
    expect(aOracion("¿QUE ES ESTO? SI. -- OTRO")).toBe(
      "¿Que es esto? Si. -- Otro",
    );
  });
  it("conserva romanos, siglas y palabras sin vocales", () => {
    expect(aOracion("TOMO XIV DE LA UNAM Y XML")).toBe(
      "Tomo XIV de la UNAM y XML",
    );
    expect(aOracion("MI CASA")).toBe("Mi casa");
  });
  it("pasa a minúsculas las palabras con dígitos", () => {
    expect(aOracion("2A. EDICION")).toBe("2a. Edicion");
  });
});

describe("aNombre", () => {
  it("usa inicial mayúscula y partículas en minúscula", () => {
    expect(aNombre("GARCIA MARQUEZ, GABRIEL DE LA CRUZ")).toBe(
      "Garcia Marquez, Gabriel de la Cruz",
    );
    expect(aNombre("DE LA TORRE")).toBe("De la Torre");
  });
  it("capitaliza tras guion y apóstrofo", () => {
    expect(aNombre("D'AMICO FERNANDEZ-GOLFIN O'BRIEN")).toBe(
      "D'Amico Fernandez-Golfin O'Brien",
    );
  });
  it("conserva siglas y las iniciales", () => {
    expect(aNombre("INSTITUTO POLITECNICO NACIONAL IPN")).toBe(
      "Instituto Politecnico Nacional IPN",
    );
    expect(aNombre("J. A. PEREZ")).toBe("J. A. Perez");
  });
});

describe("separarMaterias", () => {
  it("separa y convierte", () => {
    expect(
      separarMaterias(
        "1. COMPUTADORAS. 2. PROCESAMIENTO ELECTRONICO DE DATOS.",
      ),
    ).toEqual(["Computadoras", "Procesamiento electronico de datos"]);
  });
  it("trata las subdivisiones y descarta repetidas", () => {
    expect(
      separarMaterias("1. MEXICO - HISTORIA. 2. MEXICO - HISTORIA."),
    ).toEqual(["Mexico - Historia"]);
  });
});

describe("separarIsbn", () => {
  it("un ISBN con nota sobrante", () => {
    expect(separarIsbn("0-521-47775-1 (47777-8)")).toEqual([
      { isbn: "0521477751", nota: "47777-8" },
    ]);
  });
  it("varios ISBN con notas", () => {
    expect(
      separarIsbn("970-13-4830-3 (TOMO I) 970-13-4831-1 (TOMO II)"),
    ).toEqual([
      { isbn: "9701348303", nota: "Tomo I" },
      { isbn: "9701348311", nota: "Tomo II" },
    ]);
    const r = separarIsbn(
      "978-607-7921-58-5 (FONTAMARA) / 978-607-7771-36-4 (UAEM)",
    );
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual({ isbn: "9786077921585", nota: "Fontamara" });
    expect(r[1].isbn).toBe("9786077771364");
  });
  it("deja tal cual lo que no es ISBN", () => {
    expect(separarIsbn("0188-8420")).toEqual([
      { isbn: "0188-8420", nota: null },
    ]);
    expect(separarIsbn("M-398-9910-6")).toEqual([
      { isbn: "M-398-9910-6", nota: null },
    ]);
  });
});

describe("categoría y prefijo", () => {
  it("INEGI", () => {
    expect(categoriaDe("I HA767 C45 I58 1997", false)).toBe("INEGI");
    expect(quitarPrefijo("I HA767 C45 I58 1997")).toBe("HA767 C45 I58 1997");
  });
  it("CD es Libros y revistas", () => {
    expect(categoriaDe("CD QA76.73 C62", false)).toBe("Libros y revistas");
    expect(quitarPrefijo("CD QA76.73 C62")).toBe("QA76.73 C62");
  });
  it("sin prefijo, tesis por tabla y vacío", () => {
    expect(categoriaDe("QA76.73 T44 N44", false)).toBe("Libros y revistas");
    expect(quitarPrefijo("QA76.73 T44 N44")).toBe("QA76.73 T44 N44");
    expect(categoriaDe("QA76", true)).toBe("Tesis");
    expect(categoriaDe("T QA76", false)).toBe("Tesis");
    expect(categoriaDe("C PQ1", false)).toBe("Consulta");
    expect(categoriaDe("P PQ1", false)).toBe("Posgrado");
    expect(quitarPrefijo("")).toBeNull();
  });
});

describe("obtencionDe", () => {
  it("mapea los códigos", () => {
    expect(obtencionDe("DONACION")).toBe("donacion");
    expect(obtencionDe("NONADO")).toBe("donacion");
    expect(obtencionDe("COMRA")).toBe("compra");
    expect(obtencionDe("REPOSICION")).toBe("reposicion");
    expect(obtencionDe("OTRO")).toBeNull();
    expect(obtencionDe(null)).toBeNull();
  });
});

describe("materialAudiovisual", () => {
  it("solo el prefijo CD", () => {
    expect(materialAudiovisual("CD QA76 .C65")).toBe(true);
    expect(materialAudiovisual(" CD QA76")).toBe(true);
    expect(materialAudiovisual("T QA76")).toBe(false);
    expect(materialAudiovisual("QA76 .C65")).toBe(false);
    expect(materialAudiovisual(null)).toBe(false);
  });
});

describe("carreraDe", () => {
  it("equivale carreras heredadas al catálogo", () => {
    expect(carreraDe("2")).toBe("ICO");
    expect(carreraDe("10")).toBe("MAE");
    expect(carreraDe("9")).toBe("POS");
    expect(carreraDe("17")).toBe("IFA");
  });

  it("0, 1, desconocidos y null → null", () => {
    for (const c of ["0", "1", "16", "99", "", null])
      expect(carreraDe(c)).toBeNull();
  });
});
