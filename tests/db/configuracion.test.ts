import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, schema } from "@/db";
import {
  agregarNoHabiles,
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
  ["08:00", "14:00", "13:30"],
  ["08:00", "08:20", "08:20"], // no cabe la media hora
])("convierte el horario anterior de %s a %s", async (abre, cierra, hasta) => {
  await db.insert(parametro).values({
    clave: "biblioteca.horario",
    valor: { dias: [1, 6], abre, cierra },
  });
  await convertir();
  const esperado = [
    {
      dias: [1, 6],
      desde: abre,
      hasta,
      fin: cierra,
      modalidades: ["domicilio", "sala", "fotocopia"],
    },
  ];
  expect(await getParametro("biblioteca.horario")).toEqual(esperado);
  await convertir(); // ya convertido: no lo toca
  expect(await getParametro("biblioteca.horario")).toEqual(esperado);
});

describe("aviso de la ventana de recogida", () => {
  const JUSTO = [
    {
      dias: [1],
      desde: "07:00",
      hasta: "19:50",
      fin: "20:00",
      modalidades: ["sala"],
    },
  ];
  const guardar = (confirmar?: string[]) =>
    guardarParametros({ "biblioteca.horario": () => JUSTO }, "u1", confirmar);
  const ventana = (minutos: number) =>
    guardarParametros({ "prestamo.ventana_recogida_min": () => minutos }, "u1");

  it("no guarda nada hasta que se confirma", async () => {
    const { avisos = [], errores } = await guardar();
    expect(errores).toBeUndefined();
    expect(avisos).toHaveLength(1);
    expect(await db.$count(parametro)).toBe(0);
    expect(await db.$count(bitacora)).toBe(0);

    expect(await guardar([avisos[0].texto])).toEqual({});
    expect(await getParametro("biblioteca.horario")).toEqual(JUSTO);
    expect(await db.$count(bitacora)).toBe(1);
  });

  it("usa la ventana guardada, y cambiarla sola no avisa", async () => {
    expect(await ventana(10)).toEqual({});
    expect(await guardar()).toEqual({});
    expect(await ventana(60)).toEqual({});
  });
});

it("los errores del horario dicen en qué bloque y campo están, y no guarda nada", async () => {
  const bloque = {
    dias: [1],
    desde: "07:00",
    hasta: "19:30",
    fin: "20:00",
    modalidades: ["sala"],
  };
  expect(
    await guardarParametros(
      {
        "biblioteca.horario": () => [
          { ...bloque, dias: [] },
          { ...bloque, hasta: "", fin: "06:00" },
        ],
        "sala.horas": () => 0,
      },
      "u1",
    ),
  ).toEqual({
    errores: {
      "biblioteca.horario.0.dias": "Elige al menos un día.",
      "biblioteca.horario.1.hasta": "Escribe una hora válida.",
      "sala.horas": "Debe ser al menos 1.",
    },
  });
  expect(await db.$count(parametro)).toBe(0);
});

describe("días no hábiles", () => {
  const agregar = (del: string, al: string, motivo: string) =>
    agregarNoHabiles({ entrada: { del, al, motivo }, usuarioId: "u1" });
  const quitar = (del: string, al: string) =>
    quitarNoHabiles({ del, al, usuarioId: "u1" });
  const enero = (motivo: string, ...dias: number[]) =>
    dias.map((d) => ({
      fecha: `2027-01-${String(d).padStart(2, "0")}`,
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
    });
    expect(await agregar("2027-01-07", "2027-01-11", "Paro")).toEqual({
      agregados: 3,
      repetidos: 2,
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
});
