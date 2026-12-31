import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { db, schema } from "@/db";
import type { Modalidad } from "@/lib/biblioteca";
import { buscarTitulos } from "@/lib/busqueda";
import {
  actualizarEjemplar,
  darDeBajaEjemplar,
  obtenerTitulo,
} from "@/lib/catalogo";
import { estadisticasPrestamos, leerFiltrosPrestamos } from "@/lib/circulacion";
import {
  agregarNoHabiles,
  editarNoHabiles,
  guardarParametros,
} from "@/lib/configuracion";
import { estadisticasAcervo, leerFiltros } from "@/lib/estadisticas";
import {
  cancelar,
  cerrarVencidas,
  contarPorEstado,
  devolver,
  ejemplaresPorRevisar,
  entregar,
  librosPedidos,
  librosPorUtm,
  listarPrestamos,
  numerosIguales,
  solicitar,
  solicitudDe,
} from "@/lib/prestamos";
import { situacion } from "@/lib/solicitudes";
import { sugerirLibros, sugerirPersonas } from "@/lib/sugerencias";
import { buscarUsuarios, type TipoUsuario } from "@/lib/usuarios";
import { aLaVez, enEspera } from "./ayudas";

const { bitacora, categoria, ejemplar, prestamo, prestamoItem, titulo, user } =
  schema;

const mx = (t: string) => new Date(`${t}:00-06:00`);
/** Martes 15 de diciembre de 2026, a las 10:00: lo que se solicita vence a las 10:30. */
const MARTES = mx("2026-12-15T10:00");
const LIMITE = mx("2026-12-15T10:30");
const YA_VENCIDA = mx("2026-12-15T10:31");
const alReloj = (cuando: Date) =>
  vi.useFakeTimers({ toFake: ["Date"], now: cuando });

let n = 0;
let personal: string;

beforeEach(async () => {
  await db.execute(
    sql`truncate prestamo_item, prestamo, ejemplar, titulo, parametro, dia_no_habil, bitacora, "user" restart identity cascade`,
  );
  personal = await persona("empleado");
  alReloj(MARTES);
});
afterEach(() => {
  vi.useRealTimers();
});
afterAll(() => db.$client.end());

// ---------- Ayudas ----------

async function persona(tipoUsuario: TipoUsuario = "alumno") {
  const id = `u${++n}`;
  await db.insert(user).values({
    id,
    name: id,
    email: `${id}@example.com`,
    tipoUsuario,
    tipoSolicitado: tipoUsuario,
    ...(tipoUsuario === "alumno" && { carrera: "ICO", semestre: 7 }),
  });
  return id;
}

/** Un título con un ejemplar por cada tomo que se indique. */
async function libro(
  tomos: (string | null)[] = [null],
  { nombre = "Prueba", grupo = "Libros y revistas" } = {},
) {
  const [cat] = await db
    .select({ id: categoria.id })
    .from(categoria)
    .where(eq(categoria.nombre, grupo));
  const [t] = await db
    .insert(titulo)
    .values({ titulo: nombre, categoriaId: cat.id })
    .returning();
  const copias: { id: string; utm: string }[] = [];
  for (const volumen of tomos) {
    const [e] = await db
      .insert(ejemplar)
      .values({ tituloId: t.id, numeroUtm: String(++n), volumen })
      .returning();
    copias.push({ id: e.id, utm: e.numeroUtm });
  }
  return { id: t.id, copias };
}

type Solicitud = Parameters<typeof solicitar>[0];
const pedir = async (cambios: Partial<Solicitud> = {}) =>
  solicitar({
    personaId: cambios.personaId ?? (await persona()),
    modalidad: "domicilio",
    libros: cambios.libros ?? [{ tituloId: (await libro()).id, volumen: null }],
    ...cambios,
  });

/** Una solicitud que debe aceptarse, con lo que apartó. */
async function apartar(cambios: Partial<Solicitud> = {}) {
  const r = await pedir(cambios);
  if ("errores" in r) throw new Error(JSON.stringify(r.errores));
  return ver(r.folio);
}

async function ver(folio: number) {
  const [p] = await db.select().from(prestamo).where(eq(prestamo.folio, folio));
  const items = await db
    .select({
      ejemplarId: prestamoItem.ejemplarId,
      vivo: prestamoItem.vivo,
      devueltoEn: prestamoItem.devueltoEn,
      estado: ejemplar.estado,
    })
    .from(prestamoItem)
    .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
    .where(eq(prestamoItem.prestamoId, p.id))
    .orderBy(sql`${ejemplar.numeroUtm}::int`);
  return { ...p, items, ejemplares: items.map((i) => i.ejemplarId) };
}
type Vista = Awaited<ReturnType<typeof ver>>;

const recoger = (
  p: Vista,
  {
    ejemplares = p.ejemplares,
    modalidad = p.modalidad,
    noLleva = [],
    noEncontrados = [],
  }: {
    ejemplares?: string[];
    modalidad?: Modalidad;
    noLleva?: string[];
    noEncontrados?: string[];
  } = {},
) =>
  entregar({
    personaId: p.usuarioId,
    modalidad,
    ejemplares,
    credencialRetenida: false,
    usuarioId: personal,
    apartado: { prestamoId: p.id, noLleva, noEncontrados },
  });

const directo = (personaId: string, ejemplares: string[]) =>
  entregar({
    personaId,
    modalidad: "domicilio",
    ejemplares,
    credencialRetenida: false,
    usuarioId: personal,
  });

const estados = async (...ids: string[]) => {
  const filas = await db
    .select({ id: ejemplar.id, estado: ejemplar.estado })
    .from(ejemplar)
    .where(inArray(ejemplar.id, ids));
  return ids.map((id) => filas.find((f) => f.id === id)?.estado);
};

const anotado = (id: string) =>
  db
    .select({
      accion: bitacora.accion,
      usuarioId: bitacora.usuarioId,
      antes: bitacora.antes,
      despues: bitacora.despues,
    })
    .from(bitacora)
    .where(and(eq(bitacora.entidad, "prestamo"), eq(bitacora.entidadId, id)))
    .orderBy(asc(bitacora.creadoEn));

const configurar = (cambios: Parameters<typeof guardarParametros>[0]) =>
  guardarParametros(cambios, personal);
const noHabil = (del: string, al = "") =>
  agregarNoHabiles({
    entrada: { del, al, tipo: "suspension", motivo: "Paro" },
    usuarioId: personal,
  });
const error = (form: string) => ({ errores: { form } });

// ---------- Solicitar ----------

describe("solicitar", () => {
  it("aparta un ejemplar de cada libro hasta la hora límite", async () => {
    const personaId = await persona();
    const [a, b] = [await libro(), await libro(["1", "2"])];
    const r = await solicitar({
      personaId,
      modalidad: "sala",
      libros: [
        { tituloId: a.id, volumen: null },
        { tituloId: b.id, volumen: "2" },
      ],
    });
    expect(r).toEqual({ folio: 1, limiteRecogida: LIMITE });
    const p = await ver(1);
    expect(p).toMatchObject({
      usuarioId: personaId,
      modalidad: "sala",
      estado: "pre_prestamo",
      creadoEn: MARTES,
      limiteRecogida: LIMITE,
      activadoEn: null,
      venceEn: null,
      cerradoEn: null,
      motivoCancelacion: null,
    });
    expect(p.items).toEqual(
      [a.copias[0], b.copias[1]].map((c) => ({
        ejemplarId: c.id,
        vivo: true,
        devueltoEn: null,
        estado: "apartado",
      })),
    );
    expect(await estados(b.copias[0].id)).toEqual(["disponible"]);
    expect(await anotado(p.id)).toEqual([
      {
        accion: "solicitar",
        usuarioId: personaId,
        antes: null,
        despues: expect.objectContaining({
          folio: 1,
          ejemplares: expect.arrayContaining(p.ejemplares),
        }),
      },
    ]);
  });

  it("el mismo título y tomo repetido cuenta una vez", async () => {
    const { id } = await libro([null, null]);
    const uno = { tituloId: id, volumen: null };
    expect((await apartar({ libros: [uno, { ...uno }] })).items).toHaveLength(
      1,
    );
  });

  describe("rechaza sin guardar nada", () => {
    async function rechazo(cambios: Partial<Solicitud>, mensaje: string) {
      const antes = await db.$count(prestamo);
      const anotadas = await db.$count(bitacora);
      expect(await pedir(cambios)).toEqual(error(mensaje));
      expect(await db.$count(prestamo)).toBe(antes);
      expect(await db.$count(bitacora)).toBe(anotadas);
    }

    it("una cuenta que no existe", () =>
      rechazo({ personaId: "nadie" }, "La cuenta no existe."));

    it("un tipo de usuario que no solicita en línea, hasta que se permita", async () => {
      const personaId = await persona("publico");
      await rechazo(
        { personaId, modalidad: "sala" },
        "Una cuenta de tipo Público no puede solicitar en línea. Pide los libros en ventanilla.",
      );
      await configurar({ "usuarios.solicitan_en_linea": () => ["publico"] });
      expect(await pedir({ personaId, modalidad: "sala" })).toHaveProperty(
        "folio",
      );
      await rechazo(
        {},
        "Una cuenta de tipo Alumno no puede solicitar en línea. Pide los libros en ventanilla.",
      );
    });

    it("a quien ya tiene una solicitud o un préstamo", async () => {
      const p = await apartar();
      await rechazo(
        { personaId: p.usuarioId },
        "Ya tienes una solicitud por recoger: folio 1.",
      );
      await recoger(p);
      await rechazo(
        { personaId: p.usuarioId },
        "Primero devuelve los libros del préstamo 1.",
      );
    });

    it("una modalidad que su tipo no permite", async () => {
      await configurar({
        "usuarios.modalidades_por_tipo": (actual) => ({
          ...actual,
          alumno: ["sala"],
        }),
      });
      await rechazo(
        {},
        "Una cuenta de tipo Alumno no puede pedir a domicilio.",
      );
    });

    it("ningún libro, o más del máximo", async () => {
      await rechazo({ libros: [] }, "Agrega al menos un libro.");
      const { id } = await libro(["1", "2", "3", "4"]);
      await rechazo(
        {
          libros: ["1", "2", "3", "4"].map((volumen) => ({
            tituloId: id,
            volumen,
          })),
        },
        "Puedes llevar 3 libros como máximo.",
      );
    });

    it("un libro de Consulta a domicilio, y lo nombra sin su UTM", async () => {
      const { id } = await libro([null], {
        nombre: "Diccionario de química",
        grupo: "Consulta",
      });
      const libros = [{ tituloId: id, volumen: null }];
      await rechazo(
        { libros },
        "«Diccionario de química» es de Consulta: no sale a domicilio.",
      );
      expect(await pedir({ libros, modalidad: "fotocopia" })).toHaveProperty(
        "folio",
      );
    });

    it("un tomo sin ejemplares disponibles, y deja libre lo demás", async () => {
      const [a, b] = [
        await libro(),
        await libro(["1", null], { nombre: "Cálculo" }),
      ];
      await rechazo(
        {
          libros: [
            { tituloId: a.id, volumen: null },
            { tituloId: b.id, volumen: "2" },
          ],
        },
        "Ya no hay ejemplares disponibles de «Cálculo», tomo 2. Quítalo o elige otro.",
      );
      expect(await estados(a.copias[0].id)).toEqual(["disponible"]);
      // Sin número de tomo es otro libro: no se cambia por el tomo 1.
      await apartar({ libros: [{ tituloId: b.id, volumen: null }] });
      await rechazo(
        { libros: [{ tituloId: b.id, volumen: null }] },
        "Ya no hay ejemplares disponibles de «Cálculo». Quítalo o elige otro.",
      );
    });

    it("un título que ya no existe", () =>
      rechazo(
        { libros: [{ tituloId: randomUUID(), volumen: null }] },
        "Uno de los libros ya no está en el catálogo. Quítalo de tu solicitud.",
      ));

    it("cuando ya no da tiempo de recogerla, y dice cuándo se puede", async () => {
      const POR_CERRAR =
        "La biblioteca cierra a las 20:00 y ya no da tiempo de recoger.";
      alReloj(mx("2026-12-15T19:30"));
      await rechazo({}, `${POR_CERRAR} Podrás solicitar mañana a las 07:00.`);
      alReloj(mx("2026-12-15T06:00"));
      await rechazo(
        {},
        "La biblioteca está cerrada. Podrás solicitar hoy a las 07:00.",
      );
      alReloj(mx("2026-12-18T19:45"));
      await rechazo({}, `${POR_CERRAR} Podrás solicitar el lunes a las 07:00.`);
    });
  });

  it("repetir la misma devuelve la que ya tiene; con otros libros o de otra forma, se rechaza", async () => {
    const personaId = await persona();
    const { id } = await libro(["1", "1", "2"]);
    const uno = { tituloId: id, volumen: "1" };
    const otro = { tituloId: id, volumen: "2" };
    const pedirla = (libros: object[], modalidad: Modalidad = "sala") =>
      pedir({ personaId, modalidad, libros: libros as (typeof uno)[] });
    const [a, b] = await aLaVez(
      sql`select 1 from "user" where id = ${personaId} for update`,
      () => pedirla([uno, otro]),
      () => pedirla([otro, uno]),
    );
    expect(a).toMatchObject({ folio: 1 });
    expect(b).toEqual(a);
    expect(await db.$count(prestamo)).toBe(1);
    expect((await ver(1)).items).toHaveLength(2);

    const ya = error("Ya tienes una solicitud por recoger: folio 1.");
    expect(await pedirla([uno])).toEqual(ya);
    expect(await pedirla([uno, otro], "domicilio")).toEqual(ya);
  });

  it("si otra operación tiene tomado un ejemplar, aparta el otro igual sin esperar", async () => {
    const { id, copias } = await libro([null, null]);
    const [tomado, libre] = copias.map((c) => c.id).sort();
    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select 1 from ejemplar where id = ${tomado} for no key update`,
      );
      const p = await apartar({ libros: [{ tituloId: id, volumen: null }] });
      expect(p.ejemplares).toEqual([libre]);
    });
  });

  describe("a la vez", () => {
    const CONFIGURACION = sql`select pg_advisory_xact_lock(hashtext('configuracion'))`;
    const exito = (r: object) => "folio" in r;

    it("la última copia es para una sola persona", async () => {
      const [ana, luis] = [await persona(), await persona()];
      const { id } = await libro([null], { nombre: "Cálculo" });
      const libros = [{ tituloId: id, volumen: null }];
      const r = await aLaVez(
        CONFIGURACION,
        () => pedir({ personaId: ana, libros }),
        () => pedir({ personaId: luis, libros }),
      );
      expect(r.filter(exito)).toHaveLength(1);
      expect(r).toContainEqual(
        error(
          "Ya no hay ejemplares disponibles de «Cálculo». Quítalo o elige otro.",
        ),
      );
    });

    it("con dos copias, cada quien recibe una", async () => {
      const [ana, luis] = [await persona(), await persona()];
      const { id } = await libro([null, null]);
      const libros = [{ tituloId: id, volumen: null }];
      const r = await aLaVez(
        CONFIGURACION,
        () => pedir({ personaId: ana, libros }),
        () => pedir({ personaId: luis, libros }),
      );
      expect(r.filter(exito)).toHaveLength(2);
    });

    it("dos solicitudes de la misma persona, o una contra una entrega: queda una", async () => {
      const personaId = await persona();
      const cuenta = sql`select 1 from "user" where id = ${personaId} for update`;
      const [a, b] = [await libro(), await libro()];
      const con = (tituloId: string) =>
        pedir({ personaId, libros: [{ tituloId, volumen: null }] });
      const dos = await aLaVez(
        cuenta,
        () => con(a.id),
        () => con(b.id),
      );
      expect(dos.filter(exito)).toHaveLength(1);

      const [p] = await db.select().from(prestamo);
      await cancelar({ prestamoId: p.id, usuarioId: personaId, propia: true });
      const contra = await aLaVez(
        cuenta,
        () => con(a.id),
        () => directo(personaId, [b.copias[0].id]),
      );
      expect(contra.filter(exito)).toHaveLength(1);
    });

    it("contra un día no hábil: hoy no queda ninguna por recoger", async () => {
      const personaId = await persona();
      const libros = [{ tituloId: (await libro()).id, volumen: null }];
      await aLaVez(
        CONFIGURACION,
        () => pedir({ personaId, libros }),
        () => noHabil("2026-12-15"),
      );
      expect(
        await db.$count(prestamo, eq(prestamo.estado, "pre_prestamo")),
      ).toBe(0);
    });
  });
});

describe("lo que se sabe antes de elegir libros", () => {
  const de = (id: string, tipo: TipoUsuario = "alumno") =>
    situacion({ id, tipoUsuario: tipo, tipoSolicitado: tipo });
  // Las lecturas comparan con el reloj de la base, que no se simula.
  async function venceEl(limiteRecogida: Date, cambios?: Partial<Solicitud>) {
    const p = await apartar(cambios);
    await db
      .update(prestamo)
      .set({ limiteRecogida })
      .where(eq(prestamo.id, p.id));
    return p;
  }

  it("a quien puede, nada se lo impide", async () => {
    expect(await de(await persona())).toMatchObject({
      bloqueo: undefined,
      fuera: undefined,
      sinRecoger: 0,
      vivo: undefined,
      cuando: "mañana",
    });
  });

  it("su préstamo, su tipo de usuario, el tope y la hora", async () => {
    const p = await venceEl(mx("2100-01-01T10:00"));
    expect(await de(p.usuarioId)).toMatchObject({
      vivo: { folio: 1, estado: "pre_prestamo" },
      bloqueo: "Ya tienes una solicitud por recoger: folio 1.",
    });
    await configurar({ "prestamo.max_sin_recoger_dia": () => 1 });
    // Vencida y sin que nada la haya cerrado: ya cuenta, igual que al solicitar.
    const vencida = await venceEl(mx("2020-01-01T10:00"));
    expect(await de(vencida.usuarioId)).toMatchObject({
      vivo: undefined,
      sinRecoger: 1,
      bloqueo:
        "Hoy cancelaste o no recogiste 1 solicitud. Puedes pedir los libros en ventanilla o solicitar en línea mañana.",
    });
    expect((await de(await persona(), "publico")).bloqueo).toMatch(
      /^Una cuenta de tipo Público no puede solicitar en línea/,
    );
    alReloj(mx("2026-12-15T21:00"));
    expect(await de(await persona())).toMatchObject({
      bloqueo: undefined,
      fuera: {
        texto:
          "La biblioteca está cerrada. Podrás solicitar mañana a las 07:00.",
      },
    });
  });

  it("un tipo sin modalidades no puede pedir nada", async () => {
    await configurar({
      "usuarios.modalidades_por_tipo": (actual) => ({ ...actual, alumno: [] }),
    });
    expect((await de(await persona())).bloqueo).toBe(
      "Una cuenta de tipo Alumno no puede pedir libros. Pregunta en ventanilla.",
    );
  });

  it("los libros de su lista: en su orden, si queda alguno y sin los que ya no existen", async () => {
    const { id } = await libro(["1", "1", "2"], { nombre: "Cálculo" });
    const [uno, dos] = ["1", "2"].map((volumen) => ({ tituloId: id, volumen }));
    await venceEl(mx("2100-01-01T10:00"), { libros: [uno, dos] });
    expect(
      await librosPedidos([
        dos,
        uno,
        { tituloId: id, volumen: "9" },
        { tituloId: randomUUID(), volumen: null },
      ]),
    ).toMatchObject([
      { ...dos, titulo: "Cálculo", disponible: false },
      { ...uno, titulo: "Cálculo", disponible: true },
    ]);
    expect(await librosPedidos([])).toEqual([]);
  });

  it("en las listas de préstamos, un libro se nombra con su tomo", async () => {
    const { id } = await libro(["2"], { nombre: "Cálculo" });
    const p = await apartar({ libros: [{ tituloId: id, volumen: "2" }] });
    const { filas } = await listarPrestamos({ folio: p.folio });
    expect(filas[0].titulos[0].titulo).toBe("Cálculo, tomo 2");
  });
});

describe("tope diario de solicitudes sin recoger", () => {
  const TOPE =
    "Hoy cancelaste o no recogiste 3 solicitudes. Puedes pedir los libros en ventanilla o solicitar en línea mañana.";
  const a = (hora: string) => alReloj(mx(`2026-12-15T${hora}`));

  async function cancelada(personaId: string) {
    const p = await apartar({ personaId });
    await cancelar({ prestamoId: p.id, usuarioId: personaId, propia: true });
  }

  it("cuentan las que canceló y las que no recogió; en ventanilla sí se le presta", async () => {
    const personaId = await persona();
    await cancelada(personaId);
    await cancelada(personaId);
    await apartar({ personaId });
    a("11:00");
    expect(await pedir({ personaId })).toEqual(error(TOPE));
    // Las de otra persona no cuentan.
    expect(await pedir()).toHaveProperty("folio");
    const { copias } = await libro();
    expect(await directo(personaId, [copias[0].id])).toHaveProperty("folio");
  });

  it("al día siguiente vuelve a empezar, a la medianoche de México", async () => {
    const personaId = await persona();
    const HORARIO = [
      {
        dias: [1, 2, 3, 4, 5],
        desde: "00:00",
        fin: "23:59",
        modalidades: ["domicilio", "sala", "fotocopia"],
      },
    ];
    await configurar({ "biblioteca.horario": () => HORARIO });
    // En UTC ya es miércoles.
    a("20:00");
    for (let i = 0; i < 3; i++) await cancelada(personaId);
    a("23:00");
    expect(await pedir({ personaId })).toEqual(error(TOPE));
    alReloj(mx("2026-12-16T00:01"));
    expect(await pedir({ personaId })).toHaveProperty("folio");
  });

  it("no cuentan las suspendidas, las que la biblioteca no entregó ni las que sí recogió", async () => {
    const personaId = await persona();
    await configurar({ "prestamo.max_sin_recoger_dia": () => 1 });
    const falta = await apartar({ personaId });
    await cancelar({
      prestamoId: falta.id,
      usuarioId: personal,
      noEncontrados: falta.ejemplares,
    });
    const recogida = await apartar({ personaId });
    await recoger(recogida);
    const [item] = await db
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .where(eq(prestamoItem.prestamoId, recogida.id));
    await devolver({
      prestamoId: recogida.id,
      items: [{ id: item.id, condicion: "bueno" }],
      credencialEntregada: false,
      usuarioId: personal,
    });
    const suspendida = await apartar({ personaId });
    await db
      .update(prestamo)
      .set({ limiteRecogida: mx("2026-12-15T21:00") })
      .where(eq(prestamo.id, suspendida.id));
    await configurar({ "biblioteca.horario": (actual) => actual });
    expect(await ver(suspendida.folio)).toMatchObject({
      motivoCancelacion: "suspension",
    });
    expect(await pedir({ personaId })).toHaveProperty("folio");
  });
});

// ---------- Cancelar ----------

describe("cancelar", () => {
  it("libera los libros y guarda que fue la persona", async () => {
    const { id } = await libro(["1", "2"]);
    const p = await apartar({
      libros: ["1", "2"].map((volumen) => ({ tituloId: id, volumen })),
    });
    const cancelarla = () =>
      cancelar({ prestamoId: p.id, usuarioId: p.usuarioId, propia: true });
    expect(await cancelarla()).toEqual({ folio: 1 });
    const despues = await ver(1);
    expect(despues).toMatchObject({
      estado: "cancelado",
      motivoCancelacion: "persona",
      cerradoEn: MARTES,
    });
    expect(despues.items).toEqual(
      p.ejemplares.map((ejemplarId) => ({
        ejemplarId,
        vivo: false,
        devueltoEn: null,
        estado: "disponible",
      })),
    );
    expect((await anotado(p.id)).at(-1)).toEqual({
      accion: "cancelar",
      usuarioId: p.usuarioId,
      antes: expect.objectContaining({ estado: "pre_prestamo" }),
      despues: expect.objectContaining({ motivoCancelacion: "persona" }),
    });
    expect(await cancelarla()).toEqual(
      error("La solicitud 1 ya no está por recoger."),
    );
  });

  it("una persona no cancela la de otra; ventanilla sí", async () => {
    const p = await apartar();
    const otra = await persona();
    expect(
      await cancelar({ prestamoId: p.id, usuarioId: otra, propia: true }),
    ).toEqual(error("La solicitud no existe."));
    expect(await ver(1)).toMatchObject({ estado: "pre_prestamo" });
    await cancelar({ prestamoId: p.id, usuarioId: personal });
    expect(await ver(1)).toMatchObject({ motivoCancelacion: "persona" });
  });

  it("si ya venció, queda como no recogida y se dice", async () => {
    const p = await apartar();
    alReloj(YA_VENCIDA);
    expect(
      await cancelar({
        prestamoId: p.id,
        usuarioId: p.usuarioId,
        propia: true,
      }),
    ).toEqual(error("La solicitud 1 ya había vencido a las 10:30 a.m."));
    expect(await ver(1)).toMatchObject({ motivoCancelacion: "no_recogida" });
  });

  it("si un libro no se encontró, la culpa no es de la persona", async () => {
    const [a, b] = [await libro(), await libro()];
    const p = await apartar({
      libros: [a, b].map((l) => ({ tituloId: l.id, volumen: null })),
    });
    const [perdido, otro] = [a.copias[0].id, b.copias[0].id];
    expect(
      await cancelar({
        prestamoId: p.id,
        usuarioId: personal,
        noEncontrados: [randomUUID()],
      }),
    ).toEqual(error("Uno de los libros no es de esta solicitud."));
    await cancelar({
      prestamoId: p.id,
      usuarioId: personal,
      noEncontrados: [perdido],
    });
    expect(await ver(1)).toMatchObject({ motivoCancelacion: "no_entregada" });
    expect(await estados(perdido, otro)).toEqual([
      "no_disponible",
      "disponible",
    ]);
  });

  it("contra una entrega a la vez: gana una y la otra lo dice", async () => {
    const p = await apartar();
    const [cancelada, entregada] = await aLaVez(
      sql`select 1 from prestamo where id = ${p.id} for update`,
      () =>
        cancelar({ prestamoId: p.id, usuarioId: p.usuarioId, propia: true }),
      () => recoger(p),
    );
    const { estado } = await ver(1);
    if ("folio" in cancelada) {
      expect(estado).toBe("cancelado");
      expect(entregada).toEqual(
        error("La solicitud 1 ya no está por recoger."),
      );
    } else {
      expect(estado).toBe("activo");
      expect(cancelada).toEqual(
        error("La solicitud 1 ya no está por recoger."),
      );
      expect(entregada).toHaveProperty("folio");
    }
  });
});

// ---------- Vencidas ----------

describe("una solicitud vencida, sin que nada la haya cerrado", () => {
  it("en el minuto exacto todavía se entrega; después, no", async () => {
    const [p, q] = [await apartar(), await apartar()];
    alReloj(LIMITE);
    expect(await recoger(p)).toHaveProperty("folio", 1);
    alReloj(YA_VENCIDA);
    expect(await recoger(q)).toEqual(
      error(
        "La solicitud 2 venció a las 10:30 a.m. Puedes entregar los mismos libros como préstamo directo.",
      ),
    );
    expect(await ver(2)).toMatchObject({
      estado: "cancelado",
      motivoCancelacion: "no_recogida",
      cerradoEn: LIMITE,
    });
    expect(await directo(q.usuarioId, q.ejemplares)).toHaveProperty("folio", 3);
  });

  it("si vence mientras la entrega espera un candado, tampoco se entrega", async () => {
    const p = await apartar();
    alReloj(mx("2026-12-15T10:29"));
    const [enCurso] = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select 1 from ejemplar where id = ${p.ejemplares[0]} for update`,
      );
      const entrega = recoger(p);
      await enEspera(1);
      alReloj(YA_VENCIDA);
      return [entrega];
    });
    expect(await enCurso).toEqual(
      error(
        "La solicitud 1 venció a las 10:30 a.m. Puedes entregar los mismos libros como préstamo directo.",
      ),
    );
  });

  it("quien da ese folio el mismo día sabe que ya no está por recoger", async () => {
    vi.useRealTimers();
    const usuarioId = await persona();
    const { copias } = await libro();
    const guardar = (limiteRecogida: Date) =>
      db.transaction(async (tx) => {
        const [p] = await tx
          .insert(prestamo)
          .values({
            usuarioId,
            modalidad: "sala",
            limiteRecogida,
            estado: "cancelado",
            motivoCancelacion: "no_recogida",
            cerradoEn: limiteRecogida,
          })
          .returning();
        await tx.insert(prestamoItem).values({
          prestamoId: p.id,
          ejemplarId: copias[0].id,
          vivo: false,
        });
        return String(p.folio);
      });
    expect(await sugerirPersonas(await guardar(new Date()))).toMatchObject({
      solicitudes: [],
      cancelada: true,
    });
    expect(
      await sugerirPersonas(await guardar(mx("2020-01-01T10:00"))),
    ).toMatchObject({ solicitudes: [], cancelada: false });
  });

  it("no detiene a la persona ni a quien quiera sus libros", async () => {
    const [a, b] = [await libro(), await libro()];
    const con = (l: typeof a) => [{ tituloId: l.id, volumen: null }];
    const p = await apartar({ libros: con(a) });
    await apartar({ libros: con(b) });
    alReloj(YA_VENCIDA);
    expect(await pedir({ libros: con(a) })).toHaveProperty("folio");
    expect(await pedir({ personaId: p.usuarioId })).toHaveProperty("folio");
    expect(await directo(await persona(), [b.copias[0].id])).toHaveProperty(
      "folio",
    );
  });

  it("no impide editar el ejemplar ni darlo de baja", async () => {
    const [p, q] = [await apartar(), await apartar()];
    const [uno] = p.ejemplares;
    const editar = () =>
      actualizarEjemplar({
        id: uno,
        ejemplar: { numeroUtm: "9001" },
        estado: "no_disponible",
        confirmar: ["utm-salto:9001"],
        usuarioId: personal,
      });
    const bajar = () =>
      darDeBajaEjemplar({
        id: q.ejemplares[0],
        motivo: "Perdido",
        usuarioId: personal,
      });
    expect(await editar()).toHaveProperty("errores.estado");
    expect(await bajar()).toHaveProperty("errores.form");
    alReloj(YA_VENCIDA);
    expect(await editar()).toEqual({ id: uno });
    expect(await bajar()).toEqual({ id: q.ejemplares[0] });
  });

  it("se cierran con la hora en que vencieron, una sola vez y sin autor", async () => {
    const p = await apartar();
    alReloj(mx("2026-12-15T10:20"));
    await apartar();
    alReloj(YA_VENCIDA);
    await Promise.all([cerrarVencidas(), cerrarVencidas()]);
    await cerrarVencidas();
    expect(await ver(1)).toMatchObject({
      estado: "cancelado",
      motivoCancelacion: "no_recogida",
      cerradoEn: LIMITE,
    });
    expect(await ver(2)).toMatchObject({ estado: "pre_prestamo" });
    const [, ...cierres] = await anotado(p.id);
    expect(cierres).toEqual([
      expect.objectContaining({ accion: "cancelar", usuarioId: null }),
    ]);
  });
});

// La base usa su propio reloj, no el de la prueba.
const PASADO = mx("2020-01-01T10:00");
const FUTURO = mx("2100-01-01T10:00");

describe("lo que se lee de una solicitud vencida", () => {
  async function guardada(limiteRecogida: Date, otras: null[] = []) {
    const l = await libro([null, ...otras], { nombre: "Termodinámica" });
    const usuarioId = await persona();
    await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(prestamo)
        .values({ usuarioId, modalidad: "sala", limiteRecogida })
        .returning();
      await tx
        .insert(prestamoItem)
        .values({ prestamoId: p.id, ejemplarId: l.copias[0].id });
      await tx
        .update(ejemplar)
        .set({ estado: "apartado" })
        .where(eq(ejemplar.id, l.copias[0].id));
    });
    return { usuarioId, titulo: l.id, ...l.copias[0] };
  }

  it("el préstamo está cancelado, con su motivo; el vigente, por recoger", async () => {
    const vencida = await guardada(PASADO);
    const vigente = await guardada(FUTURO);
    const { filas } = await listarPrestamos();
    expect(filas).toEqual([
      expect.objectContaining({
        folio: 2,
        estado: "pre_prestamo",
        limiteRecogida: FUTURO.toISOString(),
        motivo: undefined,
        devueltoEn: undefined,
      }),
      expect.objectContaining({
        folio: 1,
        estado: "cancelado",
        limiteRecogida: PASADO.toISOString(),
        motivo: "no_recogida",
        devueltoEn: PASADO.toISOString(),
      }),
    ]);
    expect(await contarPorEstado()).toMatchObject({
      pre_prestamo: 1,
      cancelado: 1,
    });
    const usuarios = await buscarUsuarios({ pendientes: false, pagina: 1 });
    const de = (id: string) =>
      usuarios.filas.find((u) => u.id === id)?.prestamo;
    expect(de(vencida.usuarioId)).toBeNull();
    expect(de(vigente.usuarioId)).toEqual({ folio: 2, estado: "pre_prestamo" });
  });

  it("ventanilla abre la vigente con lo que se apartó; la vencida, no", async () => {
    const vencida = await guardada(PASADO);
    const vigente = await guardada(FUTURO);
    expect(await solicitudDe(vencida.usuarioId)).toBeUndefined();
    expect(await solicitudDe(vigente.usuarioId)).toEqual({
      id: expect.any(String),
      folio: 2,
      modalidad: "sala",
      limiteRecogida: FUTURO,
      libros: [
        expect.objectContaining({
          id: vigente.id,
          numeroUtm: vigente.utm,
          tituloId: vigente.titulo,
          volumen: null,
          titulo: "Termodinámica",
        }),
      ],
    });
  });

  it("los iguales a uno apartado: los disponibles y los propios, sin los ya puestos", async () => {
    const ajena = await guardada(FUTURO, [null, null]);
    const [, b, c] = (await obtenerTitulo(ajena.titulo))?.ejemplares ?? [];
    const suyo = { tituloId: ajena.titulo, volumen: null };
    const iguales = (propios: string[] = [], puestos: string[] = []) =>
      numerosIguales(suyo, propios, puestos);
    expect(await iguales()).toEqual([b.numeroUtm, c.numeroUtm]);
    expect(await iguales([ajena.id])).toHaveLength(3);
    expect(await iguales([], [b.id])).toEqual([c.numeroUtm]);
    expect(await numerosIguales({ ...suyo, volumen: "1" }, [], [])).toEqual([]);
  });

  it("al buscar a la persona, el folio completo de la vigente la encuentra", async () => {
    const vencida = await guardada(PASADO);
    const vigente = await guardada(FUTURO);
    // «2» también puede estar en el correo de alguien: eso no quita que sea única.
    expect(await sugerirPersonas("2")).toMatchObject({
      unica: vigente.usuarioId,
      solicitudes: [
        {
          folio: 2,
          usuarioId: vigente.usuarioId,
          nombre: vigente.usuarioId,
          libros: 1,
          limiteRecogida: FUTURO.toISOString(),
        },
      ],
    });
    // Si además es el número de alguien, no elige.
    await db
      .update(user)
      .set({ matricula: null, numeroTrabajador: "2" })
      .where(eq(user.id, personal));
    const r = await sugerirPersonas("2");
    expect(r.unica).toBeUndefined();
    expect(r.personas[0].id).toBe(personal);
    expect(r.solicitudes).toMatchObject([{ folio: 2 }]);
    expect(r.total).toBeGreaterThanOrEqual(2);
    expect(await sugerirPersonas("1")).toMatchObject({ solicitudes: [] });
    // En la lista se ve quién tiene una por recoger.
    expect(
      (await sugerirPersonas(vigente.usuarioId)).personas[0].aviso,
    ).toEqual({ tono: "info", texto: "Tiene una solicitud" });
    expect(
      (await sugerirPersonas(vencida.usuarioId)).personas[0].aviso,
    ).toBeUndefined();
  });

  it("por recoger, primero la que vence antes", async () => {
    await guardada(mx("2099-01-01T10:00"));
    await guardada(FUTURO);
    const { filas } = await listarPrestamos({
      estados: ["pre_prestamo"],
      orden: "recoge",
    });
    expect(filas.map((p) => p.folio)).toEqual([1, 2]);
  });

  it("su ejemplar está disponible en todas partes; el de la vigente, no", async () => {
    const vencida = await guardada(PASADO);
    const vigente = await guardada(FUTURO);

    const buscar = (disponibles?: string) =>
      buscarTitulos({
        q: "Termodinámica",
        disponibles,
        interno: false,
        pagina: 1,
      });
    expect(
      (await buscar()).filas
        .map((t) => [t.id, t.disponibles] as const)
        .sort((x, y) => y[1] - x[1]),
    ).toEqual([
      [vencida.titulo, 1],
      [vigente.titulo, 0],
    ]);
    expect((await buscar("1")).filas.map((t) => t.id)).toEqual([
      vencida.titulo,
    ]);

    for (const [l, estado, motivo] of [
      [vencida, "disponible", undefined],
      [vigente, "apartado", "apartado"],
    ] as const) {
      expect((await obtenerTitulo(l.titulo))?.ejemplares).toEqual([
        expect.objectContaining({ id: l.id, numeroUtm: l.utm, estado }),
      ]);
      expect(await librosPorUtm([l.utm])).toEqual([
        expect.objectContaining({ id: l.id, estado }),
      ]);
      const { titulos } = await sugerirLibros(l.utm);
      expect(titulos.find((t) => t.id === l.titulo)?.ejemplares).toEqual([
        { numeroUtm: l.utm, motivo },
      ]);
    }

    const acervo = (sp: Record<string, string> = {}) =>
      estadisticasAcervo(leerFiltros({ contar: "ejemplares", ...sp }, true));
    expect((await acervo()).estado).toEqual([
      { clave: "disponible", total: 1 },
      { clave: "apartado", total: 1 },
    ]);
    expect((await acervo({ estado: "disponible" })).ejemplares).toBe(1);
  });
});

// ---------- Entregar lo apartado ----------

describe("entregar lo apartado", () => {
  it("es el mismo préstamo, ahora activo, con los datos de ese momento", async () => {
    const p = await apartar();
    await db.update(user).set({ semestre: 8 }).where(eq(user.id, p.usuarioId));
    const recogida = mx("2026-12-15T10:20");
    alReloj(recogida);
    expect(await recoger(p)).toEqual({
      folio: 1,
      venceEn: mx("2026-12-16T10:00"),
    });
    const despues = await ver(1);
    expect(despues).toMatchObject({
      id: p.id,
      estado: "activo",
      creadoEn: MARTES,
      activadoEn: recogida,
      atendidoPor: personal,
      tipoUsuario: "alumno",
      carrera: "ICO",
      semestre: 8,
      motivoCancelacion: null,
    });
    expect(despues.items).toEqual([
      {
        ejemplarId: p.ejemplares[0],
        vivo: true,
        devueltoEn: null,
        estado: "prestado",
      },
    ]);
    expect((await anotado(p.id)).at(-1)).toEqual({
      accion: "entregar",
      usuarioId: personal,
      antes: expect.objectContaining({
        estado: "pre_prestamo",
        ejemplares: p.ejemplares,
      }),
      despues: expect.objectContaining({
        estado: "activo",
        ejemplares: p.ejemplares,
      }),
    });
  });

  it("se pueden quitar y agregar libros y cambiar la modalidad; solo queda y cuenta lo entregado", async () => {
    const [a, b, extra] = [await libro(), await libro(), await libro()];
    const p = await apartar({
      libros: [a, b].map((l) => ({ tituloId: l.id, volumen: null })),
    });
    const [lleva, deja, suma] = [a, b, extra].map((l) => l.copias[0].id);
    expect(
      await recoger(p, {
        ejemplares: [lleva, suma],
        noLleva: [deja],
        modalidad: "sala",
      }),
    ).toHaveProperty("folio", 1);
    const despues = await ver(1);
    expect(despues).toMatchObject({ modalidad: "sala" });
    expect(despues.ejemplares).toEqual([lleva, suma]);
    expect(await estados(lleva, deja, suma)).toEqual([
      "en_sala",
      "disponible",
      "en_sala",
    ]);
    expect((await estadisticasPrestamos(leerFiltrosPrestamos({}))).total).toBe(
      2,
    );
  });

  it("acepta otro ejemplar del mismo título y tomo, y libera el apartado", async () => {
    const { id, copias } = await libro([null, null]);
    const p = await apartar({ libros: [{ tituloId: id, volumen: null }] });
    const [apartado] = p.ejemplares;
    const otro = copias.map((c) => c.id).find((c) => c !== apartado) ?? "";
    expect(await recoger(p, { ejemplares: [otro] })).toHaveProperty("folio");
    expect((await ver(1)).ejemplares).toEqual([otro]);
    expect(await estados(apartado, otro)).toEqual(["disponible", "prestado"]);
  });

  it("el apartado que no apareció queda por revisar, también si se entregó otro igual", async () => {
    const { id, copias } = await libro([null, null]);
    const p = await apartar({ libros: [{ tituloId: id, volumen: null }] });
    const [apartado] = p.ejemplares;
    const otro = copias.map((c) => c.id).find((c) => c !== apartado) ?? "";
    await recoger(p, { ejemplares: [otro], noEncontrados: [apartado] });
    expect(await estados(apartado, otro)).toEqual([
      "no_disponible",
      "prestado",
    ]);
    expect((await anotado(p.id)).at(-1)?.despues).toMatchObject({
      noEncontrados: [apartado],
    });
  });

  it("no se entrega mientras falte decir qué pasó con un libro; otro tomo no lo reemplaza", async () => {
    const [a, b] = [
      await libro(),
      await libro(["1", "2"], { nombre: "Cálculo" }),
    ];
    const p = await apartar({
      libros: [
        { tituloId: a.id, volumen: null },
        { tituloId: b.id, volumen: "1" },
      ],
    });
    const FALTA = error(
      "Falta escanear «Cálculo», tomo 1, o decir qué pasó con él.",
    );
    const [uno, , otroTomo] = [a.copias[0].id, "", b.copias[1].id];
    expect(await recoger(p, { ejemplares: [uno] })).toEqual(FALTA);
    expect(await recoger(p, { ejemplares: [uno, otroTomo] })).toEqual(FALTA);
    expect(await ver(1)).toMatchObject({ estado: "pre_prestamo" });
  });

  it("lo que no se encontró tiene que ser de la solicitud y no estarse entregando", async () => {
    const p = await apartar();
    const ajeno = (await libro()).copias[0].id;
    for (const noEncontrados of [[ajeno], p.ejemplares])
      expect(await recoger(p, { noEncontrados })).toHaveProperty(
        "errores.form",
      );
    expect(await estados(ajeno, ...p.ejemplares)).toEqual([
      "disponible",
      "apartado",
    ]);
  });

  it("un ejemplar apartado para otra persona se rechaza, y dice cuáles sí", async () => {
    const { id, copias } = await libro(["1", "1", "1", "2"]);
    const libros = [{ tituloId: id, volumen: "1" }];
    const [mia, ajena] = [await apartar({ libros }), await apartar({ libros })];
    const utm = (e: string) => copias.find((c) => c.id === e)?.utm ?? "";
    const [propio, ajeno] = [mia.ejemplares[0], ajena.ejemplares[0]];
    const libre =
      copias
        .slice(0, 3)
        .map((c) => c.id)
        .find((c) => c !== propio && c !== ajeno) ?? "";
    const NO = `El ${utm(ajeno)} está apartado para otra persona.`;
    const [x, y] = [utm(propio), utm(libre)].sort(
      (p, q) => Number(p) - Number(q),
    );
    expect(await recoger(mia, { ejemplares: [ajeno] })).toEqual(
      error(`${NO} De este título y tomo puedes entregar el ${x} o el ${y}.`),
    );
    // En un préstamo directo, el que apartó alguien más tampoco sirve.
    expect(await directo(await persona(), [ajeno])).toEqual(
      error(`${NO} De este título y tomo puedes entregar el ${utm(libre)}.`),
    );
  });

  it("un préstamo directo a quien acaba de solicitar se rechaza", async () => {
    const p = await apartar();
    const { copias } = await libro();
    expect(await directo(p.usuarioId, [copias[0].id])).toEqual(
      error("Acaba de solicitar en línea: folio 1."),
    );
  });

  it("no entrega la solicitud de otra persona ni una que ya no está por recoger", async () => {
    const [p, q] = [await apartar(), await apartar()];
    expect(await recoger({ ...p, usuarioId: await persona() })).toEqual(
      error("La solicitud no existe."),
    );
    await recoger(p);
    expect(await recoger(p)).toEqual(
      error("Ya tiene un préstamo sin devolver: folio 1."),
    );
    await cancelar({ prestamoId: q.id, usuarioId: personal });
    expect(await recoger(q)).toEqual(
      error("La solicitud 2 ya no está por recoger."),
    );
  });

  it("no se puede devolver nada de una solicitud, ni una parte", async () => {
    const { id } = await libro(["1", "2"]);
    const p = await apartar({
      libros: ["1", "2"].map((volumen) => ({ tituloId: id, volumen })),
    });
    const [item] = await db
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .where(eq(prestamoItem.prestamoId, p.id));
    expect(
      await devolver({
        prestamoId: p.id,
        items: [{ id: item.id, condicion: "bueno" }],
        credencialEntregada: false,
        usuarioId: personal,
      }),
    ).toEqual(error("El préstamo 1 no está activo."));
    expect((await ver(1)).items.every((i) => i.vivo)).toBe(true);
  });
});

describe("ejemplares que no se encontraron", () => {
  async function perdido() {
    const p = await apartar();
    await cancelar({
      prestamoId: p.id,
      usuarioId: personal,
      noEncontrados: p.ejemplares,
    });
    return p.ejemplares[0];
  }

  it("están por revisar, con la fecha en que se buscaron", async () => {
    const id = await perdido();
    const esperado = expect.objectContaining({
      id,
      titulo: "Prueba",
      noEncontradoEn: MARTES,
      nota: null,
    });
    expect(await ejemplaresPorRevisar()).toEqual([esperado]);
    expect(await ejemplaresPorRevisar(id)).toEqual([esperado]);
  });

  it("salen al quedar disponibles o de baja, no al editar otro dato", async () => {
    const [a, b] = [await perdido(), await perdido()];
    const editar = (estado: "disponible" | "no_disponible") =>
      actualizarEjemplar({
        id: a,
        ejemplar: { numeroUtm: "9001" },
        estado,
        confirmar: ["utm-salto:9001"],
        usuarioId: personal,
      });
    expect(await editar("no_disponible")).toEqual({ id: a });
    expect(await ejemplaresPorRevisar()).toHaveLength(2);
    expect(await editar("disponible")).toEqual({ id: a });
    expect((await ejemplaresPorRevisar()).map((e) => e.id)).toEqual([b]);
    expect(
      await darDeBajaEjemplar({
        id: b,
        motivo: "Extravío",
        usuarioId: personal,
      }),
    ).toEqual({ id: b });
    expect(await ejemplaresPorRevisar()).toEqual([]);
  });

  it("si antes se devolvió con daño, manda lo más reciente: no se encontró", async () => {
    const { id, copias } = await libro();
    const r = await directo(await persona(), [copias[0].id]);
    if ("errores" in r) throw new Error("no se entregó");
    const p = await ver(r.folio);
    const [item] = await db
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .where(eq(prestamoItem.prestamoId, p.id));
    await devolver({
      prestamoId: p.id,
      items: [{ id: item.id, condicion: "danado", nota: "Mojado" }],
      credencialEntregada: false,
      usuarioId: personal,
    });
    await db
      .update(ejemplar)
      .set({ estado: "disponible" })
      .where(eq(ejemplar.id, copias[0].id));
    const q = await apartar({ libros: [{ tituloId: id, volumen: null }] });
    await cancelar({
      prestamoId: q.id,
      usuarioId: personal,
      noEncontrados: q.ejemplares,
    });
    expect(await ejemplaresPorRevisar()).toEqual([
      expect.objectContaining({ noEncontradoEn: MARTES, nota: null }),
    ]);
  });
});

// ---------- Suspensión de labores ----------

describe("suspensión de labores", () => {
  const motivo = async (folio: number) => (await ver(folio)).motivoCancelacion;
  const horario = (cambios: { desde?: string; fin?: string }, dias = [2]) => [
    {
      dias: [1, 3, 4, 5],
      desde: "07:00",
      fin: "20:00",
      modalidades: ["domicilio", "sala", "fotocopia"],
    },
    ...(dias.length
      ? [
          {
            dias,
            desde: "07:00",
            fin: "20:00",
            modalidades: ["domicilio", "sala", "fotocopia"],
            ...cambios,
          },
        ]
      : []),
  ];

  it("marcar hoy cancela lo que está por recoger y libera los libros", async () => {
    const p = await apartar();
    expect(await noHabil("2026-12-14", "2026-12-16")).toEqual({
      agregados: 3,
      repetidos: 0,
      movidos: 0,
      canceladas: 1,
    });
    expect(await ver(1)).toMatchObject({
      estado: "cancelado",
      motivoCancelacion: "suspension",
      cerradoEn: MARTES,
    });
    expect(await estados(...p.ejemplares)).toEqual(["disponible"]);
    expect((await anotado(p.id)).at(-1)).toMatchObject({
      accion: "cancelar",
      usuarioId: personal,
    });
  });

  it("otro día no cancela nada; al editarlo para incluir hoy, sí", async () => {
    await apartar();
    expect(await noHabil("2026-12-16")).toMatchObject({ canceladas: 0 });
    expect(await ver(1)).toMatchObject({ estado: "pre_prestamo" });
    expect(
      await editarNoHabiles({
        original: { del: "2026-12-16", al: "2026-12-16" },
        entrada: { del: "2026-12-15", al: "", tipo: "otro", motivo: "Paro" },
        usuarioId: personal,
      }),
    ).toMatchObject({ canceladas: 1 });
  });

  it("lo que ya había vencido ese día deja de contar como no recogido", async () => {
    const vencida = await apartar();
    const deLaPersona = await apartar();
    await cancelar({
      prestamoId: deLaPersona.id,
      usuarioId: deLaPersona.usuarioId,
      propia: true,
    });
    alReloj(mx("2026-12-14T10:00"));
    await apartar();
    // Nada la había cerrado cuando se captura la suspensión.
    alReloj(mx("2026-12-15T12:00"));
    expect(await noHabil("2026-12-15")).toMatchObject({ canceladas: 0 });
    expect(await motivo(vencida.folio)).toBe("suspension");
    expect(await ver(vencida.folio)).toMatchObject({ cerradoEn: LIMITE });
    expect((await anotado(vencida.id)).slice(1)).toEqual([
      expect.objectContaining({ accion: "cancelar", usuarioId: null }),
      {
        accion: "corregir_motivo",
        usuarioId: personal,
        antes: { motivoCancelacion: "no_recogida" },
        despues: { motivoCancelacion: "suspension" },
      },
    ]);
    // La que canceló la persona y la de otro día no cambian.
    expect(await motivo(deLaPersona.folio)).toBe("persona");
    expect(await motivo(3)).toBe("no_recogida");
  });

  it("un horario en el que hoy ya no cabe la hora límite cancela; si cabe, no", async () => {
    const guardar = (bloques: unknown) =>
      configurar({ "biblioteca.horario": () => bloques });
    await apartar();
    expect(await guardar(horario({ fin: "18:00" }))).toEqual({
      movidos: 0,
      canceladas: 0,
    });
    expect(await guardar(horario({ fin: "10:15" }))).toEqual({
      movidos: 0,
      canceladas: 1,
    });
    expect(await motivo(1)).toBe("suspension");
  });

  it("guardar el horario no perdona lo que ya había vencido", async () => {
    await apartar();
    alReloj(YA_VENCIDA);
    expect(
      await configurar({ "biblioteca.horario": () => horario({}, []) }),
    ).toEqual({ movidos: 0, canceladas: 0 });
    expect(await motivo(1)).toBe("no_recogida");
  });

  it("no se traba con una solicitud que vence mientras se guarda", async () => {
    // Los candados se toman por `id`: la que vence después va antes, para que `cerrarVencidas` la tome primero.
    const [despues, antes] = [await apartar(), await apartar()].sort((a, b) =>
      a.id < b.id ? -1 : 1,
    );
    await db
      .update(prestamo)
      .set({ limiteRecogida: mx("2026-12-15T10:40") })
      .where(eq(prestamo.id, despues.id));

    alReloj(YA_VENCIDA);
    const [enCurso] = await db.transaction(async (tx) => {
      // La suspensión se queda a la mitad: ya bloqueó la vencida y le falta la otra.
      await tx.execute(
        sql`select 1 from ejemplar where id = ${antes.ejemplares[0]} for update`,
      );
      const suspension = noHabil("2026-12-15");
      await enEspera(1);
      alReloj(mx("2026-12-15T10:41"));
      const cierre = cerrarVencidas();
      await enEspera(2);
      return [Promise.all([suspension, cierre])];
    });
    expect(await enCurso).toEqual([
      expect.objectContaining({ canceladas: 1 }),
      0,
    ]);
    for (const { folio } of [antes, despues])
      expect(await motivo(folio)).toBe("suspension");
  });

  it("si el cambio se rechaza, no cancela nada", async () => {
    await apartar();
    // Solo abre en sábado: los préstamos a domicilio se quedarían sin día.
    const r = await directo(await persona(), [(await libro()).copias[0].id]);
    expect(r).toHaveProperty("folio");
    expect(
      await configurar({
        "biblioteca.horario": () => [
          {
            dias: [6],
            desde: "07:00",
            fin: "20:00",
            modalidades: ["domicilio", "sala", "fotocopia"],
          },
        ],
      }),
    ).toHaveProperty("errores.form");
    expect(await ver(1)).toMatchObject({ estado: "pre_prestamo" });
  });
});
