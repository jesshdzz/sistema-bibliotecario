import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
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
import { actualizarEjemplar, darDeBajaEjemplar } from "@/lib/catalogo";
import {
  agregarNoHabiles,
  editarNoHabiles,
  guardarParametros,
  quitarNoHabiles,
} from "@/lib/configuracion";
import { getParametros } from "@/lib/parametros";
import {
  buscarPrestado,
  contarPorEstado,
  credencialPendiente,
  devolver,
  ejemplaresPorRevisar,
  entregar,
  estadoVisible,
  listarPrestamos,
  marcarCredencialEntregada,
  preverEntregas,
} from "@/lib/prestamos";
import { sugerirLibros, sugerirPersonas } from "@/lib/sugerencias";
import {
  buscarUsuarios,
  personaPorMatricula,
  type TipoUsuario,
} from "@/lib/usuarios";
import { aLaVez } from "./ayudas";

const {
  bitacora,
  categoria,
  diaNoHabil,
  ejemplar,
  parametro,
  prestamo,
  prestamoItem,
  titulo,
  user,
} = schema;

const mx = (t: string) => new Date(`${t}:00-06:00`);
/** Martes 15 de diciembre de 2026, a las 10:00. */
const MARTES = mx("2026-12-15T10:00");
const MIERCOLES = mx("2026-12-16T10:00");
const JUEVES = mx("2026-12-17T10:00");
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

async function persona(tipoUsuario: TipoUsuario = "alumno") {
  const id = `u${++n}`;
  await db.insert(user).values({
    id,
    name: id,
    email: `${id}@example.com`,
    tipoUsuario,
    ...(tipoUsuario === "alumno" && { carrera: "ICO", semestre: 7 }),
  });
  return id;
}

async function libro(nombre = "Libros y revistas") {
  const [cat] = await db
    .select({ id: categoria.id })
    .from(categoria)
    .where(eq(categoria.nombre, nombre));
  const [t] = await db
    .insert(titulo)
    .values({ titulo: "Prueba", categoriaId: cat.id })
    .returning();
  const [e] = await db
    .insert(ejemplar)
    .values({ tituloId: t.id, numeroUtm: String(++n) })
    .returning();
  return { id: e.id, utm: e.numeroUtm };
}

type Entrega = Parameters<typeof entregar>[0];
const prestar = async (cambios: Partial<Entrega> = {}) =>
  entregar({
    personaId: cambios.personaId ?? (await persona()),
    modalidad: "domicilio",
    ejemplares: cambios.ejemplares ?? [(await libro()).id],
    credencialRetenida: false,
    usuarioId: personal,
    ...cambios,
  });

/** El folio de una entrega que debe aceptarse. */
async function folioDe(resultado: ReturnType<typeof entregar>) {
  const r = await resultado;
  if ("errores" in r) throw new Error(JSON.stringify(r.errores));
  return r.folio;
}

async function ver(folio: number) {
  const [p] = await db.select().from(prestamo).where(eq(prestamo.folio, folio));
  const items = await db
    .select({
      id: prestamoItem.id,
      ejemplarId: prestamoItem.ejemplarId,
      vivo: prestamoItem.vivo,
      devueltoEn: prestamoItem.devueltoEn,
      condicion: prestamoItem.condicionDevolucion,
      nota: prestamoItem.notaDevolucion,
      estado: ejemplar.estado,
      utm: ejemplar.numeroUtm,
    })
    .from(prestamoItem)
    .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
    .where(eq(prestamoItem.prestamoId, p.id))
    .orderBy(sql`${ejemplar.numeroUtm}::int`);
  return { ...p, items };
}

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

const estadoDe = async (id: string) =>
  (await db.select().from(ejemplar).where(eq(ejemplar.id, id)))[0].estado;

const configurar = (cambios: Parameters<typeof guardarParametros>[0]) =>
  guardarParametros(cambios, personal);

/** De lunes a viernes de 07:00 a 20:00, salvo un día con otras horas o cerrado. */
const horario = (dia: number, desde?: string, fin = "18:00") => {
  const normal = {
    desde: "07:00",
    fin: "20:00",
    modalidades: ["domicilio", "sala", "fotocopia"],
  };
  return [
    { ...normal, dias: [1, 2, 3, 4, 5].filter((d) => d !== dia) },
    ...(desde ? [{ ...normal, dias: [dia], desde, fin }] : []),
  ];
};

describe("entregar", () => {
  it.each([
    ["domicilio", "prestado", MIERCOLES],
    ["sala", "en_sala", mx("2026-12-15T12:00")],
    ["fotocopia", "en_sala", mx("2026-12-15T12:00")],
  ] as const)("%s: los ejemplares quedan %s", async (modalidad, estado, venceEn) => {
    const personaId = await persona();
    const [a, b] = [await libro(), await libro()];
    const folio = await folioDe(
      prestar({ personaId, modalidad, ejemplares: [a.id, b.id] }),
    );
    const p = await ver(folio);
    expect(p).toMatchObject({
      usuarioId: personaId,
      modalidad,
      estado: "activo",
      activadoEn: MARTES,
      venceEn,
      atendidoPor: personal,
      credencialRetenida: false,
      cerradoEn: null,
      // Cambian con los años: se guardan los de hoy.
      tipoUsuario: "alumno",
      carrera: "ICO",
      semestre: 7,
    });
    expect(p.items).toEqual(
      [a, b].map((l) => ({
        id: expect.any(String),
        ejemplarId: l.id,
        utm: l.utm,
        vivo: true,
        devueltoEn: null,
        condicion: null,
        nota: null,
        estado,
      })),
    );
    expect(await anotado(p.id)).toEqual([
      {
        accion: "entregar",
        usuarioId: personal,
        antes: null,
        despues: expect.objectContaining({
          folio,
          venceEn: venceEn.toISOString(),
          ejemplares: expect.arrayContaining([a.id, b.id]),
          tipoUsuario: "alumno",
          carrera: "ICO",
          semestre: 7,
        }),
      },
    ]);
  });

  it("a un profesor le vence al cierre de la fecha señalada", async () => {
    const r = await prestar({
      personaId: await persona("profesor"),
      fechaSenalada: "2026-12-23",
    });
    expect(r).toEqual({ folio: 1, venceEn: mx("2026-12-23T20:00") });
  });

  it("la misma copia repetida cuenta una vez", async () => {
    const { id } = await libro();
    const folio = await folioDe(prestar({ ejemplares: [id, id] }));
    expect((await ver(folio)).items).toHaveLength(1);
  });

  describe("rechaza sin guardar nada", () => {
    async function rechazo(cambios: Partial<Entrega>, mensaje: string) {
      const antes = await db.$count(prestamo);
      const anotadas = await db.$count(bitacora);
      expect(await prestar(cambios)).toEqual({ errores: { form: mensaje } });
      expect(await db.$count(prestamo)).toBe(antes);
      expect(await db.$count(bitacora)).toBe(anotadas);
    }

    it("una cuenta que no existe", () =>
      rechazo({ personaId: "nadie" }, "La cuenta no existe."));

    it("a quien ya tiene un préstamo, aunque sea en sala", async () => {
      const personaId = await persona();
      await folioDe(prestar({ personaId, modalidad: "sala" }));
      const { id } = await libro();
      await rechazo(
        { personaId, ejemplares: [id] },
        "Ya tiene un préstamo sin devolver: folio 1.",
      );
      expect(await estadoDe(id)).toBe("disponible");
    });

    it("una modalidad que su tipo no permite, aunque haya declarado otro", async () => {
      const personaId = await persona("publico");
      await db
        .update(user)
        .set({ tipoSolicitado: "alumno" })
        .where(eq(user.id, personaId));
      await rechazo(
        { personaId },
        "Una cuenta de tipo Público no puede pedir a domicilio.",
      );
      expect(await prestar({ personaId, modalidad: "sala" })).toHaveProperty(
        "folio",
      );
    });

    it("ningún libro, o más del máximo", async () => {
      await rechazo({ ejemplares: [] }, "Agrega al menos un libro.");
      const ids: string[] = [];
      for (let i = 0; i < 4; i++) ids.push((await libro()).id);
      await rechazo({ ejemplares: ids }, "Puede llevar 3 libros como máximo.");
      expect(await configurar({ "prestamo.max_libros": () => 1 })).toEqual({
        movidos: 0,
        canceladas: 0,
      });
      const antes = await db.$count(prestamo);
      expect(await prestar({ ejemplares: ids.slice(0, 2) })).toEqual({
        errores: { form: "Puede llevar 1 libro como máximo." },
      });
      expect(await db.$count(prestamo)).toBe(antes);
    });

    it("un ejemplar que no está disponible, y deja libre el otro", async () => {
      const [bien, mal] = [await libro(), await libro()];
      await db
        .update(ejemplar)
        .set({ estado: "no_disponible" })
        .where(eq(ejemplar.id, mal.id));
      await rechazo(
        { ejemplares: [bien.id, mal.id] },
        `El ${mal.utm} está en reparación o revisión.`,
      );
      expect(await estadoDe(bien.id)).toBe("disponible");
    });

    it("un ejemplar que ya no existe", () =>
      rechazo(
        { ejemplares: [randomUUID()] },
        "Uno de los libros ya no existe. Vuelve a escanearlos.",
      ));

    it("un libro de Consulta a domicilio, pero no en sala ni para fotocopiar", async () => {
      const { id, utm } = await libro("Consulta");
      await rechazo(
        { ejemplares: [id] },
        `El ${utm} es de Consulta: no sale a domicilio.`,
      );
      expect(
        await prestar({ ejemplares: [id], modalidad: "fotocopia" }),
      ).toHaveProperty("folio");
    });

    it("fuera del horario, en día no hábil o sin fecha para un profesor", async () => {
      await rechazo(
        { personaId: await persona("profesor") },
        "Indica la fecha de devolución.",
      );
      alReloj(mx("2026-12-15T20:00"));
      await rechazo({}, "Fuera del horario de entrega.");
      alReloj(MARTES);
      await db
        .insert(diaNoHabil)
        .values({ fecha: "2026-12-15", motivo: "Paro" });
      await rechazo({}, "Fuera del horario de entrega.");
    });
  });

  describe("dos operaciones a la vez", () => {
    it("el mismo ejemplar a dos personas: solo una se lo lleva", async () => {
      const { id, utm } = await libro();
      const [ana, luis] = [await persona(), await persona()];
      const r = await aLaVez(
        sql`select 1 from ejemplar where id = ${id} for update`,
        () => prestar({ personaId: ana, ejemplares: [id] }),
        () => prestar({ personaId: luis, ejemplares: [id] }),
      );
      expect(r).toContainEqual({ folio: 1, venceEn: MIERCOLES });
      expect(r).toContainEqual({
        errores: { form: `El ${utm} está en préstamo.` },
      });
    });

    it("dos entregas a la misma persona: solo entra una", async () => {
      const personaId = await persona();
      const [a, b] = [await libro(), await libro()];
      const r = await aLaVez(
        sql`select 1 from "user" where id = ${personaId} for update`,
        () => prestar({ personaId, ejemplares: [a.id] }),
        () => prestar({ personaId, ejemplares: [b.id] }),
      );
      expect(r).toContainEqual({ folio: 1, venceEn: MIERCOLES });
      expect(r).toContainEqual({
        errores: { form: "Ya tiene un préstamo sin devolver: folio 1." },
      });
    });

    it("la entrega y la baja del mismo ejemplar: solo una", async () => {
      const { id } = await libro();
      const personaId = await persona();
      const [entrega, baja] = await aLaVez(
        sql`select 1 from ejemplar where id = ${id} for update`,
        () => prestar({ personaId, ejemplares: [id] }),
        () => darDeBajaEjemplar({ id, motivo: "Roto", usuarioId: personal }),
      );
      expect("errores" in entrega).toBe(!("errores" in baja));
      expect(await estadoDe(id)).toBe(
        "errores" in entrega ? "baja" : "prestado",
      );
    });

    it("si a la vez se marca no hábil el día en que vencería, no vence ese día", async () => {
      const personaId = await persona();
      const { id } = await libro();
      const [entrega] = await aLaVez(
        sql`select pg_advisory_xact_lock(hashtext('configuracion'))`,
        () => prestar({ personaId, ejemplares: [id] }),
        () =>
          agregarNoHabiles({
            entrada: { del: "2026-12-16", tipo: "festivo" },
            usuarioId: personal,
          }),
      );
      expect(entrega).toHaveProperty("folio");
      expect((await ver(1)).venceEn).toEqual(JUEVES);
    });

    it("dos ventanillas no se esperan entre sí", async () => {
      const [ana, a, b] = [await persona(), await libro(), await libro()];
      const luis = await persona();
      await db.transaction(async (tx) => {
        // Una entrega detenida a la mitad: tiene el candado compartido de la configuración.
        await tx.execute(
          sql`select pg_advisory_xact_lock_shared(hashtext('configuracion'))`,
        );
        await tx.execute(
          sql`select 1 from "user" where id = ${ana} for no key update`,
        );
        await tx.execute(
          sql`select 1 from ejemplar where id = ${a.id} for no key update`,
        );
        expect(
          await prestar({ personaId: luis, ejemplares: [b.id] }),
        ).toHaveProperty("folio");
      });
    });

    it.each([
      ["persona", "Ya tiene un préstamo sin devolver."],
      [
        "ejemplar",
        "Uno de los libros se acaba de prestar. Vuelve a escanearlo.",
      ],
    ])("si la base rechaza por %s repetida, el mensaje se entiende", async (que, mensaje) => {
      const [ana, luis] = [await persona(), await persona()];
      const [a, b] = [await libro(), await libro()];
      // Un préstamo que se guarda sin pasar por el servicio: solo lo detiene el índice.
      const [r] = await db.transaction(async (tx) => {
        const [p] = await tx
          .insert(prestamo)
          .values({
            usuarioId: que === "persona" ? ana : luis,
            modalidad: "sala",
            estado: "activo",
            activadoEn: MARTES,
            venceEn: MARTES,
            tipoUsuario: "alumno",
          })
          .returning();
        await tx.insert(prestamoItem).values({
          prestamoId: p.id,
          ejemplarId: que === "persona" ? b.id : a.id,
        });
        const espera = prestar({ personaId: ana, ejemplares: [a.id] });
        await vi.waitFor(async () => {
          const { rows } = await db.execute(
            sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
          );
          expect(rows).toHaveLength(1);
        });
        return [espera];
      });
      expect(await r).toEqual({ errores: { form: mensaje } });
    });
  });
});

describe("devolver", () => {
  type Devolucion = Parameters<typeof devolver>[0];
  const bueno = (id: string) => ({ id, condicion: "bueno" as const });
  const recibir = (
    prestamoId: string,
    items: Devolucion["items"],
    credencialEntregada = false,
  ) =>
    devolver({ prestamoId, items, credencialEntregada, usuarioId: personal });

  async function conLibros(cuantos: number, cambios: Partial<Entrega> = {}) {
    const ids: string[] = [];
    for (let i = 0; i < cuantos; i++) ids.push((await libro()).id);
    return ver(await folioDe(prestar({ ejemplares: ids, ...cambios })));
  }

  it("todos: cierra el préstamo y libera los ejemplares, a cualquier hora", async () => {
    const p = await conLibros(2);
    const domingo = mx("2026-12-20T23:00");
    alReloj(domingo);
    expect(
      await recibir(
        p.id,
        p.items.map((i) => bueno(i.id)),
      ),
    ).toEqual({
      folio: 1,
      quedan: 0,
    });
    const despues = await ver(1);
    expect(despues).toMatchObject({
      estado: "devuelto",
      cerradoEn: domingo,
      venceEn: MIERCOLES,
    });
    for (const i of despues.items)
      expect(i).toMatchObject({
        vivo: false,
        devueltoEn: domingo,
        condicion: "bueno",
        nota: null,
        estado: "disponible",
      });
    expect((await anotado(p.id))[1]).toMatchObject({
      accion: "devolver",
      usuarioId: personal,
      antes: { estado: "activo" },
      despues: {
        estado: "devuelto",
        items: p.items.map((i) => bueno(i.id)),
      },
    });
  });

  it("una parte: sigue activo con la misma fecha, y el último lo cierra", async () => {
    const p = await conLibros(2);
    const [a, b] = p.items;
    expect(await recibir(p.id, [bueno(a.id)])).toEqual({ folio: 1, quedan: 1 });
    const parcial = await ver(1);
    expect(parcial).toMatchObject({
      estado: "activo",
      venceEn: MIERCOLES,
      cerradoEn: null,
    });
    expect(parcial.items.map((i) => [i.vivo, i.estado])).toEqual([
      [false, "disponible"],
      [true, "prestado"],
    ]);
    // Lo devuelto ya se le puede prestar a otra persona.
    expect(await prestar({ ejemplares: [a.ejemplarId] })).toHaveProperty(
      "folio",
    );
    expect(await recibir(p.id, [bueno(b.id)])).toEqual({ folio: 1, quedan: 0 });
    expect((await ver(1)).estado).toBe("devuelto");
  });

  it("con daño exige la nota y el ejemplar queda por revisar", async () => {
    const p = await conLibros(2);
    const [a, b] = p.items;
    const danado = (nota?: string) => ({
      id: a.id,
      condicion: "danado" as const,
      nota,
    });
    const campo = `items.${a.id}.nota`;
    for (const nota of [undefined, "   "])
      expect(await recibir(p.id, [danado(nota), bueno(b.id)])).toEqual({
        errores: { [campo]: "Escribe qué daño tiene." },
      });
    expect(await recibir(p.id, [danado("x".repeat(501))])).toEqual({
      errores: { [campo]: "Usa 500 caracteres como máximo." },
    });
    expect((await ver(1)).items.every((i) => i.vivo)).toBe(true);

    await recibir(p.id, [danado(" Sin pasta "), bueno(b.id)]);
    const [mal, bien] = (await ver(1)).items;
    expect(mal).toMatchObject({
      condicion: "danado",
      nota: "Sin pasta",
      estado: "no_disponible",
    });
    expect(bien.estado).toBe("disponible");
  });

  it("si un libro ya se devolvió, no guarda ninguno", async () => {
    const p = await conLibros(2);
    const [a, b] = p.items;
    await recibir(p.id, [bueno(a.id)]);
    expect(await recibir(p.id, [bueno(a.id), bueno(b.id)])).toEqual({
      errores: {
        form: `Alguien más ya registró la devolución del ${a.utm}. Revisa la lista.`,
      },
    });
    expect(await ver(1)).toMatchObject({ estado: "activo" });
    expect(await anotado(p.id)).toHaveLength(2);
  });

  it("rechaza un préstamo que no existe, ningún libro y libros de otro préstamo", async () => {
    const [p, otro] = [await conLibros(1), await conLibros(1)];
    const error = (form: string) => ({ errores: { form } });
    expect(await recibir(randomUUID(), [bueno(p.items[0].id)])).toEqual(
      error("El préstamo no existe."),
    );
    expect(await recibir(p.id, [])).toEqual(error("Marca al menos un libro."));
    expect(await recibir(p.id, [bueno(otro.items[0].id)])).toEqual(
      error("Uno de los libros no es de este préstamo."),
    );
  });

  it("no devuelve un apartado: esa transición no se permite", async () => {
    const { id: ejemplarId } = await libro();
    const [p, item] = await db.transaction(async (tx) => {
      const [p] = await tx
        .insert(prestamo)
        .values({
          usuarioId: personal,
          modalidad: "sala",
          limiteRecogida: MARTES,
        })
        .returning();
      const [i] = await tx
        .insert(prestamoItem)
        .values({ prestamoId: p.id, ejemplarId })
        .returning();
      return [p, i];
    });
    expect(await recibir(p.id, [bueno(item.id)])).toEqual({
      errores: { form: "El préstamo 1 no está activo." },
    });
    expect((await ver(1)).estado).toBe("pre_prestamo");
  });

  it("dos devoluciones parciales a la vez cierran el préstamo", async () => {
    const p = await conLibros(2);
    const [a, b] = p.items;
    const r = await aLaVez(
      sql`select 1 from prestamo where id = ${p.id} for update`,
      () => recibir(p.id, [bueno(a.id)]),
      () => recibir(p.id, [bueno(b.id)]),
    );
    expect(r).toContainEqual({ folio: 1, quedan: 1 });
    expect(r).toContainEqual({ folio: 1, quedan: 0 });
    expect((await ver(1)).estado).toBe("devuelto");
  });

  describe("credencial", () => {
    const retenida = async (folio: number) =>
      (await ver(folio)).credencialRetenida;
    const marcar = (prestamoId: string) =>
      marcarCredencialEntregada({ prestamoId, usuarioId: personal });
    const NO_PENDIENTE = {
      errores: { form: "Esa credencial ya no está pendiente." },
    };

    it("se entrega al cerrar, no en una devolución parcial", async () => {
      const p = await conLibros(2, { credencialRetenida: true });
      const [a, b] = p.items;
      expect(p.credencialRetenida).toBe(true);
      await recibir(p.id, [bueno(a.id)], true);
      expect(await retenida(1)).toBe(true);
      await recibir(p.id, [bueno(b.id)], true);
      expect(await retenida(1)).toBe(false);
      expect(await marcar(p.id)).toEqual(NO_PENDIENTE);
    });

    it("si no se entregó al cerrar, queda pendiente y se marca después", async () => {
      const p = await conLibros(1, { credencialRetenida: true });
      // Con el préstamo vivo no está pendiente: la biblioteca la guarda.
      expect(await marcar(p.id)).toEqual(NO_PENDIENTE);
      await recibir(p.id, [bueno(p.items[0].id)]);
      expect(await retenida(1)).toBe(true);
      expect(await marcar(p.id)).toEqual({ folio: 1 });
      expect(await retenida(1)).toBe(false);
      expect((await anotado(p.id)).at(-1)).toEqual({
        accion: "credencial",
        usuarioId: personal,
        antes: { credencialRetenida: true },
        despues: { credencialRetenida: false },
      });
      expect(await marcar(p.id)).toEqual(NO_PENDIENTE);
      expect(await marcar(randomUUID())).toEqual(NO_PENDIENTE);
    });

    it("la pendiente pasa al préstamo nuevo solo si se vuelve a marcar", async () => {
      const personaId = await persona();
      const p = await conLibros(1, { personaId, credencialRetenida: true });
      await recibir(p.id, [bueno(p.items[0].id)]);

      const q = await conLibros(1, { personaId });
      expect([await retenida(1), await retenida(2)]).toEqual([true, false]);
      await recibir(q.id, [bueno(q.items[0].id)]);

      const r = await conLibros(1, { personaId, credencialRetenida: true });
      expect([await retenida(1), await retenida(3)]).toEqual([false, true]);
      expect((await anotado(p.id)).at(-1)).toMatchObject({
        accion: "credencial",
        despues: { credencialRetenida: false, pasaA: r.folio },
      });
    });
  });
});

/** Guarda un préstamo con la fecha que haga falta, sin pasar por el servicio. */
async function guardado({
  venceEn,
  tipo = "alumno",
  modalidad = "domicilio",
  devuelto = false,
}: {
  venceEn: Date;
  tipo?: TipoUsuario;
  modalidad?: Modalidad;
  devuelto?: boolean;
}) {
  const [usuarioId, { id: ejemplarId }] = [await persona(tipo), await libro()];
  return db.transaction(async (tx) => {
    const [p] = await tx
      .insert(prestamo)
      .values({
        usuarioId,
        modalidad,
        estado: devuelto ? "devuelto" : "activo",
        activadoEn: MARTES,
        venceEn,
        tipoUsuario: tipo,
        cerradoEn: devuelto ? MARTES : null,
      })
      .returning();
    await tx
      .insert(prestamoItem)
      .values({ prestamoId: p.id, ejemplarId, vivo: !devuelto });
    return p;
  });
}

describe("vencido", () => {
  it("no se puede guardar", async () => {
    const p = await guardado({ venceEn: MIERCOLES });
    const error = await db
      .update(prestamo)
      .set({ estado: "vencido" })
      .where(eq(prestamo.id, p.id))
      .then(
        () => undefined,
        (e) => e.cause,
      );
    expect(error).toMatchObject({
      constraint: "prestamo_vencido_no_se_guarda",
    });
  });

  it("es un activo con la fecha pasada, en las filas, los filtros y los conteos", async () => {
    const tarde = await guardado({ venceEn: PASADO });
    const enPlazo = await guardado({ venceEn: FUTURO });
    await guardado({ venceEn: PASADO, devuelto: true });
    expect(
      await db
        .select({ estado: estadoVisible(), n: sql<number>`count(*)::int` })
        .from(prestamo)
        .groupBy(estadoVisible())
        .orderBy(estadoVisible()),
    ).toEqual([
      { estado: "activo", n: 1 },
      { estado: "vencido", n: 1 },
      { estado: "devuelto", n: 1 },
    ]);
    const con = (estado: string) =>
      db
        .select({ id: prestamo.id })
        .from(prestamo)
        .where(sql`${estadoVisible()} = ${estado}`);
    expect(await con("vencido")).toEqual([{ id: tarde.id }]);
    expect(await con("activo")).toEqual([{ id: enPlazo.id }]);
  });
});

// La base usa su propio reloj, no el de la prueba.
const PASADO = mx("2020-01-01T10:00");
const FUTURO = mx("2100-01-01T10:00");

describe("leer préstamos", () => {
  const folios = async (filtros: Parameters<typeof listarPrestamos>[0] = {}) =>
    (await listarPrestamos(filtros)).filas.map((p) => p.folio);

  it("trae a la persona, sus libros y cuáles ya devolvió", async () => {
    const personaId = await persona();
    await db
      .update(user)
      .set({ name: "Ana Ruiz", matricula: "2022020011" })
      .where(eq(user.id, personaId));
    const [a, b] = [await libro(), await libro()];
    const folio = await folioDe(
      prestar({
        personaId,
        ejemplares: [a.id, b.id],
        credencialRetenida: true,
      }),
    );
    const p = await ver(folio);
    const [uno, otro] = p.items;
    await devolver({
      prestamoId: p.id,
      items: [{ id: uno.id, condicion: "bueno" }],
      credencialEntregada: false,
      usuarioId: personal,
    });
    expect(await listarPrestamos({ folio })).toEqual({
      total: 1,
      filas: [
        {
          id: p.id,
          folio,
          usuario: {
            id: personaId,
            nombre: "Ana Ruiz",
            matricula: "2022020011",
          },
          modalidad: "domicilio",
          estado: "vencido",
          limiteRecogida: undefined,
          motivo: undefined,
          venceEn: MIERCOLES.toISOString(),
          devueltoEn: undefined,
          credencialRetenida: true,
          titulos: [
            {
              id: uno.id,
              titulo: "Prueba",
              codigoBarras: a.utm,
              devueltoEn: MARTES.toISOString(),
            },
            {
              id: otro.id,
              titulo: "Prueba",
              codigoBarras: b.utm,
              devueltoEn: undefined,
            },
          ],
        },
      ],
    });
  });

  it("filtra y cuenta por el estado que se ve, no por el guardado", async () => {
    await guardado({ venceEn: PASADO });
    await guardado({ venceEn: FUTURO });
    await guardado({ venceEn: PASADO, devuelto: true });
    await guardado({ venceEn: mx("2019-01-01T10:00") });
    expect(await folios({ estados: ["vencido"] })).toEqual([4, 1]);
    expect(await folios({ estados: ["activo"] })).toEqual([2]);
    expect(await folios({ estados: ["activo", "vencido"] })).toEqual([4, 2, 1]);
    expect(await folios()).toEqual([4, 3, 2, 1]);
    expect(
      await folios({ estados: ["activo", "vencido"], orden: "vence" }),
    ).toEqual([4, 1, 2]);
    expect(await contarPorEstado()).toEqual({
      pre_prestamo: 0,
      activo: 1,
      vencido: 2,
      devuelto: 1,
      cancelado: 0,
    });
  });

  it("busca por folio exacto, nombre sin acentos ni orden, matrícula o número de trabajador", async () => {
    const p = await guardado({ venceEn: FUTURO });
    await db
      .update(user)
      .set({ name: "Ana Ruíz", matricula: "2022020011" })
      .where(eq(user.id, p.usuarioId));
    const q = await guardado({ venceEn: PASADO, tipo: "profesor" });
    await db
      .update(user)
      .set({ name: "Luis 100%", numeroTrabajador: "3141" })
      .where(eq(user.id, q.usuarioId));
    for (const [texto, esperado] of [
      ["1", [1]],
      [" 2 ", [2]],
      ["ruiz", [1]],
      ["RUIZ  aná", [1]],
      ["ruiz luis", []],
      ["2022020011", [1]],
      ["3141", [2]],
      ["100%", [2]],
      ["_", []],
      ["\0", [2, 1]],
    ] as const)
      expect(await folios({ q: texto }), texto).toEqual(esperado);
    expect(await contarPorEstado("ruiz ana")).toMatchObject({
      activo: 1,
      vencido: 0,
    });
  });

  it("de una sola persona, y por páginas", async () => {
    const p = await guardado({ venceEn: FUTURO });
    for (let i = 0; i < 3; i++) await guardado({ venceEn: FUTURO });
    expect(await folios({ usuarioId: p.usuarioId })).toEqual([1]);
    expect(await listarPrestamos({ porPagina: 3, pagina: 2 })).toMatchObject({
      total: 4,
      filas: [{ folio: 1 }],
    });
  });

  it("la lista de usuarios trae el préstamo vigente, y no el devuelto", async () => {
    const [a, b] = [
      await guardado({ venceEn: PASADO }),
      await guardado({ venceEn: PASADO, devuelto: true }),
    ];
    const { filas } = await buscarUsuarios({ pendientes: false, pagina: 1 });
    const de = (id: string) => filas.find((u) => u.id === id)?.prestamo;
    expect(filas).toHaveLength(3);
    expect(de(a.usuarioId)).toEqual({ folio: 1, estado: "vencido" });
    expect(de(b.usuarioId)).toBeNull();
  });
});

it("al buscar un número, quien tiene justo ese va primero", async () => {
  const [ana, luis] = [await persona(), await persona("profesor")];
  await db
    .update(user)
    .set({ name: "Ana", matricula: "2022011099" })
    .where(eq(user.id, ana));
  await db
    .update(user)
    .set({ name: "Luis", numeroTrabajador: "110" })
    .where(eq(user.id, luis));
  const { filas } = await buscarUsuarios({
    q: "110",
    pendientes: false,
    pagina: 1,
  });
  expect(filas.map((u) => u.nombre)).toEqual(["Luis", "Ana"]);
});

it("una credencial escaneada en el campo de libros dice de quién es", async () => {
  const id = await persona();
  await db
    .update(user)
    .set({ name: "Ana", matricula: "2022020011" })
    .where(eq(user.id, id));
  expect(await personaPorMatricula("2022020011")).toEqual({
    id,
    nombre: "Ana",
  });
  expect(await personaPorMatricula("202202001")).toBeUndefined();
});

describe("sugerencias al escribir", () => {
  const cuenta = (id: string, datos: Partial<typeof user.$inferInsert>) =>
    db.insert(user).values({
      id,
      name: id,
      email: `${id}@example.com`,
      tipoUsuario: "alumno",
      tipoSolicitado: "alumno",
      carrera: "ICO",
      semestre: 7,
      ...datos,
    });
  const nombres = async (q: string) =>
    (await sugerirPersonas(q)).personas.map((p) => p.id);

  it("personas: sin acentos, en cualquier orden y con lo que las distingue", async () => {
    await cuenta("a1", { name: "Ana Pérez Cruz", matricula: "2022020011" });
    await cuenta("a2", {
      name: "Ana Pérez Cruz",
      matricula: "2024010207",
      carrera: "IA",
      semestre: 3,
    });
    await cuenta("luis", { name: "Luis Soto", matricula: "2023030042" });
    expect(await sugerirPersonas("perez ana")).toEqual({
      total: 2,
      unica: undefined,
      solicitudes: [],
      cancelada: false,
      personas: [
        {
          id: "a1",
          nombre: "Ana Pérez Cruz",
          correo: "a1@example.com",
          numero: "2022020011",
          detalle: "Alumno · Ingeniería en Computación · 7.º semestre",
          aviso: undefined,
        },
        expect.objectContaining({
          id: "a2",
          numero: "2024010207",
          detalle: "Alumno · Ingeniería en Alimentos · 3.º semestre",
        }),
      ],
    });
    expect(await nombres("ana%")).toEqual([]);
    expect(await sugerirPersonas("nadie")).toEqual({
      total: 0,
      unica: undefined,
      solicitudes: [],
      cancelada: false,
      personas: [],
    });
  });

  it("personas: es única si solo hay una o si una tiene justo ese número", async () => {
    await cuenta("ana", { name: "Ana", matricula: "2022011099" });
    await cuenta("luis", {
      name: "Luis",
      tipoUsuario: "profesor",
      tipoSolicitado: "profesor",
      numeroTrabajador: "110",
    });
    expect(await sugerirPersonas("ana")).toMatchObject({ unica: "ana" });
    expect(await sugerirPersonas("110")).toMatchObject({
      total: 2,
      unica: "luis",
    });
    // El QR trae más que la matrícula.
    expect(await sugerirPersonas("2022011099|ICO|7|ACTIVO")).toMatchObject({
      unica: "ana",
    });
  });

  it("personas: avisa quién ya tiene un préstamo y quién está sin validar", async () => {
    await cuenta("debe", { name: "Hugo Uno" });
    await cuenta("eva", { name: "Hugo Dos", tipoUsuario: "publico" });
    await folioDe(prestar({ personaId: "debe", modalidad: "sala" }));
    const { personas } = await sugerirPersonas("hugo");
    expect(personas.map((p) => [p.id, p.aviso?.texto])).toEqual([
      ["eva", "Sin validar"],
      ["debe", "Ya tiene un préstamo"],
    ]);
  });

  it("personas: un número incompleto no elige a nadie; si es de un libro, lo dice", async () => {
    await cuenta("ana", { name: "Ana", matricula: "2022020011" });
    expect(await sugerirPersonas("20220")).toMatchObject({
      total: 1,
      unica: undefined,
      libro: undefined,
    });
    const { id } = await libro();
    await db
      .update(ejemplar)
      .set({ numeroUtm: "20220" })
      .where(eq(ejemplar.id, id));
    expect(await sugerirPersonas("20220")).toMatchObject({
      total: 1,
      unica: undefined,
      libro: "Prueba",
    });
  });

  async function obra(nombre: string, autor: string, ...utms: string[]) {
    const l = await libro();
    const [e] = await db.select().from(ejemplar).where(eq(ejemplar.id, l.id));
    await db
      .update(titulo)
      .set({
        titulo: nombre,
        autorPrincipal: autor,
        clasificacionLcc: "QA184 G76",
      })
      .where(eq(titulo.id, e.tituloId));
    await db.delete(ejemplar).where(eq(ejemplar.id, l.id));
    await db
      .insert(ejemplar)
      .values(utms.map((numeroUtm) => ({ tituloId: e.tituloId, numeroUtm })));
    return e.tituloId;
  }

  it("libros: por título o autor, con cada ejemplar y por qué no se presta", async () => {
    const id = await obra("Álgebra lineal", "Grossman", "5201", "14117", "900");
    await obra("Rayuela", "Cortázar", "4108");
    await db
      .update(ejemplar)
      .set({ estado: "prestado" })
      .where(eq(ejemplar.numeroUtm, "14117"));
    const esperado = {
      hayMas: false,
      titulos: [
        {
          id,
          titulo: "Álgebra lineal",
          autor: "Grossman",
          signatura: "QA184 G76",
          soloSala: false,
          ejemplares: [
            { numeroUtm: "900", motivo: undefined },
            { numeroUtm: "5201", motivo: undefined },
            { numeroUtm: "14117", motivo: "prestado" },
          ],
        },
      ],
    };
    expect(await sugerirLibros("algebra")).toEqual(esperado);
    expect(await sugerirLibros("grossman lineal")).toEqual(esperado);
  });

  it("libros: un número muestra solo los ejemplares que empiezan así, sin los de baja", async () => {
    await obra("Álgebra lineal", "Grossman", "5201", "14117", "14118");
    await obra("Rayuela", "Cortázar", "1410");
    await db
      .update(ejemplar)
      .set({ estado: "baja", bajaEn: MARTES, motivoBaja: "Roto" })
      .where(eq(ejemplar.numeroUtm, "14118"));
    const { titulos } = await sugerirLibros("141");
    expect(
      titulos.map((t) => [t.titulo, t.ejemplares.map((e) => e.numeroUtm)]),
    ).toEqual([
      ["Rayuela", ["1410"]],
      ["Álgebra lineal", ["14117"]],
    ]);
    expect(await sugerirLibros("zzzz")).toEqual({ titulos: [], hayMas: false });
  });
});

describe("buscar el préstamo de un libro escaneado", () => {
  it("lo encuentra por el UTM del ejemplar que sigue prestado", async () => {
    const { id, utm } = await libro();
    const folio = await folioDe(prestar({ ejemplares: [id] }));
    expect(await buscarPrestado(utm)).toMatchObject({ prestamo: { folio } });
  });

  it("dice qué pasa con uno que no está prestado o no existe", async () => {
    const { id, utm } = await libro();
    expect(await buscarPrestado(utm)).toEqual({
      aviso: `El ${utm} no está en préstamo: está disponible.`,
    });
    await db
      .update(ejemplar)
      .set({ estado: "no_disponible" })
      .where(eq(ejemplar.id, id));
    expect(await buscarPrestado(utm)).toEqual({
      aviso: `El ${utm} no está en préstamo: está en reparación o revisión.`,
    });
    expect(await buscarPrestado("99999")).toEqual({
      aviso: "No hay ningún ejemplar con el número 99999.",
      desconocido: true,
    });
  });
});

describe("prever la entrega", () => {
  const prever = async (tipo: TipoUsuario) =>
    preverEntregas(tipo, await getParametros());

  it("dice cuándo vencería en cada modalidad, y a un profesor a domicilio, el cierre de hoy", async () => {
    const sala = { fecha: mx("2026-12-15T12:00") };
    expect(await prever("alumno")).toEqual({
      domicilio: { fecha: MIERCOLES },
      sala,
      fotocopia: sala,
    });
    expect(await prever("profesor")).toEqual({
      domicilio: { fecha: mx("2026-12-15T20:00") },
      sala,
      fotocopia: sala,
    });
  });

  it("en día no hábil no se puede entregar", async () => {
    await db.insert(diaNoHabil).values({ fecha: "2026-12-15", motivo: "Paro" });
    const error = { error: "Fuera del horario de entrega." };
    for (const tipo of ["alumno", "profesor"] as const)
      expect(await prever(tipo)).toEqual({
        domicilio: error,
        sala: error,
        fotocopia: error,
      });
  });
});

describe("ejemplares por revisar", () => {
  async function danado(nota: string, ejemplarId?: string) {
    const folio = await folioDe(
      prestar(ejemplarId ? { ejemplares: [ejemplarId] } : {}),
    );
    const p = await ver(folio);
    await devolver({
      prestamoId: p.id,
      items: [{ id: p.items[0].id, condicion: "danado", nota }],
      credencialEntregada: false,
      usuarioId: personal,
    });
    return { folio, ...p.items[0] };
  }
  const revisado = (id: string, utm: string) =>
    actualizarEjemplar({
      id,
      ejemplar: { numeroUtm: utm },
      estado: "disponible",
      confirmar: [],
      usuarioId: personal,
    });

  it("entran al devolverse con daño y salen al revisarse", async () => {
    const { ejemplarId, utm, folio } = await danado("Sin pasta");
    // Uno en reparación que nadie devolvió dañado no está por revisar.
    const otro = await libro();
    await db
      .update(ejemplar)
      .set({ estado: "no_disponible" })
      .where(eq(ejemplar.id, otro.id));
    const esperado = {
      id: ejemplarId,
      tituloId: expect.any(String),
      titulo: "Prueba",
      numeroUtm: utm,
      nota: "Sin pasta",
      devueltoEn: MARTES,
      folio,
      noEncontradoEn: null,
    };
    expect(await ejemplaresPorRevisar()).toEqual([esperado]);
    expect(await ejemplaresPorRevisar(ejemplarId)).toEqual([esperado]);
    expect(await ejemplaresPorRevisar(otro.id)).toEqual([]);

    expect(await revisado(ejemplarId, utm)).toHaveProperty("id");
    expect(await ejemplaresPorRevisar()).toEqual([]);
  });

  it("salen al darse de baja", async () => {
    const { ejemplarId } = await danado("Mojado");
    await darDeBajaEjemplar({
      id: ejemplarId,
      motivo: "Deterioro",
      usuarioId: personal,
    });
    expect(await ejemplaresPorRevisar()).toEqual([]);
  });

  it("cuenta la última devolución, y las más recientes van primero", async () => {
    const primero = await danado("Rayado");
    await revisado(primero.ejemplarId, primero.utm);
    alReloj(JUEVES);
    await danado("Sin pasta", primero.ejemplarId);
    alReloj(MIERCOLES);
    await danado("Mojado");
    expect((await ejemplaresPorRevisar()).map((e) => e.nota)).toEqual([
      "Sin pasta",
      "Mojado",
    ]);
  });
});

describe("credencial pendiente", () => {
  it("es la de un préstamo devuelto que la biblioteca aún guarda", async () => {
    const personaId = await persona();
    const folio = await folioDe(
      prestar({ personaId, credencialRetenida: true }),
    );
    expect(await credencialPendiente(personaId)).toBeUndefined();
    const p = await ver(folio);
    await devolver({
      prestamoId: p.id,
      items: [{ id: p.items[0].id, condicion: "bueno" }],
      credencialEntregada: false,
      usuarioId: personal,
    });
    expect(await credencialPendiente(personaId)).toEqual({ id: p.id, folio });
    await marcarCredencialEntregada({ prestamoId: p.id, usuarioId: personal });
    expect(await credencialPendiente(personaId)).toBeUndefined();
  });
});

describe("recálculo de vencimientos", () => {
  const vence = async (id: string) =>
    (await db.select().from(prestamo).where(eq(prestamo.id, id)))[0].venceEn;
  const agregar = (del: string, al = del) =>
    agregarNoHabiles({
      entrada: { del, al, tipo: "festivo" },
      usuarioId: personal,
    });
  const guardarHorario = (bloques: object[]) =>
    configurar({ "biblioteca.horario": () => bloques });

  it("un día no hábil mueve lo que vence ese día, también lo ya vencido", async () => {
    const enPlazo = await guardado({ venceEn: MIERCOLES });
    const profesor = await guardado({
      venceEn: mx("2026-12-16T20:00"),
      tipo: "profesor",
    });
    const vencido = await guardado({ venceEn: mx("2026-12-11T10:00") });
    const otroDia = await guardado({ venceEn: JUEVES });
    expect(await agregar("2026-12-16")).toEqual({
      agregados: 1,
      repetidos: 0,
      movidos: 2,
      canceladas: 0,
    });
    expect(await vence(enPlazo.id)).toEqual(JUEVES);
    expect(await vence(profesor.id)).toEqual(mx("2026-12-17T20:00"));
    expect(await vence(vencido.id)).toEqual(vencido.venceEn);
    expect(await vence(otroDia.id)).toEqual(JUEVES);

    expect(await agregar("2026-12-11")).toMatchObject({ movidos: 1 });
    expect(await vence(vencido.id)).toEqual(mx("2026-12-14T10:00"));
    expect(await anotado(vencido.id)).toEqual([
      {
        accion: "recalcular",
        usuarioId: personal,
        antes: { venceEn: "2026-12-11T16:00:00.000Z" },
        despues: { venceEn: "2026-12-14T16:00:00.000Z" },
      },
    ]);
  });

  it("editar un grupo mueve lo de sus fechas nuevas", async () => {
    await agregar("2026-12-28");
    const p = await guardado({ venceEn: MIERCOLES });
    expect(
      await editarNoHabiles({
        original: { del: "2026-12-28", al: "2026-12-28" },
        entrada: { del: "2026-12-16", al: "2026-12-17", tipo: "vacaciones" },
        usuarioId: personal,
      }),
    ).toEqual({ repetidos: 0, movidos: 1, canceladas: 0 });
    expect(await vence(p.id)).toEqual(mx("2026-12-18T10:00"));
  });

  it("el horario mueve solo lo que sigue en plazo", async () => {
    const vencido = await guardado({ venceEn: mx("2026-12-09T10:00") }); // miércoles
    const enPlazo = await guardado({ venceEn: MIERCOLES });
    const justo = await guardado({ venceEn: mx("2026-12-23T10:00") });
    alReloj(MIERCOLES);
    expect(await guardarHorario(horario(3))).toEqual({
      movidos: 2,
      canceladas: 0,
    });
    expect(await vence(vencido.id)).toEqual(vencido.venceEn);
    expect(await vence(enPlazo.id)).toEqual(JUEVES);
    expect(await vence(justo.id)).toEqual(mx("2026-12-24T10:00"));
  });

  it("si ese día abre tarde, vence al cierre, y volver al horario anterior no lo acorta", async () => {
    const p = await guardado({ venceEn: MIERCOLES });
    expect(await guardarHorario(horario(3, "12:00"))).toEqual({
      movidos: 1,
      canceladas: 0,
    });
    expect(await vence(p.id)).toEqual(mx("2026-12-16T18:00"));
    expect(await guardarHorario(horario(3, "07:00"))).toEqual({
      movidos: 0,
      canceladas: 0,
    });
    expect(await vence(p.id)).toEqual(mx("2026-12-16T18:00"));
  });

  it("no mueve sala, fotocopia ni lo devuelto", async () => {
    const intactos = [
      await guardado({ venceEn: MIERCOLES, modalidad: "sala" }),
      await guardado({ venceEn: MIERCOLES, modalidad: "fotocopia" }),
      await guardado({ venceEn: MIERCOLES, devuelto: true }),
    ];
    expect(await agregar("2026-12-16")).toMatchObject({ movidos: 0 });
    expect(await guardarHorario(horario(3))).toEqual({
      movidos: 0,
      canceladas: 0,
    });
    for (const p of intactos) expect(await vence(p.id)).toEqual(MIERCOLES);
  });

  it("quitar un día no hábil o cambiar otro parámetro no mueve nada", async () => {
    const p = await guardado({ venceEn: MIERCOLES });
    await agregar("2026-12-16");
    await quitarNoHabiles({
      del: "2026-12-16",
      al: "2026-12-16",
      usuarioId: personal,
    });
    expect(await vence(p.id)).toEqual(JUEVES);
    expect(
      await configurar({
        "prestamo.hora_vencimiento": () => "12:00",
        "prestamo.dias_domicilio": () => 5,
        "sala.horas": () => 1,
        "prestamo.max_dias_profesor": () => 1,
      }),
    ).toEqual({ movidos: 0, canceladas: 0 });
    expect(await vence(p.id)).toEqual(JUEVES);
  });

  it("si un préstamo se queda sin día, no se guarda el cambio", async () => {
    const p = await guardado({ venceEn: MIERCOLES });
    const soloSabado = [{ ...horario(6)[0], dias: [6] }];
    expect(await guardarHorario(soloSabado)).toEqual({
      errores: {
        form: "Con este cambio, 1 préstamo a domicilio se queda sin día para devolverse. Deja abierto al menos un día entre lunes y viernes.",
      },
    });
    expect(await db.$count(parametro)).toBe(0);
    // Un año completo cerrado, más allá de donde se busca.
    await agregar("2027-06-01", "2028-01-10");
    const anotadas = await db.$count(bitacora);
    expect(await agregar("2026-12-16", "2027-12-16")).toHaveProperty(
      "errores.form",
      expect.stringContaining("sin día para devolverse"),
    );
    expect(await db.$count(bitacora)).toBe(anotadas);
    expect(
      await db.$count(diaNoHabil, eq(diaNoHabil.fecha, "2026-12-16")),
    ).toBe(0);
    expect(await vence(p.id)).toEqual(MIERCOLES);
  });
});
