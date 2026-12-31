import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import {
  estadisticasPrestamos,
  leerFiltrosPrestamos,
  prestamosDelTitulo,
  titulosSinPrestamos,
} from "@/lib/circulacion";
import { ordenLcc } from "@/lib/lcc";

const { categoria, ejemplar, prestamo, prestamoHeredado, prestamoItem } =
  schema;
const { titulo, user } = schema;

beforeEach(async () => {
  await db.execute(
    sql`truncate prestamo_heredado, prestamo_item, prestamo, ejemplar, titulo, bitacora, "user" restart identity cascade`,
  );
});
afterAll(() => db.$client.end());

const mx = (t: string) => new Date(`${t}:00-06:00`);
let n = 0;

/** Un título con sus ejemplares; el primero es el que se presta. */
async function nuevo(
  datos: Partial<typeof titulo.$inferInsert> = {},
  copias: Partial<typeof ejemplar.$inferInsert>[] = [{}],
) {
  const [cat] = await db.select({ id: categoria.id }).from(categoria).limit(1);
  const [t] = await db
    .insert(titulo)
    .values({
      titulo: "Prueba",
      categoriaId: cat.id,
      creadoEn: mx("2000-01-01T12:00"),
      clasificacionLccOrden:
        datos.clasificacionLcc && ordenLcc(datos.clasificacionLcc),
      ...datos,
    })
    .returning();
  const ejemplares: string[] = [];
  for (const copia of copias) {
    const [e] = await db
      .insert(ejemplar)
      .values({ tituloId: t.id, numeroUtm: String(++n), ...copia })
      .returning();
    ejemplares.push(e.id);
  }
  return { id: t.id, ejemplares };
}

/** Un préstamo de este sistema, con un usuario nuevo. `devueltoEn` cierra todos sus libros. */
async function prestar(
  ejemplares: string[],
  {
    devueltoEn,
    ...datos
  }: Partial<typeof prestamo.$inferInsert> & { devueltoEn?: Date } = {},
) {
  const id = `u${++n}`;
  await db.insert(user).values({ id, name: id, email: `${id}@example.com` });
  await db.transaction(async (tx) => {
    const [p] = await tx
      .insert(prestamo)
      .values({
        usuarioId: id,
        modalidad: "domicilio",
        estado: devueltoEn ? "devuelto" : "activo",
        activadoEn: mx("2026-12-01T10:00"),
        venceEn: mx("2100-01-01T10:00"),
        tipoUsuario: "alumno",
        cerradoEn: devueltoEn,
        ...datos,
      })
      .returning();
    const vivo = p.estado === "activo" || p.estado === "pre_prestamo";
    await tx.insert(prestamoItem).values(
      ejemplares.map((ejemplarId) => ({
        prestamoId: p.id,
        ejemplarId,
        vivo,
        devueltoEn,
      })),
    );
  });
  return id;
}

const heredar = (
  tituloId: string,
  datos: Partial<typeof prestamoHeredado.$inferInsert> = {},
) =>
  db.insert(prestamoHeredado).values({
    tituloId,
    modalidad: "sala",
    tipoUsuario: "profesor",
    prestadoEn: mx("2010-05-05T10:00"),
    ...datos,
  });

const ver = (sp: Record<string, string> = {}) =>
  estadisticasPrestamos(leerFiltrosPrestamos(sp));
const sin = async (sp: Record<string, string> = {}, pagina = 1) => {
  const { filas, total } = await titulosSinPrestamos(
    leerFiltrosPrestamos(sp),
    pagina,
  );
  return { total, ids: filas.map((t) => t.id) };
};

describe("préstamos nuevos y heredados", () => {
  it("se suman, por libro: uno de tres libros cuenta tres", async () => {
    const [a, b] = [await nuevo({}, [{}, {}]), await nuevo()];
    await prestar([...a.ejemplares, ...b.ejemplares]);
    await heredar(a.id);

    const r = await ver();
    expect(r).toMatchObject({ total: 4, heredados: 1, titulos: 2 });
    expect(r.serie).toHaveLength(17);
    expect(r.serie[0]).toEqual({ clave: 2010, total: 1 });
    expect(r.serie[16]).toEqual({ clave: 2026, total: 3 });
    expect(r.modalidad).toEqual([
      { clave: "domicilio", total: 3 },
      { clave: "sala", total: 1 },
    ]);
    expect(r.categoria).toEqual([{ clave: expect.any(String), total: 4 }]);
    expect(r.masPrestados.map((t) => [t.id, t.total])).toEqual([
      [a.id, 3],
      [b.id, 1],
    ]);
    expect(await prestamosDelTitulo(a.id)).toEqual({
      total: 3,
      heredados: 1,
      ultimo: mx("2026-12-01T10:00"),
    });
    expect(await prestamosDelTitulo((await nuevo()).id)).toEqual({
      total: 0,
      heredados: 0,
      ultimo: null,
    });
  });

  it("la noche del 31 de diciembre cuenta en ese año, en las dos tablas", async () => {
    const { id, ejemplares } = await nuevo();
    // En UTC ya es 1 de enero.
    await heredar(id, { prestadoEn: mx("2018-12-31T23:30") });
    await prestar(ejemplares, { activadoEn: mx("2018-12-31T23:30") });

    expect((await ver()).serie).toEqual([{ clave: 2018, total: 2 }]);
    expect((await ver({ agrupar: "mes" })).serie).toEqual([
      { clave: 2018 * 12 + 11, total: 2 },
    ]);
    expect((await ver({ hasta: "2018-12-31" })).total).toBe(2);
    expect((await ver({ desde: "2018-12-31" })).total).toBe(2);
    expect((await ver({ desde: "2019-01-01" })).total).toBe(0);
    expect((await sin({ desde: "2019-01-01" })).ids).toEqual([id]);
  });

  it("una solicitud que no se entregó no cuenta", async () => {
    const [a, b] = [await nuevo(), await nuevo()];
    const sinEntregar = { activadoEn: null, venceEn: null, tipoUsuario: null };
    await prestar(a.ejemplares, {
      ...sinEntregar,
      estado: "pre_prestamo",
      limiteRecogida: mx("2026-12-01T10:30"),
    });
    await prestar(b.ejemplares, {
      ...sinEntregar,
      estado: "cancelado",
      motivoCancelacion: "no_recogida",
      cerradoEn: mx("2026-12-01T10:30"),
    });
    expect((await ver()).total).toBe(0);
    expect((await prestamosDelTitulo(a.id)).total).toBe(0);
    expect((await sin()).total).toBe(2);
  });

  it("lo que no tiene modalidad o tipo de usuario va al final, aunque sea lo más", async () => {
    const { id, ejemplares } = await nuevo();
    for (let i = 0; i < 2; i++)
      await heredar(id, { modalidad: null, tipoUsuario: null });
    await prestar(ejemplares);
    const r = await ver();
    expect(r.modalidad.map((m) => m.clave)).toEqual(["domicilio", null]);
    expect(r.tipo).toEqual([
      { clave: "alumno", total: 1 },
      { clave: null, total: 2 },
    ]);
  });

  it("si la persona cambia de tipo, sus préstamos anteriores no se mueven", async () => {
    const persona = await prestar((await nuevo()).ejemplares);
    await db
      .update(user)
      .set({ tipoUsuario: "profesor" })
      .where(eq(user.id, persona));
    expect((await ver()).tipo).toEqual([{ clave: "alumno", total: 1 }]);
    expect((await ver({ tipo: "profesor" })).total).toBe(0);
  });

  it("filtra por modalidad, tipo de usuario, categoría y clasificación", async () => {
    const [otra] = await db
      .select({ id: categoria.id })
      .from(categoria)
      .limit(1)
      .offset(1);
    const a = await nuevo({ clasificacionLcc: "QA76.73 P98" });
    const b = await nuevo({ categoriaId: otra.id });
    await prestar(a.ejemplares);
    await heredar(b.id);
    for (const [filtro, valor] of [
      ["modalidad", "sala"],
      ["tipo", "profesor"],
      ["categoria", otra.id],
    ])
      expect(
        (await ver({ [filtro]: valor })).masPrestados.map((t) => t.id),
      ).toEqual([b.id]);
    expect((await ver({ lcc: "QA76" })).masPrestados[0].id).toBe(a.id);
  });
});

it("devoluciones a tiempo: solo préstamos de este sistema, y los vencidos aparte", async () => {
  const venceEn = mx("2026-12-02T10:00");
  const copias = async (cuantas: number) =>
    (await nuevo({}, Array(cuantas).fill({}))).ejemplares;
  await prestar(await copias(2), { venceEn, devueltoEn: venceEn });
  await prestar(await copias(1), {
    venceEn,
    devueltoEn: mx("2026-12-02T10:01"),
  });
  // Vencido sin devolver, y uno todavía en plazo.
  await prestar(await copias(1), { venceEn: mx("2026-12-01T12:00") });
  await prestar(await copias(1));
  await heredar((await nuevo()).id, { devueltoEn: mx("2010-05-06T10:00") });
  expect(await ver()).toMatchObject({ devueltos: 3, aTiempo: 2, vencidos: 1 });
});

describe("títulos sin préstamos", () => {
  it("solo los que tienen ejemplares vigentes y ya estaban capturados", async () => {
    const baja = {
      estado: "baja",
      bajaEn: mx("2020-01-01T10:00"),
      motivoBaja: "Perdido",
    } as const;
    const a = await nuevo({}, [baja, {}]);
    await nuevo({}, [baja]);
    await nuevo({}, []);
    const tarde = await nuevo({ creadoEn: mx("2018-12-31T23:30") });
    await heredar((await nuevo()).id);

    expect(await sin()).toEqual({ total: 2, ids: [a.id, tarde.id] });
    expect((await sin({ hasta: "2018-12-31" })).total).toBe(2);
    expect((await sin({ hasta: "2018-12-30" })).ids).toEqual([a.id]);
  });

  it("dicen su último préstamo, sin importar los filtros", async () => {
    const [a, nunca] = [await nuevo(), await nuevo()];
    await heredar(a.id);
    await heredar(a.id, { prestadoEn: mx("2009-05-05T10:00") });
    const { filas } = await titulosSinPrestamos(
      leerFiltrosPrestamos({ desde: "2015-01-01", modalidad: "domicilio" }),
      1,
    );
    expect(filas.map((t) => [t.id, t.ultimo])).toEqual([
      [a.id, mx("2010-05-05T10:00")],
      [nunca.id, null],
    ]);
    // Se prestó en sala en 2010, pero no a domicilio.
    const en2010 = { desde: "2010-01-01", hasta: "2010-12-31" };
    expect((await sin(en2010)).ids).toEqual([nunca.id]);
    expect((await sin({ ...en2010, modalidad: "domicilio" })).total).toBe(2);
  });

  it("van por clasificación, los que no tienen al final, de 50 en 50", async () => {
    const [sinLcc, qa100, qa76, ...resto] = [
      await nuevo(),
      await nuevo({ clasificacionLcc: "QA100 A1" }),
      await nuevo({ clasificacionLcc: "QA76 A1" }),
      ...(await Promise.all(Array.from({ length: 48 }, () => nuevo()))),
    ];
    const primera = await sin();
    expect(primera.total).toBe(51);
    expect(primera.ids).toHaveLength(50);
    expect(primera.ids.slice(0, 3)).toEqual([qa76.id, qa100.id, sinLcc.id]);
    const segunda = await sin({}, 2);
    expect(segunda.ids).toHaveLength(1);
    expect(primera.ids).not.toContain(segunda.ids[0]);
    expect(resto.map((t) => t.id)).toContain(segunda.ids[0]);
  });
});
