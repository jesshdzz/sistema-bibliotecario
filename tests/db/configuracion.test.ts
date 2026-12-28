import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import {
  agregarNoHabiles,
  editarNoHabiles,
  guardarParametros,
  listarNoHabiles,
  quitarNoHabiles,
} from "@/lib/configuracion";
import { getParametro } from "@/lib/parametros";

const { bitacora, parametro, user } = schema;

beforeEach(async () => {
  await db.execute(
    sql`truncate parametro, dia_no_habil, bitacora, "user" restart identity cascade`,
  );
  await db
    .insert(user)
    .values({ id: "u1", name: "u1", email: "u1@example.com" });
});
afterAll(() => db.$client.end());

const convertir = async () =>
  db.execute(
    sql.raw(await readFile("drizzle/0020_horario_bloques.sql", "utf8")),
  );

it.each([
  ["08:00", "14:00"],
  ["08:00", "08:40"],
])("convierte el horario anterior de %s a %s", async (abre, cierra) => {
  await db.insert(parametro).values({
    clave: "biblioteca.horario",
    valor: { dias: [1, 6], abre, cierra },
  });
  await convertir();
  const esperado = [
    {
      dias: [1, 6],
      desde: abre,
      fin: cierra,
      modalidades: ["domicilio", "sala", "fotocopia"],
    },
  ];
  expect(await getParametro("biblioteca.horario")).toEqual(esperado);
  await convertir(); // ya convertido: no lo toca
  expect(await getParametro("biblioteca.horario")).toEqual(esperado);
});

describe("horario y ventana de recogida", () => {
  const bloque = {
    dias: [1, 2],
    desde: "07:00",
    fin: "20:00",
    modalidades: ["sala"],
  };
  const guardar = (horario?: object[], ventana?: number) =>
    guardarParametros(
      {
        ...(horario && { "biblioteca.horario": () => horario }),
        ...(ventana && { "prestamo.ventana_recogida_min": () => ventana }),
      },
      "u1",
    );

  it("se guardan juntos, o ninguno si un día no abre más que la ventana", async () => {
    const corto = { ...bloque, dias: [6], fin: "08:00" };
    expect(await guardar([bloque, corto], 60)).toEqual({
      errores: {
        "biblioteca.horario":
          "Sábado: debe abrir más de 60 minutos, que son los que se dan para recoger.",
      },
    });
    expect(await db.$count(parametro)).toBe(0);
    expect(await guardar([bloque, corto], 45)).toEqual({
      movidos: 0,
      canceladas: 0,
    });
    expect(await getParametro("biblioteca.horario")).toEqual([bloque, corto]);
    expect(await getParametro("prestamo.ventana_recogida_min")).toBe(45);
    // La ventana sola también se compara con el horario guardado.
    expect(await guardar(undefined, 60)).toHaveProperty("errores");
    expect(await getParametro("prestamo.ventana_recogida_min")).toBe(45);
  });

  it("junta los errores de todos los parámetros", async () => {
    expect(
      await guardarParametros(
        {
          "biblioteca.horario": () => [
            { ...bloque, dias: [] },
            { ...bloque, desde: "", fin: "06:00" },
          ],
          "sala.horas": () => 0,
        },
        "u1",
      ),
    ).toEqual({
      errores: {
        "biblioteca.horario": "Escribe una hora válida.",
        "sala.horas": "Debe ser al menos 1.",
      },
    });
    expect(await db.$count(parametro)).toBe(0);
  });
});

describe("días no hábiles", () => {
  const agregar = (del: string, al: string, motivo: string) =>
    agregarNoHabiles({
      entrada: { del, al, tipo: "otro", motivo },
      usuarioId: "u1",
    });
  const quitar = (del: string, al: string) =>
    quitarNoHabiles({ del, al, usuarioId: "u1" });
  const enero = (motivo: string, ...dias: number[]) =>
    dias.map((d) => ({
      fecha: `2027-01-${String(d).padStart(2, "0")}`,
      tipo: "otro",
      motivo,
    }));
  const anotado = () =>
    db
      .select({
        accion: bitacora.accion,
        entidad: bitacora.entidad,
        entidadId: bitacora.entidadId,
        antes: bitacora.antes,
        despues: bitacora.despues,
      })
      .from(bitacora)
      .orderBy(bitacora.creadoEn);

  it("agrega una fila por fecha, y las que ya estaban conservan su motivo", async () => {
    expect(await agregar("2027-01-04", "2027-01-08", "Vacaciones")).toEqual({
      agregados: 5,
      repetidos: 0,
      movidos: 0,
      canceladas: 0,
    });
    expect(await agregar("2027-01-07", "2027-01-11", "Paro")).toEqual({
      agregados: 3,
      repetidos: 2,
      movidos: 0,
      canceladas: 0,
    });
    expect(await listarNoHabiles()).toEqual([
      ...enero("Vacaciones", 4, 5, 6, 7, 8),
      ...enero("Paro", 9, 10, 11),
    ]);
    const anotaciones = await anotado();
    expect(anotaciones).toHaveLength(2);
    expect(anotaciones[1]).toEqual({
      accion: "crear",
      entidad: "dia_no_habil",
      entidadId: "2027-01-07",
      antes: null,
      despues: {
        del: "2027-01-07",
        al: "2027-01-11",
        tipo: "otro",
        motivo: "Paro",
        fechas: ["2027-01-09", "2027-01-10", "2027-01-11"],
      },
    });
  });

  it("si ya estaban todas o el rango no es válido, no guarda ni anota nada", async () => {
    await agregar("2027-01-04", "2027-01-08", "Vacaciones");
    expect(await agregar("2027-01-05", "2027-01-06", "Otro")).toEqual({
      errores: { form: "Esos días ya estaban capturados." },
    });
    expect(await agregar("2027-01-20", "2027-01-19", "Otro")).toHaveProperty(
      "errores.al",
    );
    expect(await db.$count(bitacora)).toBe(1);
    expect(await listarNoHabiles()).toHaveLength(5);
  });

  it("quita el rango completo y guarda en la bitácora lo que quitó", async () => {
    await agregar("2027-01-04", "2027-01-05", "Vacaciones");
    await agregar("2027-01-06", "2027-01-06", "Paro");
    expect(await quitar("2027-01-04", "2027-01-05")).toEqual({ quitados: 2 });
    expect(await listarNoHabiles()).toEqual(enero("Paro", 6));
    const anotaciones = await anotado();
    expect(anotaciones).toHaveLength(3);
    expect(anotaciones[2]).toEqual({
      accion: "eliminar",
      entidad: "dia_no_habil",
      entidadId: "2027-01-04",
      antes: enero("Vacaciones", 4, 5),
      despues: null,
    });
    expect(await quitar("2027-01-04", "2027-01-05")).toEqual({
      errores: { form: "Esos días ya no están en la lista." },
    });
    expect(await db.$count(bitacora)).toBe(3);
  });

  it("dos personas capturan a la vez rangos que se enciman", async () => {
    const r = await Promise.all([
      agregar("2027-01-04", "2027-01-08", "A"),
      agregar("2027-01-06", "2027-01-12", "B"),
    ]);
    expect(r.map((x) => x.errores)).toEqual([undefined, undefined]);
    expect(r.reduce((n, x) => n + (x.agregados ?? 0), 0)).toBe(9);
    expect(await listarNoHabiles()).toHaveLength(9);
  });

  describe("editar un grupo", () => {
    const original = { del: "2027-01-04", al: "2027-01-08" };
    const editar = (entrada: object) =>
      editarNoHabiles({
        original,
        entrada: {
          ...original,
          tipo: "otro",
          motivo: "Vacaciones",
          ...entrada,
        },
        usuarioId: "u1",
      });
    beforeEach(async () => {
      await agregar(original.del, original.al, "Vacaciones");
    });

    it.each([
      ["acortar", { al: "2027-01-06" }, enero("Vacaciones", 4, 5, 6)],
      [
        "mover",
        { del: "2027-01-07", al: "2027-01-09" },
        enero("Vacaciones", 7, 8, 9),
      ],
      ["cambiar el motivo", { motivo: "Paro" }, enero("Paro", 4, 5, 6, 7, 8)],
    ])("%s", async (_, cambios, esperado) => {
      expect(await editar(cambios)).toEqual({
        repetidos: 0,
        movidos: 0,
        canceladas: 0,
      });
      expect(await listarNoHabiles()).toEqual(esperado);
    });

    it("cambiar el tipo deja una sola anotación, con el antes y el después", async () => {
      await editar({ al: "2027-01-05", tipo: "vacaciones", motivo: "" });
      const anotaciones = await anotado();
      expect(anotaciones).toHaveLength(2);
      expect(anotaciones[1]).toEqual({
        accion: "editar",
        entidad: "dia_no_habil",
        entidadId: "2027-01-04",
        antes: { ...original, tipo: "otro", motivo: "Vacaciones", dias: 5 },
        despues: {
          del: "2027-01-04",
          al: "2027-01-05",
          tipo: "vacaciones",
          motivo: "Vacaciones",
          fechas: ["2027-01-04", "2027-01-05"],
        },
      });
    });

    it("al alargarlo, los días de otro grupo conservan lo suyo", async () => {
      await agregar("2027-01-10", "2027-01-10", "Paro");
      expect(await editar({ al: "2027-01-11" })).toEqual({
        repetidos: 1,
        movidos: 0,
        canceladas: 0,
      });
      expect(await listarNoHabiles()).toEqual([
        ...enero("Vacaciones", 4, 5, 6, 7, 8, 9),
        ...enero("Paro", 10),
        ...enero("Vacaciones", 11),
      ]);
    });

    it("si no es válido, ya cambió o no queda ningún día, no toca nada", async () => {
      await agregar("2027-01-20", "2027-01-21", "Paro");
      expect(await editar({ al: "2027-01-01" })).toHaveProperty("errores.al");
      expect(await editar({ del: "2027-01-20", al: "2027-01-21" })).toEqual({
        errores: { form: "Esos días ya estaban capturados." },
      });
      expect(await listarNoHabiles()).toHaveLength(7);

      await quitar("2027-01-06", "2027-01-06");
      expect(await editar({ al: "2027-01-05" })).toEqual({
        errores: {
          form: "Alguien más cambió esos días. Cierra este cuadro y revisa la lista.",
        },
      });
      expect(await listarNoHabiles()).toEqual([
        ...enero("Vacaciones", 4, 5, 7, 8),
        ...enero("Paro", 20, 21),
      ]);
    });
  });
});
