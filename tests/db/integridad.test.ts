import { and, eq, type SQL, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { db, schema } from "@/db";
import { agregarEjemplar, eliminarTitulo } from "@/lib/catalogo";
import { cambiarRol } from "@/lib/usuarios";

const { categoria, ejemplar, prestamo, prestamoItem, titulo, user } = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Prestamo = typeof prestamo.$inferInsert;
type Estado = NonNullable<Prestamo["estado"]>;

beforeEach(async () => {
  await db.execute(
    sql`truncate prestamo_item, prestamo, ejemplar, titulo, bitacora, "user" cascade`,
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

async function nuevoTitulo() {
  const [cat] = await db.select({ id: categoria.id }).from(categoria).limit(1);
  const [t] = await db
    .insert(titulo)
    .values({ titulo: "Prueba", categoriaId: cat.id })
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
/** Las fechas que exige cada estado, y ninguna otra. */
const FECHAS = {
  pre_prestamo: { limiteRecogida: AHORA },
  activo: { activadoEn: AHORA, venceEn: AHORA },
  vencido: { activadoEn: AHORA, venceEn: AHORA },
  devuelto: { activadoEn: AHORA, venceEn: AHORA, cerradoEn: AHORA },
  cancelado: { cerradoEn: AHORA },
} satisfies Record<Estado, Partial<Prestamo>>;
const ESTADOS = Object.keys(FECHAS) as Estado[];
const VIVOS: Estado[] = ["pre_prestamo", "activo", "vencido"];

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
    .set({ estado, cerradoEn: AHORA })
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

/**
 * Corre dos operaciones a la vez de verdad: retiene `bloqueo` hasta que las dos esperan por él
 * o entre sí, y lo suelta.
 */
async function aLaVez<T>(
  bloqueo: SQL,
  una: () => Promise<T>,
  otra: () => Promise<T>,
) {
  // En un arreglo: devolver la promesa sola haría que la transacción la esperara sin soltar el bloqueo.
  const [resultados] = await db.transaction(async (tx) => {
    await tx.execute(bloqueo);
    const enCurso = Promise.all([una(), otra()]);
    enCurso.catch(() => {});
    await vi.waitFor(
      async () => {
        const { rows } = await db.execute(
          sql`select 1 from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'`,
        );
        expect(rows).toHaveLength(2);
      },
      { timeout: 5000 },
    );
    return [enCurso];
  });
  return resultados;
}

// ---------- Pruebas ----------

describe("catálogo", () => {
  it("de dos altas simultáneas con el mismo UTM solo entra una", async () => {
    const [t, usuarioId] = [await nuevoTitulo(), await nuevoUsuario()];
    const alta = () =>
      agregarEjemplar({
        tituloId: t.id,
        ejemplar: { numeroUtm: "12345" },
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
    expect(await db.$count(ejemplar, eq(ejemplar.numeroUtm, "12345"))).toBe(1);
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

describe("usuarios", () => {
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

describe("préstamos: fechas según el estado", () => {
  it.each(ESTADOS)("%s se acepta con las fechas que exige", async (estado) => {
    expect(await restriccion(prestar({ estado }))).toBeNull();
  });

  it.each(
    ESTADOS.flatMap((estado) =>
      Object.keys(FECHAS[estado]).map((falta) => [estado, falta] as const),
    ),
  )("%s se rechaza sin %s", async (estado, falta) => {
    const fechas = { ...FECHAS[estado], [falta]: null };
    expect(await restriccion(prestar({ estado, fechas }))).toBe(
      "prestamo_estado_coherente",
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
