import { readdir, readFile } from "node:fs/promises";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

/** Crea la base vacía. Borra la anterior: por eso exige el sufijo `_test`. */
export async function crearBase(url: string) {
  const base = new pg.Client(url).database;
  if (!base?.endsWith("_test"))
    throw new Error(
      `Las pruebas borran la base: su nombre debe terminar en «_test» y es «${base}».`,
    );

  const servidor = new URL(url);
  servidor.pathname = "/postgres";
  const admin = new pg.Client(servidor.href);
  await admin.connect();
  try {
    const nombre = admin.escapeIdentifier(base);
    await admin.query(`DROP DATABASE IF EXISTS ${nombre} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${nombre}`);
  } finally {
    await admin.end();
  }
}

/** Crea la base desde cero con todas las migraciones. */
export async function migrarBase(url: string) {
  await crearBase(url);
  const pruebas = new pg.Client(url);
  await pruebas.connect();
  try {
    await migrate(drizzle(pruebas), { migrationsFolder: "drizzle" });
  } finally {
    await pruebas.end();
  }
}

/** Una base aparte con las migraciones anteriores a `migracion`, para probar esa con datos ya guardados. */
export async function baseAntesDe(migracion: string) {
  const url = (process.env.DATABASE_URL ?? "").replace(
    /_test$/,
    "_migracion_test",
  );
  await crearBase(url);
  const cliente = new pg.Client(url);
  await cliente.connect();
  const aplicar = async (archivo: string) =>
    cliente.query(await readFile(`drizzle/${archivo}`, "utf8"));
  const archivos = (await readdir("drizzle"))
    .filter((a) => a.endsWith(".sql"))
    .sort();
  for (const archivo of archivos.slice(0, archivos.indexOf(migracion)))
    await aplicar(archivo);
  return { cliente, aplicar: () => aplicar(migracion) };
}
