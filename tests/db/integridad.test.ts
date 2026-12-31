import { and, eq, inArray, type SQL, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import { buscarTitulos } from "@/lib/busqueda";
import {
  actualizarEjemplar,
  actualizarTitulo,
  agregarEjemplar,
  crearTitulo,
  eliminarTitulo,
  obtenerTitulo,
  revisarFicha,
  revisarUtms,
} from "@/lib/catalogo";
import {
  fichasDisponibles,
  siguienteUtm,
  utmsDisponibles,
} from "@/lib/numeracion";
import { cambiarRol, validarTipo } from "@/lib/usuarios";
import { aLaVez } from "./ayudas";

const {
  categoria,
  ejemplar,
  numeroApartado,
  prestamo,
  prestamoHeredado,
  prestamoItem,
  titulo,
  user,
} = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Prestamo = typeof prestamo.$inferInsert;
/** `vencido` no se guarda: se calcula al leer. */
type Estado = Exclude<NonNullable<Prestamo["estado"]>, "vencido">;

beforeEach(async () => {
  await db.execute(
    sql`truncate prestamo_item, prestamo, ejemplar, titulo, numero_apartado, bitacora, "user" restart identity cascade`,
  );
});
afterAll(() => db.$client.end());

// ---------- Ayudas ----------

let n = 0;

async function nuevoUsuario(rol: "usuario" | "administrador" = "usuario") {
  const id = `u${++n}`;
  await db
    .insert(user)
    .values({ id, name: id, email: `${id}@example.com`, rol });
  return id;
}

async function nuevoTitulo(migrado = false) {
  const [cat] = await db.select({ id: categoria.id }).from(categoria).limit(1);
  const [t] = await db
    .insert(titulo)
    .values({ titulo: "Prueba", categoriaId: cat.id, migrado })
    .returning();
  return t;
}

async function nuevoEjemplar(tituloId?: string) {
  const [e] = await db
    .insert(ejemplar)
    .values({
      tituloId: tituloId ?? (await nuevoTitulo()).id,
      numeroUtm: `UTM${++n}`,
    })
    .returning();
  return e.id;
}

const AHORA = new Date();

/** Un ejemplar con ese UTM, vigente o dado de baja, en un título nuevo. */
async function conUtm(numeroUtm: string, baja = false) {
  const { id: tituloId } = await nuevoTitulo();
  await db.insert(ejemplar).values({
    tituloId,
    numeroUtm,
    ...(baja && { estado: "baja", bajaEn: AHORA, motivoBaja: "Perdido" }),
  });
}

const ENTREGADO = {
  activadoEn: AHORA,
  venceEn: AHORA,
  tipoUsuario: "alumno",
} as const;
/** Los datos que exige cada estado, y ninguno más. */
const FECHAS = {
  pre_prestamo: { limiteRecogida: AHORA },
  activo: ENTREGADO,
  devuelto: { ...ENTREGADO, cerradoEn: AHORA },
  cancelado: { cerradoEn: AHORA, motivoCancelacion: "persona" },
} satisfies Record<Estado, Partial<Prestamo>>;
const ESTADOS = Object.keys(FECHAS) as Estado[];
const VIVOS: Estado[] = ["pre_prestamo", "activo"];

/** Crea un préstamo con un ítem por ejemplar, en una transacción. */
async function prestar({
  estado = "activo",
  fechas = FECHAS[estado],
  vivo = VIVOS.includes(estado),
  usuarioId,
  ejemplares,
}: {
  estado?: Estado;
  fechas?: Partial<Prestamo>;
  vivo?: boolean;
  usuarioId?: string;
  ejemplares?: string[];
} = {}) {
  const usuario = usuarioId ?? (await nuevoUsuario());
  const libros = ejemplares ?? [await nuevoEjemplar()];
  return db.transaction(async (tx) => {
    const [p] = await tx
      .insert(prestamo)
      .values({ usuarioId: usuario, modalidad: "sala", estado, ...fechas })
      .returning();
    const items: string[] = [];
    for (const ejemplarId of libros) {
      const [i] = await tx
        .insert(prestamoItem)
        .values({ prestamoId: p.id, ejemplarId, vivo })
        .returning();
      items.push(i.id);
    }
    return { id: p.id, usuario, libros, items };
  });
}

const cerrarItem = (tx: Tx, id: string) =>
  tx
    .update(prestamoItem)
    .set({ vivo: false, devueltoEn: AHORA })
    .where(eq(prestamoItem.id, id));

const cerrarPrestamo = (
  tx: Tx,
  id: string,
  estado: "devuelto" | "cancelado" = "devuelto",
) =>
  tx
    .update(prestamo)
    .set({
      estado,
      cerradoEn: AHORA,
      motivoCancelacion: estado === "cancelado" ? "persona" : null,
    })
    .where(eq(prestamo.id, id));

/** Error de PostgreSQL, que Drizzle envuelve en `cause`. */
const errorPg = (e: unknown) =>
  ((e as { cause?: unknown }).cause ?? e) as {
    code?: string;
    constraint?: string;
    message: string;
  };

/** Restricción que rechazó la operación, o null si se aceptó. */
const restriccion = (operacion: Promise<unknown>) =>
  operacion.then(
    () => null,
    (e) => errorPg(e).constraint ?? errorPg(e).message,
  );

// ---------- Pruebas ----------

describe("catálogo", () => {
  it("de dos altas simultáneas con el mismo UTM solo entra una", async () => {
    const [t, usuarioId] = [await nuevoTitulo(), await nuevoUsuario()];
    const alta = () =>
      agregarEjemplar({
        tituloId: t.id,
        ejemplar: { numeroUtm: "1" },
        confirmar: [],
        usuarioId,
      });
    const r = await aLaVez(
      sql`select 1 from titulo where id = ${t.id} for update`,
      alta,
      alta,
    );
    expect(r.filter((x) => "id" in x)).toHaveLength(1);
    expect(r.find((x) => "errores" in x)).toEqual({
      errores: { numeroUtm: expect.stringContaining("ya lo tiene otro") },
    });
    expect(await db.$count(ejemplar, eq(ejemplar.numeroUtm, "1"))).toBe(1);
  });

  it("no elimina un título con historial, y sí uno sin él", async () => {
    const usuarioId = await nuevoUsuario();
    const [con, sin] = [await nuevoTitulo(), await nuevoTitulo()];
    await nuevoEjemplar(sin.id);
    await prestar({
      estado: "devuelto",
      ejemplares: [await nuevoEjemplar(con.id)],
    });

    expect(await eliminarTitulo({ id: con.id, usuarioId })).toEqual({
      errores: { form: expect.stringContaining("historial de préstamos") },
    });
    expect(await eliminarTitulo({ id: sin.id, usuarioId })).toEqual({
      id: sin.id,
    });
    expect(await db.select({ id: titulo.id }).from(titulo)).toEqual([
      { id: con.id },
    ]);
    // Aunque el servicio fallara, la base tampoco deja borrar el ejemplar prestado.
    expect(
      await restriccion(
        db.delete(ejemplar).where(eq(ejemplar.tituloId, con.id)),
      ),
    ).toBe("prestamo_item_ejemplar_id_ejemplar_id_fk");
  });

  describe("historial heredado", () => {
    const heredar = (
      tituloId: string,
      datos: Partial<typeof prestamoHeredado.$inferInsert> = {},
    ) =>
      db
        .insert(prestamoHeredado)
        .values({ tituloId, prestadoEn: AHORA, devueltoEn: AHORA, ...datos });
    const eliminar = async (id: string) =>
      eliminarTitulo({ id, usuarioId: await nuevoUsuario() });

    it("sin cargarlo, ningún migrado se elimina", async () => {
      const { id } = await nuevoTitulo(true);
      expect(await eliminar(id)).toEqual({
        errores: { form: expect.stringContaining("hasta migrar su historial") },
      });
    });

    it("ya cargado, solo se elimina el migrado que no tuvo préstamos", async () => {
      const [con, sin] = [await nuevoTitulo(true), await nuevoTitulo(true)];
      await heredar(con.id);
      expect(await eliminar(con.id)).toEqual({
        errores: { form: expect.stringContaining("da de baja") },
      });
      expect(await eliminar(sin.id)).toEqual({ id: sin.id });
    });

    it("la ficha y la búsqueda dicen qué títulos tienen historial, nuevo o heredado", async () => {
      const [heredado, nuevo, sin] = [
        await nuevoTitulo(true),
        await nuevoTitulo(),
        await nuevoTitulo(),
      ];
      await heredar(heredado.id);
      await prestar({ ejemplares: [await nuevoEjemplar(nuevo.id)] });
      await nuevoEjemplar(sin.id);

      const esperado = {
        [heredado.id]: true,
        [nuevo.id]: true,
        [sin.id]: false,
      };
      const { filas } = await buscarTitulos({ interno: true, pagina: 1 });
      expect(
        Object.fromEntries(filas.map((t) => [t.id, t.conHistorial])),
      ).toEqual(esperado);
      for (const [id, conHistorial] of Object.entries(esperado))
        expect(await obtenerTitulo(id)).toMatchObject({ conHistorial });
    });

    it("acepta un préstamo sin devolución, pero no una devolución anterior al préstamo", async () => {
      const { id } = await nuevoTitulo(true);
      const antes = new Date(AHORA.getTime() - 1);
      expect(await restriccion(heredar(id, { devueltoEn: null }))).toBeNull();
      expect(await restriccion(heredar(id, { devueltoEn: antes }))).toBe(
        "prestamo_heredado_fechas",
      );
    });

    it("la base no deja borrar el título ni el ejemplar", async () => {
      const [t, conEjemplar] = [
        await nuevoTitulo(true),
        await nuevoTitulo(true),
      ];
      const ejemplarId = await nuevoEjemplar(conEjemplar.id);
      await heredar(t.id);
      await heredar(conEjemplar.id, { ejemplarId });
      expect(
        await restriccion(db.delete(titulo).where(eq(titulo.id, t.id))),
      ).toBe("prestamo_heredado_titulo_id_titulo_id_fk");
      expect(
        await restriccion(
          db.delete(ejemplar).where(eq(ejemplar.id, ejemplarId)),
        ),
      ).toBe("prestamo_heredado_ejemplar_id_ejemplar_id_fk");
    });
  });

  it("numero_ficha no se puede cambiar", async () => {
    const t = await nuevoTitulo();
    const cambiar = (valor: SQL) =>
      restriccion(
        db.execute(
          sql`update titulo set numero_ficha = ${valor} where id = ${t.id}`,
        ),
      );
    // PostgreSQL rechaza un valor explícito por ser identidad; el disparador, pedir uno nuevo.
    expect(await cambiar(sql`999999`)).toContain("numero_ficha");
    expect(await cambiar(sql`default`)).toBe(
      "titulo.numero_ficha es inmutable",
    );
    const [despues] = await db.select().from(titulo).where(eq(titulo.id, t.id));
    expect(despues.numeroFicha).toBe(t.numeroFicha);
  });
});

const libre = (numero: number, deBaja = false) => ({ numero, deBaja });

describe("numeración", () => {
  it("fichas: ofrece los huecos y el siguiente, sin las que están en conflicto", async () => {
    for (let i = 0; i < 4; i++) await nuevoTitulo();
    await db.delete(titulo).where(inArray(titulo.numeroFicha, [2, 3, 4]));
    await db
      .insert(numeroApartado)
      .values({ tipo: "ficha", numero: 3, motivo: "x" });
    expect(await fichasDisponibles()).toEqual({
      siguiente: 5,
      libres: [libre(2), libre(4)],
    });
  });

  it("UTM: marca los de baja y no cuenta letras ni un ISBN escaneado", async () => {
    for (const u of ["1", "6", "B-7", "9786071234567"]) await conUtm(u);
    await conUtm("3", true);
    await db
      .insert(numeroApartado)
      .values({ tipo: "utm", numero: 4, motivo: "x" });
    expect(await utmsDisponibles()).toEqual({
      siguiente: 7,
      libres: [libre(2), libre(3, true), libre(5)],
    });
  });

  it("dar de baja el UTM más alto no hace retroceder el siguiente", async () => {
    await conUtm("1");
    await conUtm("2", true);
    expect(await utmsDisponibles()).toEqual({
      siguiente: 3,
      libres: [libre(2, true)],
    });
  });

  it("un UTM que se saltó la numeración deja de contar al darlo de baja", async () => {
    await conUtm("5");
    await conUtm("6", true);
    await conUtm("230070", true);
    expect(await siguienteUtm()).toBe(7);
  });

  it("la lista se corta en los 500 libres más bajos", async () => {
    await conUtm("1000");
    const { siguiente, libres } = await utmsDisponibles();
    expect([siguiente, libres.length, libres[499]]).toEqual([
      1001,
      500,
      libre(500),
    ]);
  });

  it("base vacía: empieza en 1", async () => {
    const vacia = { siguiente: 1, libres: [] };
    expect(await fichasDisponibles()).toEqual(vacia);
    expect(await utmsDisponibles()).toEqual(vacia);
  });
});

describe("ficha elegida al crear un título", () => {
  const OCUPADA = {
    errores: { numeroFicha: "Esa ficha ya la tiene otro título." },
  };

  async function alta(
    numeroFicha = "",
    confirmar: string[] = [],
    numeroUtm?: string,
  ) {
    const [cat] = await db
      .select({ id: categoria.id })
      .from(categoria)
      .limit(1);
    return crearTitulo({
      ficha: { titulo: "Prueba", categoriaId: cat.id, numeroFicha },
      ejemplares: [{ numeroUtm: numeroUtm ?? String(await siguienteUtm()) }],
      confirmar,
      usuarioId: await nuevoUsuario(),
    });
  }
  const creado = (ficha: number) => ({ id: expect.any(String), ficha });
  const borrar = (ficha: number) =>
    db.delete(titulo).where(eq(titulo.numeroFicha, ficha));
  /** Títulos sin ejemplares, para poder borrarlos y dejar huecos. */
  const conFichas = async (cuantas: number) => {
    for (let i = 0; i < cuantas; i++) await nuevoTitulo();
  };

  it("sin número toma la siguiente", async () => {
    expect(await alta()).toEqual(creado(1));
  });

  it("reutiliza un hueco y la numeración sigue donde iba", async () => {
    await conFichas(3);
    await borrar(2);
    expect(await alta("2")).toEqual(creado(2));
    expect(await alta()).toEqual(creado(4));
  });

  it("escribir la siguiente no hace chocar la próxima alta", async () => {
    expect(await alta("1")).toEqual(creado(1));
    expect(await alta()).toEqual(creado(2));
  });

  it("no deja saltarse números", async () => {
    expect(await alta("5")).toEqual({
      errores: {
        numeroFicha:
          "La siguiente ficha es 1: deja el campo vacío para tomarla.",
      },
    });
  });

  it("rechaza una ficha ocupada", async () => {
    await alta();
    expect(await alta("1")).toEqual(OCUPADA);
  });

  it("avisa si la ficha fue de un título eliminado", async () => {
    await conFichas(2);
    const [t] = await db.select().from(titulo).where(eq(titulo.numeroFicha, 1));
    await eliminarTitulo({ id: t.id, usuarioId: await nuevoUsuario() });
    expect(await alta("1")).toEqual({
      avisos: [
        {
          clave: "ficha-eliminada:1",
          texto: expect.stringContaining("fue de «Prueba», eliminado el "),
        },
      ],
    });
    expect(await alta("1", ["ficha-eliminada:1"])).toEqual(creado(1));
  });

  it("avisa si la ficha está en conflicto, también si se usó y el título se eliminó", async () => {
    await conFichas(2);
    await borrar(1);
    await db
      .insert(numeroApartado)
      .values({ tipo: "ficha", numero: 1, motivo: "«X», duplicada" });
    expect(await alta("1")).toEqual({
      avisos: [
        {
          clave: "ficha-conflicto:1",
          texto:
            "La ficha 1 ya existía en el sistema anterior: «X», duplicada. Confirma que es la de este título.",
        },
      ],
    });
    const r = await alta("1", ["ficha-conflicto:1"]);
    expect(r).toEqual(creado(1));
    // Otra persona que vio el mismo aviso y confirmó después.
    expect(await alta("1", ["ficha-conflicto:1"])).toEqual(OCUPADA);

    const { id } = r as { id: string };
    await eliminarTitulo({ id, usuarioId: await nuevoUsuario() });
    expect((await fichasDisponibles()).libres).toEqual([]);
    expect(await alta("1")).toMatchObject({
      avisos: [
        { clave: "ficha-conflicto:1" },
        { clave: "ficha-eliminada:1" },
        { clave: "utm-eliminado:1" },
      ],
    });
  });

  it("de dos altas simultáneas con la misma ficha solo entra una", async () => {
    await conFichas(2);
    await borrar(1);
    const r = await aLaVez(
      sql`select 1 from categoria for update`,
      () => alta("1", [], "1"),
      () => alta("1", ["utm-salto:2"], "2"),
    );
    expect(r).toContainEqual(creado(1));
    expect(r).toContainEqual(OCUPADA);
  });

  it("quien escribió la ficha siguiente no se queda con otra si alguien se adelanta", async () => {
    const r = await aLaVez(
      sql`select 1 from categoria for update`,
      () => alta("1", [], "1"),
      () => alta("1", ["utm-salto:2"], "2"),
    );
    expect(r).toContainEqual(creado(1));
    expect(r).toContainEqual(OCUPADA);
    expect(await db.$count(titulo)).toBe(1);
  });
});

it("el lugar de publicación no lleva números, salvo el que ya los traía", async () => {
  const t = await nuevoTitulo();
  await db
    .update(titulo)
    .set({ lugarPublicacion: "224 P." })
    .where(eq(titulo.id, t.id));
  const [{ version }] = await db
    .select({ version: titulo.actualizadoEn })
    .from(titulo)
    .where(eq(titulo.id, t.id));
  const guardar = async (lugarPublicacion: string) =>
    actualizarTitulo({
      id: t.id,
      ficha: { titulo: "Prueba", categoriaId: t.categoriaId, lugarPublicacion },
      version: version.toISOString(),
      confirmar: [],
      usuarioId: await nuevoUsuario(),
    });
  expect(await guardar("0axaca")).toEqual({
    errores: { lugarPublicacion: "El lugar no lleva números." },
  });
  expect(await guardar("224 P.")).toEqual({ id: t.id });
});

it("un ISBN mal impreso se guarda al confirmarlo, y se puede buscar", async () => {
  const [cat] = await db.select({ id: categoria.id }).from(categoria).limit(1);
  const usuarioId = await nuevoUsuario();
  const alta = (isbn: string, confirmar: string[] = []) =>
    crearTitulo({
      ficha: { titulo: "Prueba", categoriaId: cat.id, isbns: [{ isbn }] },
      ejemplares: [{ numeroUtm: "1" }],
      confirmar,
      usuarioId,
    });
  const texto =
    "El ISBN 9681600070 no cumple el dígito verificador: confirma que está impreso así en el libro.";
  expect(await alta("968-16-0007-0")).toEqual({ avisos: [{ texto }] });

  const r = await alta("968-16-0007-0", [texto]);
  expect(r).toEqual({ id: expect.any(String), ficha: 1 });
  const { filas } = await buscarTitulos({
    q: "968-16-0007-0",
    interno: true,
    pagina: 1,
  });
  expect(filas.map((t) => t.id)).toEqual([(r as { id: string }).id]);
});

describe("avisos de UTM", () => {
  const OK = { id: expect.any(String) };

  async function agregar(numeroUtm: string, confirmar: string[] = []) {
    return agregarEjemplar({
      tituloId: (await nuevoTitulo()).id,
      ejemplar: { numeroUtm },
      confirmar,
      usuarioId: await nuevoUsuario(),
    });
  }
  /** El 5 está vigente y el 4 está en conflicto. */
  async function con4EnConflicto() {
    await conUtm("5");
    await db
      .insert(numeroApartado)
      .values({ tipo: "utm", numero: 4, motivo: "«X» (ficha 9)" });
  }
  const CONFLICTO = {
    avisos: [
      {
        clave: "utm-conflicto:4",
        texto:
          "El UTM 4 ya existía en el sistema anterior: «X» (ficha 9). Confirma que es el de este libro.",
      },
    ],
  };

  it("avisa si está en conflicto y no lo ofrece como libre", async () => {
    await con4EnConflicto();
    expect(await agregar("4")).toEqual(CONFLICTO);
    expect(await agregar("4", ["utm-conflicto:4"])).toEqual(OK);
    expect((await utmsDisponibles()).libres.map((l) => l.numero)).toEqual([
      1, 2, 3,
    ]);
  });

  it("avisa si se salta la numeración", async () => {
    expect(await agregar("230070")).toEqual({
      avisos: [
        {
          clave: "utm-salto:230070",
          texto: "El UTM 230070 se salta la numeración: el siguiente es 1.",
        },
      ],
    });
    expect(await agregar("230070", ["utm-salto:230070"])).toEqual(OK);
  });

  it("avisa si fue de un título eliminado: el libro puede seguir con su etiqueta", async () => {
    const [cat] = await db
      .select({ id: categoria.id })
      .from(categoria)
      .limit(1);
    const usuarioId = await nuevoUsuario();
    const r = await crearTitulo({
      ficha: { titulo: "Rayuela", categoriaId: cat.id },
      ejemplares: [{ numeroUtm: "1" }, { numeroUtm: "2" }],
      confirmar: [],
      usuarioId,
    });
    await eliminarTitulo({ id: (r as { id: string }).id, usuarioId });
    expect(await agregar("1")).toEqual({
      avisos: [
        {
          clave: "utm-eliminado:1",
          texto: expect.stringMatching(
            /^El UTM 1 fue de «Rayuela», eliminado el .+: confirma que es el de este libro\.$/,
          ),
        },
      ],
    });
    expect(await agregar("1", ["utm-eliminado:1"])).toEqual(OK);
  });

  it("al editar solo avisa si cambia el UTM", async () => {
    await con4EnConflicto();
    const [e] = await db
      .insert(ejemplar)
      .values({ tituloId: (await nuevoTitulo()).id, numeroUtm: "500" })
      .returning();
    const usuarioId = await nuevoUsuario();
    const editar = (numeroUtm: string, confirmar: string[] = []) =>
      actualizarEjemplar({
        id: e.id,
        ejemplar: { numeroUtm, copia: "2" },
        confirmar,
        usuarioId,
      });
    expect(await editar("500")).toEqual({ id: e.id });
    expect(await editar("4")).toEqual(CONFLICTO);
    expect(await editar("4", ["utm-conflicto:4"])).toEqual({ id: e.id });
    // Fue un error y se corrige: el 4 sigue siendo de otro libro.
    expect(await editar("6")).toEqual({ id: e.id });
    expect((await utmsDisponibles()).libres.map((l) => l.numero)).toEqual([
      1, 2, 3,
    ]);
    expect(await agregar("4")).toEqual(CONFLICTO);
  });

  it("al crear un título, los UTM seguidos no avisan y los que están en conflicto sí", async () => {
    await con4EnConflicto();
    const [cat] = await db
      .select({ id: categoria.id })
      .from(categoria)
      .limit(1);
    const usuarioId = await nuevoUsuario();
    const crear = (utms: string[], confirmar: string[] = []) =>
      crearTitulo({
        ficha: { titulo: "Prueba", categoriaId: cat.id },
        ejemplares: utms.map((numeroUtm) => ({ numeroUtm })),
        confirmar,
        usuarioId,
      });
    expect(await crear(["7", "6", "8"])).toHaveProperty("id");
    expect(await crear(["4"])).toEqual(CONFLICTO);
    expect(await crear(["4"], ["utm-conflicto:4"])).toHaveProperty("id");
  });
});

describe("revisar un número antes de guardar", () => {
  const LIBRE = { avisos: [] };
  const OCUPADO = {
    error: "Ese número UTM ya lo tiene otro ejemplar vigente.",
    avisos: [],
  };
  const salto = (utm: number, siguiente: number) => ({
    avisos: [
      `El UTM ${utm} se salta la numeración: el siguiente es ${siguiente}.`,
    ],
  });

  it("ficha: vacía, siguiente, ocupada, hueco, en conflicto, saltada y de relleno", async () => {
    for (let i = 0; i < 4; i++) await nuevoTitulo();
    await db.delete(titulo).where(inArray(titulo.numeroFicha, [2, 3]));
    await db
      .insert(numeroApartado)
      .values({ tipo: "ficha", numero: 3, motivo: "«X», duplicada" });
    expect(await revisarFicha(" ")).toBeUndefined();
    expect(await revisarFicha("5")).toEqual(LIBRE);
    expect(await revisarFicha("1")).toEqual({
      error: "Esa ficha ya la tiene otro título.",
      avisos: [],
    });
    expect(await revisarFicha("2")).toEqual(LIBRE);
    expect(await revisarFicha("3")).toEqual({
      avisos: [
        "La ficha 3 ya existía en el sistema anterior: «X», duplicada. Confirma que es la de este título.",
      ],
    });
    expect(await revisarFicha("6")).toEqual({
      error: "La siguiente ficha es 5: deja el campo vacío para tomarla.",
      avisos: [],
    });
    expect(await revisarFicha("0")).toHaveProperty(
      "error",
      "Escribe un número de ficha válido.",
    );
  });

  it("UTM: cada fila con lo suyo, y las vacías sin nada", async () => {
    await conUtm("5");
    await conUtm("3", true);
    expect(await revisarUtms(["", "5", "005", "2", "3", "2"])).toEqual([
      undefined,
      OCUPADO,
      OCUPADO,
      LIBRE,
      {
        avisos: [
          "El UTM 3 perteneció a un ejemplar dado de baja: confirma que se quitó su etiqueta.",
        ],
      },
      { error: "Número UTM repetido en el formulario.", avisos: [] },
    ]);
  });

  it("UTM: los seguidos no se saltan la numeración, y no confunde 6 con 66", async () => {
    await conUtm("5");
    expect(await revisarUtms(["7", "6", "8"])).toEqual([LIBRE, LIBRE, LIBRE]);
    expect(await revisarUtms(["6", "66"])).toEqual([LIBRE, salto(66, 7)]);
  });

  it("UTM: al editar, el suyo no se revisa aunque lleve ceros", async () => {
    await conUtm("5");
    const [e] = await db
      .insert(ejemplar)
      .values({ tituloId: (await nuevoTitulo()).id, numeroUtm: "500" })
      .returning();
    expect(await revisarUtms(["500"], e.id)).toEqual([undefined]);
    expect(await revisarUtms(["0500"], e.id)).toEqual([undefined]);
    expect(await revisarUtms(["500"])).toEqual([OCUPADO]);
    expect(await revisarUtms(["5"], e.id)).toEqual([OCUPADO]);
    expect(await revisarUtms(["4"], e.id)).toEqual([LIBRE]);
  });
});

describe("usuarios", () => {
  it("un empleado y un profesor no comparten número de trabajador", async () => {
    const [ana, luis, personal] = [
      await nuevoUsuario(),
      await nuevoUsuario(),
      await nuevoUsuario(),
    ];
    const validar = (id: string, tipoSolicitado: string, numero: string) =>
      validarTipo({
        id,
        entrada: { tipoSolicitado, numeroTrabajador: numero },
        usuarioId: personal,
      });
    expect(await validar(ana, "empleado", "109")).toEqual({ id: ana });
    expect(await validar(luis, "profesor", "109")).toEqual({
      errores: {
        numeroTrabajador: `Ya está validada en la cuenta de ${ana} (${ana}@example.com).`,
      },
    });
    expect(await validar(luis, "profesor", "110")).toEqual({ id: luis });
    // El personal corrige a un profesor que la migración dejó como empleado.
    expect(await validar(ana, "profesor", "109")).toEqual({ id: ana });
    expect(await validar(ana, "profesor", "110")).toHaveProperty(
      "errores.numeroTrabajador",
    );
  });

  it("si dos administradores se quitan el rol a la vez, queda uno", async () => {
    const a = await nuevoUsuario("administrador");
    const b = await nuevoUsuario("administrador");
    const r = await aLaVez(
      sql`select 1 from "user" for update`,
      () => cambiarRol({ id: a, rol: "usuario", usuarioId: b }),
      () => cambiarRol({ id: b, rol: "usuario", usuarioId: a }),
    );
    expect(r.filter((x) => "id" in x)).toHaveLength(1);
    expect(r).toContainEqual({
      errores: { rol: "Debe quedar al menos un administrador." },
    });
    expect(await db.$count(user, eq(user.rol, "administrador"))).toBe(1);
  });
});

describe("préstamos: unicidad", () => {
  it("un usuario tiene un solo préstamo vivo", async () => {
    const p = await prestar();
    const otro = () => restriccion(prestar({ usuarioId: p.usuario }));
    expect(await otro()).toBe("prestamo_un_vivo_por_usuario");
    await db.transaction(async (tx) => {
      await cerrarItem(tx, p.items[0]);
      await cerrarPrestamo(tx, p.id);
    });
    expect(await otro()).toBeNull();
  });

  it("un ejemplar está en un solo ítem vivo", async () => {
    const p = await prestar();
    const otro = () => restriccion(prestar({ ejemplares: p.libros }));
    expect(await otro()).toBe("prestamo_item_un_vivo_por_ejemplar");
    await db.transaction(async (tx) => {
      await cerrarItem(tx, p.items[0]);
      await cerrarPrestamo(tx, p.id);
    });
    expect(await otro()).toBeNull();
  });
});

it("solo un ejemplar no disponible puede estar marcado como no encontrado", async () => {
  const id = await nuevoEjemplar();
  const poner = (datos: Partial<typeof ejemplar.$inferInsert>) =>
    restriccion(db.update(ejemplar).set(datos).where(eq(ejemplar.id, id)));
  expect(await poner({ noEncontradoEn: AHORA })).toBe(
    "ejemplar_no_encontrado_no_disponible",
  );
  expect(
    await poner({ estado: "no_disponible", noEncontradoEn: AHORA }),
  ).toBeNull();
  expect(await poner({ estado: "disponible" })).toBe(
    "ejemplar_no_encontrado_no_disponible",
  );
  expect(
    await poner({ estado: "disponible", noEncontradoEn: null }),
  ).toBeNull();
});

describe("préstamos: datos según el estado", () => {
  it.each(ESTADOS)("%s se acepta con los datos que exige", async (estado) => {
    expect(await restriccion(prestar({ estado }))).toBeNull();
  });

  it.each(
    ESTADOS.flatMap((estado) =>
      Object.keys(FECHAS[estado]).map((falta) => [estado, falta] as const),
    ),
  )("%s se rechaza sin %s", async (estado, falta) => {
    const fechas = { ...FECHAS[estado], [falta]: null };
    const propias: Record<string, string> = {
      tipoUsuario: "prestamo_entregado_con_tipo",
      motivoCancelacion: "prestamo_cancelado_con_motivo",
    };
    expect(await restriccion(prestar({ estado, fechas }))).toBe(
      propias[falta] ?? "prestamo_estado_coherente",
    );
  });

  it.each([
    ...VIVOS,
    "devuelto",
  ] as const)("%s se rechaza con motivo de cancelación", async (estado) => {
    const fechas = {
      ...FECHAS[estado],
      motivoCancelacion: "persona" as const,
    };
    expect(await restriccion(prestar({ estado, fechas }))).toBe(
      "prestamo_cancelado_con_motivo",
    );
  });

  it.each(VIVOS)("%s se rechaza con cerradoEn", async (estado) => {
    const fechas = { ...FECHAS[estado], cerradoEn: AHORA };
    expect(await restriccion(prestar({ estado, fechas }))).toBe(
      "prestamo_estado_coherente",
    );
  });
});

describe("préstamos: vivo si y solo si tiene un ítem vivo", () => {
  const DEL_PRESTAMO = "prestamo_vivo_coherente";
  const DEL_ITEM = "prestamo_item_vivo_coherente";

  it.each(VIVOS)("%s se rechaza sin ítems vivos", async (estado) => {
    expect(await restriccion(prestar({ estado, ejemplares: [] }))).toBe(
      DEL_PRESTAMO,
    );
    expect(await restriccion(prestar({ estado, vivo: false }))).toBe(
      DEL_PRESTAMO,
    );
  });

  it.each([
    "devuelto",
    "cancelado",
  ] as const)("%s se rechaza con un ítem vivo", async (estado) => {
    expect(await restriccion(prestar({ estado, vivo: true }))).toBe(
      DEL_PRESTAMO,
    );
  });

  it("cancelar exige cerrar el ítem en la misma transacción, en cualquier orden", async () => {
    const p = await prestar({ estado: "pre_prestamo" });
    expect(
      await restriccion(
        db.transaction((tx) => cerrarPrestamo(tx, p.id, "cancelado")),
      ),
    ).toBe(DEL_PRESTAMO);
    await db.transaction(async (tx) => {
      await cerrarPrestamo(tx, p.id, "cancelado");
      await cerrarItem(tx, p.items[0]);
    });
    // Ya cancelado, su ítem no puede volver a estar vivo.
    expect(
      await restriccion(
        db
          .update(prestamoItem)
          .set({ vivo: true, devueltoEn: null })
          .where(eq(prestamoItem.id, p.items[0])),
      ),
    ).toBe(DEL_ITEM);
  });

  it("permite la devolución parcial, y la última exige cerrar el préstamo", async () => {
    const p = await prestar({
      ejemplares: [await nuevoEjemplar(), await nuevoEjemplar()],
    });
    const [primero, ultimo] = p.items;
    await db.transaction((tx) => cerrarItem(tx, primero));
    expect(
      await restriccion(db.transaction((tx) => cerrarItem(tx, ultimo))),
    ).toBe(DEL_ITEM);
    await db.transaction(async (tx) => {
      await cerrarItem(tx, ultimo);
      await cerrarPrestamo(tx, p.id);
    });
  });

  it("no deja quitar ni mover el único ítem vivo, pero sí eliminar el préstamo entero", async () => {
    const [p, q] = [await prestar(), await prestar()];
    const suItem = eq(prestamoItem.id, p.items[0]);
    expect(await restriccion(db.delete(prestamoItem).where(suItem))).toBe(
      DEL_ITEM,
    );
    expect(
      await restriccion(
        db.update(prestamoItem).set({ prestamoId: q.id }).where(suItem),
      ),
    ).toBe(DEL_ITEM);
    await db.delete(prestamo).where(eq(prestamo.id, p.id));
    expect(await db.$count(prestamoItem, suItem)).toBe(0);
  });

  it("dos devoluciones a la vez no dejan el préstamo vivo sin ítems", async () => {
    const p = await prestar({
      ejemplares: [await nuevoEjemplar(), await nuevoEjemplar()],
    });
    const devolver = (item: string) => () =>
      restriccion(db.transaction((tx) => cerrarItem(tx, item)));
    const r = await aLaVez(
      sql`select 1 from prestamo where id = ${p.id} for update`,
      devolver(p.items[0]),
      devolver(p.items[1]),
    );
    expect(r).toContain(null);
    expect(r).toContain(DEL_ITEM);
    expect(
      await db.$count(
        prestamoItem,
        and(eq(prestamoItem.prestamoId, p.id), eq(prestamoItem.vivo, true)),
      ),
    ).toBe(1);
  });
});
