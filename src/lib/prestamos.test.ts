import { describe, expect, it, vi } from "vitest";

vi.mock("@/db", () => ({ db: {}, schema: {} }));

const {
  apartadoParaOtra,
  bloqueoEjemplar,
  bloqueoModalidad,
  bloqueoSolicitud,
  comoEntro,
  emparejar,
  revisarEscaneo,
} = await import("./prestamos");
const { PARAMETROS } = await import("./parametros");

const libro = (cambios = {}) => ({
  numeroUtm: "8120",
  estado: "disponible" as const,
  categoria: "Consulta",
  permiteDomicilio: true,
  permiteFotocopia: true,
  ...cambios,
});

describe("qué ejemplar se puede prestar", () => {
  it.each([
    ["apartado", "El 8120 está apartado."],
    ["prestado", "El 8120 está en préstamo."],
    ["en_sala", "El 8120 se está usando en sala."],
    ["no_disponible", "El 8120 está en reparación o revisión."],
    ["baja", "El 8120 está dado de baja."],
  ] as const)("%s no", (estado, mensaje) => {
    expect(bloqueoEjemplar(libro({ estado }), "sala")).toBe(mensaje);
    // Al escanear antes de elegir la modalidad también se avisa.
    expect(bloqueoEjemplar(libro({ estado }))).toBe(mensaje);
  });

  it("la categoría decide si sale a domicilio y si se fotocopia; en sala, siempre", () => {
    const cerrado = libro({ permiteDomicilio: false, permiteFotocopia: false });
    expect(bloqueoEjemplar(cerrado, "domicilio")).toBe(
      "El 8120 es de Consulta: no sale a domicilio.",
    );
    expect(bloqueoEjemplar(cerrado, "fotocopia")).toBe(
      "El 8120 es de Consulta: no se puede fotocopiar.",
    );
    expect(bloqueoEjemplar(cerrado, "sala")).toBeUndefined();
    expect(bloqueoEjemplar(cerrado)).toBeUndefined();
    for (const m of ["domicilio", "sala", "fotocopia"] as const)
      expect(bloqueoEjemplar(libro(), m)).toBeUndefined();
  });
});

it("la modalidad depende del tipo de usuario", () => {
  const { defecto } = PARAMETROS["usuarios.modalidades_por_tipo"];
  const permitidas = defecto as Parameters<typeof bloqueoModalidad>[2];
  expect(bloqueoModalidad("publico", "domicilio", permitidas)).toBe(
    "Una cuenta de tipo Público no puede pedir a domicilio.",
  );
  expect(bloqueoModalidad("publico", "sala", permitidas)).toBeUndefined();
  expect(bloqueoModalidad("alumno", "domicilio", permitidas)).toBeUndefined();
});

describe("quién puede solicitar en línea", () => {
  type Caso = Parameters<typeof bloqueoSolicitud>[0];
  const bloqueo = (cambios: Partial<Caso> = {}, parametros = {}) =>
    bloqueoSolicitud(
      {
        tipoUsuario: "alumno",
        tipoSolicitado: "alumno",
        sinRecoger: 0,
        cuando: "mañana",
        ...cambios,
      },
      {
        "usuarios.solicitan_en_linea": ["alumno", "empleado", "profesor"],
        "prestamo.max_sin_recoger_dia": 3,
        ...parametros,
      },
    );

  it("un alumno sin nada pendiente, sí", () => {
    expect(bloqueo()).toBeUndefined();
    expect(bloqueo({ sinRecoger: 2 })).toBeUndefined();
  });

  it("los tipos que no están en el parámetro, no", () => {
    expect(bloqueo({ tipoUsuario: "publico", tipoSolicitado: "publico" })).toBe(
      "Una cuenta de tipo Público no puede solicitar en línea. Pide los libros en ventanilla.",
    );
    expect(bloqueo({}, { "usuarios.solicitan_en_linea": [] })).toBe(
      "Una cuenta de tipo Alumno no puede solicitar en línea. Pide los libros en ventanilla.",
    );
  });

  it("si solo falta validar su credencial, se lo dice", () => {
    expect(bloqueo({ tipoUsuario: "publico" })).toBe(
      "Para solicitar en línea falta validar tu credencial. Llévala a ventanilla.",
    );
  });

  it("con un préstamo vivo, no", () => {
    expect(bloqueo({ vivo: { folio: 1042, estado: "pre_prestamo" } })).toBe(
      "Ya tienes una solicitud por recoger: folio 1042.",
    );
    expect(bloqueo({ vivo: { folio: 1038, estado: "activo" } })).toBe(
      "Primero devuelve los libros del préstamo 1038.",
    );
  });

  it("al llegar al tope del día, no, y dice cuándo", () => {
    expect(bloqueo({ sinRecoger: 3 })).toBe(
      "Hoy cancelaste o no recogiste 3 solicitudes. Puedes pedir los libros en ventanilla o solicitar en línea mañana.",
    );
    expect(
      bloqueo(
        { sinRecoger: 1, cuando: "el lunes" },
        { "prestamo.max_sin_recoger_dia": 1 },
      ),
    ).toBe(
      "Hoy cancelaste o no recogiste 1 solicitud. Puedes pedir los libros en ventanilla o solicitar en línea el lunes.",
    );
    expect(bloqueo({ sinRecoger: 3, cuando: undefined })).toBe(
      "Hoy cancelaste o no recogiste 3 solicitudes. Puedes pedir los libros en ventanilla.",
    );
  });
});

describe("qué se entrega por cada libro apartado", () => {
  const copia = (
    id: string,
    tituloId = "t",
    volumen: string | null = null,
  ) => ({
    id,
    tituloId,
    volumen,
  });
  type Copia = ReturnType<typeof copia>;
  const parejas = (apartados: Copia[], entregados: Copia[]) =>
    emparejar(apartados, entregados).map((p) => [
      p.apartado.id,
      p.entregado?.id,
    ]);

  it("el mismo ejemplar, u otro del mismo título y tomo", () => {
    expect(parejas([copia("a")], [copia("a")])).toEqual([["a", "a"]]);
    expect(parejas([copia("a")], [copia("b")])).toEqual([["a", "b"]]);
  });

  it("otro título, otro tomo o uno sin número de tomo no son iguales", () => {
    const apartado = copia("a", "t", "1");
    for (const otro of [
      copia("b", "x", "1"),
      copia("b", "t", "2"),
      copia("b", "t"),
    ]) {
      expect(parejas([apartado], [otro])).toEqual([["a", undefined]]);
      expect(parejas([otro], [apartado])).toEqual([["b", undefined]]);
    }
  });

  it("el exacto gana aunque se escanee después, y cada uno sirve una vez", () => {
    const [a, b] = [copia("a"), copia("b")];
    expect(parejas([a, b], [b, a])).toEqual([
      ["a", "a"],
      ["b", "b"],
    ]);
    expect(parejas([a, b], [b])).toEqual([
      ["a", undefined],
      ["b", "b"],
    ]);
    expect(parejas([a, b], [copia("c")])).toEqual([
      ["a", "c"],
      ["b", undefined],
    ]);
  });
});

describe("cómo entró un libro a la entrega de una solicitud", () => {
  const copia = (numeroUtm: string, tituloId = "t", volumen?: string) => ({
    id: numeroUtm,
    numeroUtm,
    tituloId,
    volumen: volumen ?? null,
    titulo: "Cálculo",
  });
  type Copia = ReturnType<typeof copia>;
  const entro = (libro: Copia, ...apartados: Copia[]) =>
    comoEntro(libro, emparejar(apartados, [libro]));

  it("el apartado, u otro igual", () => {
    expect(entro(copia("1"), copia("1"))).toEqual({
      tono: "success",
      texto: "Cálculo",
      detalle: "Es el que se apartó.",
    });
    expect(entro(copia("2", "t", "3"), copia("1", "t", "3"))).toEqual({
      tono: "success",
      texto: "Cálculo, tomo 3",
      detalle: "Es igual al 1, que se apartó. Se lleva este.",
    });
  });

  it("otro tomo del mismo título se avisa", () => {
    expect(entro(copia("2", "t", "2"), copia("1", "t", "1"))).toEqual({
      tono: "warning",
      texto: "El 2 es el tomo 2, y el que apartó es el tomo 1",
      detalle: "Entró como otro libro.",
    });
    expect(entro(copia("2"), copia("1", "t", "1"))).toMatchObject({
      texto: "El 2 no tiene número de tomo, y el que apartó es el tomo 1",
    });
  });

  it("lo que no se pidió entra como agregado", () => {
    expect(entro(copia("2", "x"), copia("1"))).toEqual({
      tono: "success",
      texto: "Cálculo",
      detalle: "No estaba en la solicitud: entró como libro agregado.",
    });
    // Ya hay otro del mismo título en su lugar: no falta ningún tomo.
    const [a, b] = [copia("1"), copia("2")];
    expect(comoEntro(b, emparejar([a], [a, b]))).toMatchObject({
      detalle: "No estaba en la solicitud: entró como libro agregado.",
    });
  });
});

it("un ejemplar apartado para otra persona dice cuáles sí se entregan", () => {
  const con = (...iguales: string[]) => apartadoParaOtra("8120", iguales);
  const NO = "El 8120 está apartado para otra persona.";
  expect(con()).toBe(`${NO} No hay otro igual disponible.`);
  expect(con("8121")).toBe(
    `${NO} De este título y tomo puedes entregar el 8121.`,
  );
  expect(con("8121", "9124")).toBe(
    `${NO} De este título y tomo puedes entregar el 8121 o el 9124.`,
  );
  expect(con("1", "2", "3", "4", "5", "6", "7")).toBe(
    `${NO} De este título y tomo puedes entregar el 1, el 2, el 3, el 4, el 5 o 2 más.`,
  );
});

describe("lo escaneado para prestar", () => {
  const estante = ["1", "2", "3", "4"].map((numeroUtm) => ({
    ...libro({ numeroUtm }),
    id: `e${numeroUtm}`,
    titulo: `Libro ${numeroUtm}`,
  }));
  const revisar = (...utms: string[]) => {
    const { libros, avisos } = revisarEscaneo(utms, estante, 3);
    return [libros.map((l) => l.numeroUtm), avisos];
  };

  it("entran en el orden en que se escanearon", () => {
    expect(revisar("3", "1")).toEqual([["3", "1"], []]);
    expect(revisar()).toEqual([[], []]);
  });

  it("un número desconocido o repetido no entra, y se dice", () => {
    expect(revisar("1", "99", "1")).toEqual([
      ["1"],
      [
        {
          utm: "99",
          tono: "error",
          texto: "No hay ningún libro con el número 99",
          detalle: "Revisa la etiqueta o búscalo en Libros.",
          desconocido: true,
        },
        {
          utm: "1",
          tono: "warning",
          texto: "Ya está en la papeleta",
          detalle: "Libro 1",
        },
      ],
    ]);
  });

  it("uno que no está disponible no entra ni ocupa lugar", () => {
    const { libros, avisos } = revisarEscaneo(
      ["1", "2"],
      [{ ...estante[0], estado: "prestado" }, estante[1]],
      1,
    );
    expect(libros.map((l) => l.numeroUtm)).toEqual(["2"]);
    expect(avisos).toEqual([
      {
        utm: "1",
        tono: "error",
        texto: "Está en préstamo",
        detalle: "Libro 1, 1. No entró a la papeleta.",
      },
    ]);
  });

  it("uno apartado para otra persona dice cuáles sí", () => {
    const apartado = { ...estante[0], estado: "apartado" as const };
    const aviso = (iguales?: string[]) =>
      revisarEscaneo(["1"], [{ ...apartado, iguales }], 3).avisos[0];
    expect(aviso(["8", "9"])).toEqual({
      utm: "1",
      tono: "error",
      texto: "Está apartado para otra persona",
      detalle: "Libro 1, 1. De este título y tomo puedes entregar el 8 o el 9.",
    });
    expect(aviso([])).toMatchObject({
      detalle: "Libro 1, 1. No hay otro igual disponible.",
    });
  });

  it("uno de más no entra", () => {
    expect(revisar("1", "2", "3", "4")).toEqual([
      ["1", "2", "3"],
      [
        {
          utm: "4",
          tono: "error",
          texto: "Ya lleva 3 libros",
          detalle: "Libro 4 no entró. Quita uno si prefiere este.",
        },
      ],
    ]);
  });
});
