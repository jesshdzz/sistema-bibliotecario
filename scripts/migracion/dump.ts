import { readFileSync, writeFileSync } from "node:fs";
import type pg from "pg";

export type Valor = string | null;

/** Lee una fila `(v1, v2, ...)` empezando justo después del `(`; devuelve los valores y la posición siguiente. */
export function leerFila(s: string, pos: number): [Valor[], number] {
  const valores: Valor[] = [];
  let i = pos;
  for (;;) {
    while (s[i] === " ") i++;
    let v: string;
    if (s[i] === "'") {
      // standard_conforming_strings = off: `\x` es el carácter siguiente literal y `''` es comilla
      let r = "";
      i++;
      for (;;) {
        const c = s[i++];
        if (c === "\\") r += s[i++];
        else if (c !== "'") r += c;
        else if (s[i] === "'") r += s[i++];
        else break;
      }
      v = r;
    } else {
      const ini = i;
      while (s[i] !== "," && s[i] !== ")") i++;
      v = s.slice(ini, i);
      if (v.trim() === "NULL") v = "";
    }
    valores.push(v.trim() || null);
    while (s[i] === " ") i++;
    if (s[i++] === ")") return [valores, i];
  }
}

export type Columna = string | [nombre: string, plantilla: string];

// ---------- Carga del dump a `legacy` ----------

export async function insertar(
  db: pg.Client,
  tabla: string,
  columnas: Columna[],
  filas: unknown[][],
  sistema = false,
) {
  const nombres = columnas.map((c) => (typeof c === "string" ? c : c[0]));
  const plantillas = columnas.map((c) => (typeof c === "string" ? "$" : c[1]));
  const porLote = Math.floor(60000 / plantillas.length); // límite de 65 535 parámetros
  for (let i = 0; i < filas.length; i += porLote) {
    const lote = filas.slice(i, i + porLote);
    let n = 0;
    const valores = lote.map(
      () =>
        `(${plantillas.map((p) => p.replace("$", () => `$${++n}`)).join(", ")})`,
    );
    await db.query(
      `INSERT INTO ${tabla} (${nombres.join(", ")})${sistema ? " OVERRIDING SYSTEM VALUE" : ""} VALUES ${valores.join(", ")}`,
      lote.flat(),
    );
  }
}

/** Copia al esquema `legacy` las tablas pedidas del dump, sin las columnas de `omitir`: esas nunca llegan a la base. */
export async function cargarLegacy(
  db: pg.Client,
  ruta: string,
  tablas: string[],
  omitir: string[] = [],
) {
  const dump = readFileSync(ruta, "latin1");
  await db.query("DROP SCHEMA IF EXISTS legacy CASCADE; CREATE SCHEMA legacy;");

  const columnas: Record<string, string[]> = {};
  for (const tabla of tablas) {
    const m = dump.match(
      new RegExp(`^CREATE TABLE ${tabla} \\(\\n([\\s\\S]*?)\\n\\);`, "m"),
    );
    if (!m) throw new Error(`No se encontró CREATE TABLE ${tabla} en el dump`);
    columnas[tabla] = m[1].split("\n").map((l) => l.trim().split(/\s+/)[0]);
    const defs = columnas[tabla]
      .filter((c) => !omitir.includes(c))
      .map((c) => `"${c}" text`)
      .join(", ");
    await db.query(`CREATE TABLE legacy.${tabla} (${defs})`);
  }

  const filas: Record<string, Valor[][]> = Object.fromEntries(
    tablas.map((t) => [t, []]),
  );
  const re = new RegExp(`^INSERT INTO (${tablas.join("|")}) VALUES \\(`, "gm");
  for (let m = re.exec(dump); m; m = re.exec(dump)) {
    const [valores, fin] = leerFila(dump, re.lastIndex);
    const nombres = columnas[m[1]];
    filas[m[1]].push(valores.filter((_, i) => !omitir.includes(nombres[i])));
    re.lastIndex = fin;
  }
  for (const tabla of tablas) {
    await insertar(
      db,
      `legacy.${tabla}`,
      columnas[tabla].filter((c) => !omitir.includes(c)).map((c) => `"${c}"`),
      filas[tabla],
    );
    console.log(`legacy.${tabla}: ${filas[tabla].length} filas`);
  }
}

export function escribirCsv(ruta: string, columnas: string, filas: string[][]) {
  const csv = [
    columnas,
    ...filas.map((f) => f.map((v) => `"${v.replaceAll('"', '""')}"`).join(",")),
  ].join("\n");
  writeFileSync(ruta, `\uFEFF${csv}\n`);
}
