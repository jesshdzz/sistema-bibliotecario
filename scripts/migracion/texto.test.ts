import { describe, expect, it } from "vitest";
import {
  aNombre,
  aOracion,
  apartadosDe,
  carreraDe,
  categoriaDe,
  fichasDe,
  materialAudiovisual,
  obtencionDe,
  quitarPrefijo,
  separarAnPub,
  separarIsbn,
  separarMaterias,
  separarPersonas,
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
    // Así llegan tres ejemplares, en la columna de la copia.
    expect(obtencionDe("COM")).toBe("compra");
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

describe("separarAnPub", () => {
  it.each([
    [
      "ESCUELA NACIONAL DE ESTUDIOS PROFESIONALES ARAGON, 1988.",
      "ESCUELA NACIONAL DE ESTUDIOS PROFESIONALES ARAGON",
      "1988",
    ],
    ["GEOGRAFIA E INFORMATICA, 1983.", "GEOGRAFIA E INFORMATICA", "1983"],
    [
      "ESCUELA TECNICA SUPERIOR DE INGENIEROS INDUSTRIALES, 1971, 1991.",
      "ESCUELA TECNICA SUPERIOR DE INGENIEROS INDUSTRIALES",
      "1971, 1991",
    ],
    [
      "TAB., MEXICO : LA UNIVERSIDAD, 1989.",
      "TAB., MEXICO : LA UNIVERSIDAD",
      "1989",
    ],
    ["INC., 1991-2000", "INC.", "1991-2000"],
    ["RENTICE-HALL,1980.", "RENTICE-HALL", "1980"],
    ["FACULTAD DE INGENIERIA, [S. A.].", "FACULTAD DE INGENIERIA", "s.f."],
    ["ENEP ARAGON, S.A.", "ENEP ARAGON", "s.f."],
    ["GEOGRAFIA E INFORMATICA, S.A.", "GEOGRAFIA E INFORMATICA", "s.f."],
    ["1988.", null, "1988"],
    ["C1991.", null, "c1991"],
    ["2002, 2005.", null, "2002, 2005"],
    ["[2016].", null, "[2016]"],
    ["1998-1999.", null, "1998-1999"],
    ["[1993?].", null, "[1993?]"],
    ["1997. 1988", null, "1997. 1988"],
    ["IT PRESS", null, "it press"],
    [
      "OAXACA, MEXICO, UNIVERSIDAD DE LA CAÑADA. 2013.",
      null,
      "oaxaca, mexico, universidad de la cañada. 2013",
    ],
  ])("%s", (entrada, institucion, fecha) => {
    expect(separarAnPub(entrada)).toEqual({ institucion, fecha });
  });

  it.each([
    "[S. A.].",
    "[S.A.].",
    "S.A.",
    "S. A.",
    "[S. A].",
    "[S.A].",
    "[S. A.]",
    "[S. A.).",
    "[S. F.].",
    "[S.F.].",
    "[S. .A.].",
  ])("sin año: %s", (entrada) => {
    expect(separarAnPub(entrada)).toEqual({ institucion: null, fecha: "s.f." });
  });
});

describe("fichasDe", () => {
  it("lee una ficha por línea e ignora vacías y comentarios", () => {
    expect(fichasDe("﻿# duplicadas\r\n2388\n\n 2872 # mismo año\n")).toEqual([
      2388, 2872,
    ]);
  });

  it("rechaza líneas que no son un número de ficha", () => {
    expect(() => fichasDe("2388\n978-968-18-6997-7\n")).toThrow("línea 2");
  });
});

it.each([
  [
    "II. SANCHEZ-CORDERO, VICTOR. III. FIGUEROA, FERNANDA.",
    "SANCHEZ-CORDERO, VICTOR; FIGUEROA, FERNANDA",
  ],
  [
    "LOWY, P. II. GIROD, C. III. IRLANDE, J. IV. KEMPF, A. V. MARTIN, FRANCISCO, TR.",
    "LOWY, P.; GIROD, C.; IRLANDE, J.; KEMPF, A.; MARTIN, FRANCISCO",
  ],
  [
    "LUERSSEN, GEORGE V. II. PENDLETON, JOSEPH S.",
    "LUERSSEN, GEORGE V.; PENDLETON, JOSEPH S.",
  ],
  ["FOMIN, S. V.", "FOMIN, S. V."],
  [
    "GAMBOSI, G. II. VAZQUEZ, A. III. RIOS, B. IV. KANN, V.",
    "GAMBOSI, G.; VAZQUEZ, A.; RIOS, B.; KANN, V.",
  ],
  [
    "II. MADRID, HUMBERTO. / III. SOSA, EVA. IV. MEDEROS BRU, MARIA V. V. GUERRA ONES, VALIA.",
    "MADRID, HUMBERTO; SOSA, EVA; MEDEROS BRU, MARIA V.; GUERRA ONES, VALIA",
  ],
  [
    "PLA, AMERICO. II. BUEN, NESTOR. III. D. GIGLIO, WAGNER.",
    "PLA, AMERICO; BUEN, NESTOR; D. GIGLIO, WAGNER",
  ],
  ["MOMMSEN, H. II.", "MOMMSEN, H."],
  [", ASESOR \\ , ASESOR", null],
  [
    "ARIAS AGUILAR, JOSE ANIBAL. ASESOR. II. HERNANDEZ PERALES, JORGE A., ASESOR.",
    "ARIAS AGUILAR, JOSE ANIBAL; HERNANDEZ PERALES, JORGE A.",
  ],
  [
    "ROSEN, KENNETH H. / FARBER, JAMES M.",
    "ROSEN, KENNETH H.; FARBER, JAMES M.",
  ],
  ["BRUNO, M. \\ TELLA, G. DI", "BRUNO, M.; TELLA, G. DI"],
  [
    "CHAVEZ, MA. FLOR, COAUT.  GARCIA C., MA. BEATRIZ, COAUT.",
    "CHAVEZ, MA. FLOR; GARCIA C., MA. BEATRIZ",
  ],
  [
    "CALIX DE DIOS, HECTOR, RODRIGUEZ  CANTO, ADOLFO",
    "CALIX DE DIOS, HECTOR, RODRIGUEZ CANTO, ADOLFO",
  ],
  [".", null],
])("separarPersonas(%s)", (texto, esperado) => {
  expect(separarPersonas(texto)).toBe(esperado);
});

it("apartadosDe: los números que siguen en el estante, una vez cada uno", () => {
  const migradas = new Set([10, 20]);
  expect(
    apartadosDe(
      [
        ["ficha_excluida", "30", "", "", "C", "…"],
        ["ficha_duplicada", "31", "", "", "D", "…"],
        ["titulo_omitido", "32", "", "", "", "…"],
        ["isbn_invalido", "10", "", "123", "A", "…"],
        ["utm_repetido", "10", "7", "", "A", "…"],
        ["utm_repetido", "20", "7", "", "B", "…"],
        ["ejemplar_excluido", "30", "8", "", "", "…"],
        ["utm_repetido", "33", "9", "", "", "…"],
        // Folios mal capturados: apartarlos haría saltar la numeración.
        ["utm_repetido", "99289", "9", "", "", "…"],
        ["ejemplar_sin_ficha", "", "11", "", "", "…"],
        ["ejemplar_sin_ficha", "0", "12", "", "", "…"],
      ],
      migradas,
      50,
    ),
  ).toEqual([
    ["ficha", 30, "«C», excluida de la migración"],
    ["ficha", 31, "«D», duplicada"],
    ["ficha", 32, "no tenía título"],
    ["utm", 7, "«A» (ficha 10); «B» (ficha 20)"],
    // El CSV no repite el título en el ejemplar: sale de su ficha.
    ["utm", 8, "«C» (ficha 30)"],
    ["ficha", 33, "tenía ejemplares, pero no título"],
    ["utm", 9, "ficha 33; ficha 99289"],
    ["utm", 11, "sin ficha"],
    ["utm", 12, "ficha 0"],
  ]);
});
