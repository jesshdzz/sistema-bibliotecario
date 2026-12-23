import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import type { TestProject } from "vitest/node";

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
export default async function preparar(project: TestProject) {
  const url = project.config.env.DATABASE_URL ?? "";
  await crearBase(url);
  const pruebas = new pg.Client(url);
  await pruebas.connect();
  try {
    await migrate(drizzle(pruebas), { migrationsFolder: "drizzle" });
  } finally {
    await pruebas.end();
  }
}
