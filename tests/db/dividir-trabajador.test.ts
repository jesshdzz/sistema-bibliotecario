import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { crearBase } from "./preparar";

// `preparar.ts` aplica las migraciones sobre una base vacía: aquí la 0019 encuentra cuentas `trabajador`.
const MIGRACION = "0019_dividir_trabajador.sql";
const url = (process.env.DATABASE_URL ?? "").replace(
  /_test$/,
  "_migracion_test",
);
const cliente = new pg.Client(url);

const aplicar = async (archivo: string) =>
  cliente.query(await readFile(`drizzle/${archivo}`, "utf8"));

beforeAll(async () => {
  await crearBase(url);
  await cliente.connect();
  const archivos = (await readdir("drizzle"))
    .filter((a) => a.endsWith(".sql"))
    .sort();
  for (const archivo of archivos.slice(0, archivos.indexOf(MIGRACION)))
    await aplicar(archivo);
});
afterAll(() => cliente.end());

const insertar = (id: string, columnas: Record<string, string> = {}) => {
  const datos = { id, name: id, email: `${id}@example.com`, ...columnas };
  const claves = Object.keys(datos);
  return cliente.query(
    `insert into "user" (${claves}) values (${claves.map((_, i) => `$${i + 1}`)})`,
    Object.values(datos),
  );
};

it("la migración pasa las cuentas trabajador a empleado y conserva las demás", async () => {
  await insertar("validado", {
    tipo_usuario: "trabajador",
    tipo_solicitado: "trabajador",
    numero_trabajador: "109",
  });
  await insertar("pendiente", {
    tipo_solicitado: "trabajador",
    numero_trabajador: "110",
  });
  await insertar("alumno", {
    tipo_usuario: "alumno",
    tipo_solicitado: "alumno",
    matricula: "2021001101",
  });
  await insertar("externo");

  await aplicar(MIGRACION);

  await insertar("nuevo");
  const { rows } = await cliente.query({
    text: `select id, tipo_usuario, tipo_solicitado, numero_trabajador, matricula from "user" order by id`,
    rowMode: "array",
  });
  expect(rows).toEqual([
    ["alumno", "alumno", "alumno", null, "2021001101"],
    ["externo", "publico", "publico", null, null],
    ["nuevo", "publico", "publico", null, null],
    ["pendiente", "publico", "empleado", "110", null],
    ["validado", "empleado", "empleado", "109", null],
  ]);

  // Los dos índices vuelven a estar.
  await expect(
    insertar("profesor", {
      tipo_usuario: "profesor",
      numero_trabajador: "109",
    }),
  ).rejects.toMatchObject({ constraint: "user_numero_trabajador_uidx" });
  await expect(
    insertar("otro", { tipo_usuario: "alumno", matricula: "2021001101" }),
  ).rejects.toMatchObject({ constraint: "user_matricula_alumno_uidx" });
});
