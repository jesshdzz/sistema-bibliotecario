import { describe, expect, it } from "vitest";
import {
  bloqueoEliminar,
  faltaConfirmar,
  validarEjemplares,
  validarFicha,
  validarNumeroFicha,
} from "./catalogo";

const CAT = "3f2b8c1e-5d4a-4b6e-9a7c-1d2e3f4a5b6c";
const base = { titulo: "  Cien años  ", categoriaId: CAT };
const ficha = (extra: Record<string, unknown> = {}, obl: string[] = []) =>
  validarFicha({ ...base, ...extra }, obl, new Date("2026-12-02"));

describe("validarFicha", () => {
  it("recorta, anula vacíos y no cambia mayúsculas", () => {
    const { datos, errores } = ficha({ editorial: "  ", edicion: " 2a ED. " });
    expect(errores).toEqual({});
    expect(datos.titulo).toBe("Cien años");
    expect(datos.editorial).toBeNull();
    expect(datos.edicion).toBe("2a ED.");
  });

  it("rechaza rellenos", () => {
    for (const v of ["0", ".", "ninguno", "Ninguno"])
      expect(ficha({ editorial: v }).errores.editorial).toBe(
        "Valor de relleno no válido.",
      );
  });

  it("exige título y categoría y los campos del parámetro", () => {
    const { errores } = validarFicha({}, ["editorial", "ejemplares"]);
    expect(Object.keys(errores).sort()).toEqual([
      "categoriaId",
      "editorial",
      "titulo",
    ]);
  });

  it("valida la fecha de publicación", () => {
    for (const ok of ["1991", "c1991", "s.f.", "2027"])
      expect(ficha({ fechaPublicacion: ok }).errores).toEqual({});
    for (const mal of ["2028", "91", "c19910", "S.F.", "mil"])
      expect(
        ficha({ fechaPublicacion: mal }).errores.fechaPublicacion,
      ).toBeTruthy();
  });

  it("normaliza y valida ISBN, y detecta repetidos", () => {
    const { datos, errores } = ficha({
      isbns: [
        { isbn: "0-306-40615-2", nota: " tomo 1 " },
        { isbn: "", nota: "" },
        { isbn: "9780306406157" },
        { isbn: "0306406152" },
        { isbn: "123" },
      ],
    });
    expect(datos.isbns[0]).toEqual({ isbn: "0306406152", nota: "tomo 1" });
    expect(errores["isbns.3.isbn"]).toBe("ISBN repetido.");
    expect(errores["isbns.4.isbn"]).toMatch(/no válido/);
    expect(errores["isbns.2.isbn"]).toBeUndefined();
  });

  it("un ISBN mal impreso no bloquea; uno que no tiene forma de ISBN, sí", () => {
    const errores = (isbn: string) => ficha({ isbns: [{ isbn }] }).errores;
    for (const isbn of ["968-16-0007-0", "978-607-7713-56-3"])
      expect(errores(isbn)).toEqual({});
    for (const isbn of ["968-16-638-0", "123-4-567-89012-8", "96816X0070"])
      expect(errores(isbn)).toEqual({
        "isbns.0.isbn": expect.stringMatching(/no válido/),
      });
  });

  it("pasa la X del ISBN-10 a mayúscula", () => {
    expect(
      ficha({ isbns: [{ isbn: "0-8044-2957-x" }] }).datos.isbns[0].isbn,
    ).toBe("080442957X");
  });

  it("junta las materias que solo cambian en mayúsculas y conserva la primera", () => {
    expect(
      ficha({ materias: ["Redes", "redes", "Óptica", "ÓPTICA", "Optica"] })
        .datos.materias,
    ).toEqual(["Redes", "Óptica", "Optica"]);
  });

  it("normaliza y deduplica materias", () => {
    expect(
      ficha({ materias: [" Física ", "", "Física", "Química"] }).datos.materias,
    ).toEqual(["Física", "Química"]);
  });

  it("valida los enums", () => {
    expect(ficha({ tipo: "libro", tipoAutor: "personal" }).errores).toEqual({});
    const { errores } = ficha({ tipo: "dvd", tipoAutor: "otro" });
    expect(errores.tipo).toBeTruthy();
    expect(errores.tipoAutor).toBeTruthy();
  });

  it("anula carrera y notas de tesis si no es tesis", () => {
    const e = { carrera: "ISC", notasTesis: "Tesis de licenciatura" };
    const no = ficha(e).datos;
    expect([no.carrera, no.notasTesis]).toEqual([null, null]);
    const si = ficha({ ...e, esTesis: true }).datos;
    expect([si.carrera, si.notasTesis]).toEqual([
      "ISC",
      "Tesis de licenciatura",
    ]);
  });

  it("calcula la clave de orden LCC", () => {
    expect(
      ficha({ clasificacionLcc: "PQ2226 .C65" }).datos.clasificacionLccOrden,
    ).toMatch(/^PQ /);
    expect(ficha().datos.clasificacionLccOrden).toBeNull();
  });

  it("valida los datos anexos como los demás textos", () => {
    const { datos, errores } = ficha({
      coautor: " Brown, Jerry ",
      editor: " ",
      asesor: "NINGUNO",
    });
    expect(datos.coautor).toBe("Brown, Jerry");
    expect(datos.editor).toBeNull();
    expect(errores.asesor).toBe("Valor de relleno no válido.");
    expect(ficha({}, ["traductor"]).errores.traductor).toBe(
      "Este campo es obligatorio.",
    );
  });

  it("rechaza categoría que no es uuid", () => {
    expect(ficha({ categoriaId: "x" }).errores.categoriaId).toBeTruthy();
  });
});

it("validarNumeroFicha: vacío es automática y solo acepta enteros positivos", () => {
  expect(validarNumeroFicha(" ")).toEqual({ numero: null });
  expect(validarNumeroFicha(" 14 ")).toEqual({ numero: 14 });
  for (const v of ["0", "-3", "1.5", "abc", "1234567890"])
    expect(validarNumeroFicha(v).error).toBe(
      "Escribe un número de ficha válido.",
    );
  // Al editar no hay forma de mandarla.
  expect(ficha({ numeroFicha: "9" }).datos).not.toHaveProperty("numeroFicha");
});

describe("validarEjemplares", () => {
  it("exige UTM y normaliza los demás campos", () => {
    const { datos, errores } = validarEjemplares([
      { numeroUtm: " 123 ", volumen: " ", copia: "2" },
      { numeroUtm: "" },
    ]);
    expect(datos[0]).toEqual({
      numeroUtm: "123",
      volumen: null,
      copia: "2",
      obtencion: null,
    });
    expect(errores["ejemplares.1.numeroUtm"]).toBeTruthy();
  });

  it("detecta UTM repetido y rellenos", () => {
    const { errores } = validarEjemplares([
      { numeroUtm: "5" },
      { numeroUtm: "5", volumen: "0" },
    ]);
    expect(errores["ejemplares.1.numeroUtm"]).toMatch(/repetido/);
    expect(errores["ejemplares.1.volumen"]).toBe("Valor de relleno no válido.");
  });

  it("UTM, tomo y copia solo llevan dígitos", () => {
    const de = (e: Record<string, unknown>) =>
      validarEjemplares([{ numeroUtm: "5", ...e }], () => "");
    // Un ISBN escaneado por error tiene 13.
    for (const numeroUtm of ["B-7", "12 3", "9786071234567", "00"])
      expect(de({ numeroUtm }).errores).toEqual({
        numeroUtm: "Escribe solo dígitos, 9 como máximo.",
      });
    for (const campo of ["volumen", "copia"])
      for (const v of ["II", "1a", "12345"])
        expect(de({ [campo]: v }).errores).toEqual({
          [campo]: "Escribe solo dígitos, 4 como máximo.",
        });
    // 0084 y 84 son el mismo número: no pueden ser dos ejemplares.
    expect(de({ numeroUtm: "0084" }).datos[0].numeroUtm).toBe("84");
  });

  it("usa rutas sin prefijo para un solo ejemplar", () => {
    expect(validarEjemplares([{}], () => "").errores).toHaveProperty(
      "numeroUtm",
    );
  });
});

it("bloqueoEliminar: sin el historial heredado no se sabe si un migrado tuvo préstamos", () => {
  const motivo = (migrado: boolean, conHistorial: boolean, cargado: boolean) =>
    bloqueoEliminar({ migrado, conHistorial }, cargado);
  const SIN_CARGAR = expect.stringContaining("hasta migrar su historial");
  const CON_HISTORIAL = expect.stringContaining("da de baja sus ejemplares");
  expect(motivo(true, false, false)).toEqual(SIN_CARGAR);
  expect(motivo(true, true, false)).toEqual(SIN_CARGAR);
  expect(motivo(true, true, true)).toEqual(CON_HISTORIAL);
  expect(motivo(true, false, true)).toBeUndefined();
  expect(motivo(false, true, false)).toEqual(CON_HISTORIAL);
  expect(motivo(false, false, false)).toBeUndefined();
});

it("faltaConfirmar: basta un aviso que no se haya mostrado", () => {
  const isbn = { texto: "El ISBN ya existe." };
  const ajeno = { texto: "Alguien guardó cambios.", clave: "version-2" };
  expect(faltaConfirmar([], [])).toBe(false);
  expect(faltaConfirmar([isbn], [])).toBe(true);
  expect(faltaConfirmar([isbn], [isbn.texto])).toBe(false);
  expect(faltaConfirmar([isbn, ajeno], [isbn.texto])).toBe(true);
  // Mismo texto, pero de un cambio posterior al que se aceptó.
  expect(faltaConfirmar([ajeno], [ajeno.texto, "version-1"])).toBe(true);
  expect(faltaConfirmar([isbn, ajeno], ["version-2", isbn.texto])).toBe(false);
});
