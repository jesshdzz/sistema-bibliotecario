// Fase 2a de la migración del sistema heredado: historial de préstamos sin datos personales (Q29).
// Uso: pnpm migracion:prestamos <ruta-del-dump> [--reemplazar]
// Va después de migracion:libros.
import { basename, dirname, join } from "node:path";
import pg from "pg";
import { cargarLegacy, escribirCsv } from "./dump.ts";

const TABLAS = ["devoluciones", "prestamos"];
const DATOS_PERSONALES = ["codigo", "correo", "matper_pres", "matper_dev"];

const CLASIFICAR = `
CREATE TEMP TABLE fila ON COMMIT DROP AS
WITH leida AS (
  SELECT 'devoluciones' AS tabla, folio::int AS folio, utm, NULL AS status,
    tipoprestamo AS tipo_prestamo, tipousuario AS tipo_usuario,
    fechapres::date + horapres::time AS prestado, fechadev::date + horadev::time AS devuelto
  FROM legacy.devoluciones
  UNION ALL
  SELECT 'prestamos', folio::int, utm, status, tipo_prest, tipo_usu, fecha_inicio::date + hora_re::time, NULL
  FROM legacy.prestamos
), ligada AS (
  SELECT l.*, t.id AS titulo_id, e.id AS ejemplar_id,
    l.prestado AT TIME ZONE 'America/Mexico_City' AS prestado_en,
    l.devuelto AT TIME ZONE 'America/Mexico_City' AS devuelto_en,
    (SELECT min(a[1]::int) FROM regexp_matches(t.fecha_publicacion, '[0-9]{4}', 'g') a) AS publicado
  FROM leida l
  -- Solo migrados: un título nuevo puede reutilizar la ficha de uno que no se migró.
  LEFT JOIN titulo t ON t.numero_ficha = l.folio AND t.migrado
  LEFT JOIN LATERAL (
    SELECT id FROM ejemplar WHERE titulo_id = t.id AND numero_utm = l.utm ORDER BY creado_en, id LIMIT 1
  ) e ON true
)
SELECT *,
  CASE
    WHEN status = '3' THEN 'apartada'
    WHEN titulo_id IS NULL THEN 'sin_titulo'
    WHEN devuelto_en < prestado_en THEN 'fechas_invertidas'
    WHEN row_number() OVER (PARTITION BY tabla, status, folio, utm, tipo_prestamo, tipo_usuario, prestado, devuelto) > 1
      THEN 'duplicada'
    WHEN (devuelto IS NOT NULL OR status = '1')
      AND tipo_prestamo IN ('0', '1', '2') AND tipo_usuario IN ('1', '2', '3', '4') THEN 'insertada'
  END AS destino
FROM ligada`;

const INSERTAR = `
INSERT INTO prestamo_heredado (titulo_id, ejemplar_id, modalidad, tipo_usuario, prestado_en, devuelto_en)
SELECT titulo_id, ejemplar_id,
  CASE tipo_prestamo WHEN '1' THEN 'sala' WHEN '2' THEN 'domicilio' END::modalidad_prestamo,
  CASE tipo_usuario WHEN '1' THEN 'alumno' WHEN '2' THEN 'profesor' WHEN '4' THEN 'empleado' END::tipo_usuario,
  prestado_en, devuelto_en
FROM fila WHERE tabla = $1 AND destino = 'insertada'`;

const CONFLICTOS = `
SELECT 'historial_sin_titulo' AS tipo, folio, NULL AS utm, count(*)::int AS n,
  'la ficha no se migró en la fase 1; sus préstamos no entraron' AS detalle
FROM fila WHERE destino = 'sin_titulo' GROUP BY folio
UNION ALL
SELECT 'historial_sin_ejemplar', folio, utm, count(*)::int,
  'la ficha no tiene un ejemplar migrado con ese UTM; los préstamos quedaron ligados solo al título'
FROM fila WHERE destino = 'insertada' AND ejemplar_id IS NULL GROUP BY folio, utm
UNION ALL
SELECT 'historial_duplicado', folio, utm, count(*)::int,
  format('la misma fila %s veces; préstamo del %s; entró una vez', count(*), prestado::date)
FROM fila WHERE destino IN ('insertada', 'duplicada')
GROUP BY tabla, status, folio, utm, tipo_prestamo, tipo_usuario, prestado, devuelto HAVING count(*) > 1
UNION ALL
SELECT 'fechas_invertidas', folio, utm, 1,
  format('préstamo del %s con devolución anterior; no entró', prestado::date)
FROM fila WHERE destino = 'fechas_invertidas'
UNION ALL
SELECT 'prestamo_antes_de_publicacion', folio, NULL, count(*)::int,
  format('publicado en %s y prestado desde %s; sí entraron', publicado, min(extract(year FROM prestado)))
FROM fila WHERE destino = 'insertada' AND extract(year FROM prestado) < publicado GROUP BY folio, publicado
UNION ALL
SELECT 'prestamo_abierto', folio, utm, 1,
  format('%s; %s', extract(year FROM prestado), CASE
    WHEN destino = 'apartada' THEN 'apartado sin recoger (status 3): no entró'
    WHEN destino = 'insertada' THEN 'prestado sin devolver (status 1): entró sin devolución'
    ELSE 'prestado sin devolver (status 1): no entró' END)
FROM fila WHERE tabla = 'prestamos'
ORDER BY tipo, folio, utm, detalle`;

async function comprobar(db: pg.Client, reemplazar: boolean) {
  const { rows } = await db.query(`
    SELECT EXISTS (SELECT 1 FROM titulo WHERE migrado) AS hay_migrados,
      EXISTS (SELECT 1 FROM prestamo_heredado) AS hay_historial`);
  if (!rows[0].hay_migrados)
    throw new Error(
      "No hay títulos migrados: corre primero `pnpm migracion:libros`",
    );
  if (rows[0].hay_historial && !reemplazar)
    throw new Error(
      "`prestamo_heredado` ya tiene filas; usa --reemplazar para volver a cargarla",
    );
}

async function transformar(
  db: pg.Client,
  archivo: string,
  reemplazar: boolean,
  rutaCsv: string,
) {
  await db.query("BEGIN");
  try {
    if (reemplazar) await db.query("DELETE FROM prestamo_heredado");
    await db.query(CLASIFICAR);

    const cuentas: Record<string, Record<string, number>> = {};
    for (const tabla of TABLAS) {
      const { rows } = await db.query<Record<string, number>>(
        `SELECT (SELECT count(*) FROM legacy.${tabla})::int AS leidas,
          count(*) FILTER (WHERE destino = 'sin_titulo')::int AS "sinTitulo",
          count(*) FILTER (WHERE destino = 'fechas_invertidas')::int AS "fechasInvertidas",
          count(*) FILTER (WHERE destino = 'duplicada')::int AS duplicadas,
          count(*) FILTER (WHERE destino = 'apartada')::int AS "apartadasSinRecoger"
        FROM fila WHERE tabla = $1`,
        [tabla],
      );
      const { leidas, ...fuera } = rows[0];
      const insertadas = (await db.query(INSERTAR, [tabla])).rowCount ?? 0;
      const suma = Object.values(fuera).reduce((a, b) => a + b, insertadas);
      if (suma !== leidas)
        throw new Error(
          `Las cuentas de \`${tabla}\` no cuadran: ${leidas} filas leídas y ${suma} clasificadas. No se guardó nada: revisa si el dump trae códigos, estados o fechas vacías que no están en el diseño`,
        );
      cuentas[tabla] = { leidas, insertadas, ...fuera };
    }

    const { rows: totales } = await db.query(`
      SELECT count(*)::int AS "prestamosMigrados", count(ejemplar_id)::int AS "conEjemplar",
        count(*) FILTER (WHERE ejemplar_id IS NULL)::int AS "soloTitulo",
        count(*) FILTER (WHERE devuelto_en IS NULL)::int AS "sinDevolucion",
        count(DISTINCT titulo_id)::int AS "titulosConHistorial"
      FROM prestamo_heredado`);
    const { rows: conflictos } = await db.query<{
      tipo: string;
      folio: number | null;
      utm: string | null;
      n: number;
      detalle: string;
    }>(CONFLICTOS);
    const porTipo: Record<string, number> = {};
    for (const { tipo } of conflictos) porTipo[tipo] = (porTipo[tipo] ?? 0) + 1;

    const resultado = {
      ...cuentas,
      ...totales[0],
      conflictos: porTipo,
      archivoConflictos: rutaCsv,
    };
    await db.query(
      "INSERT INTO bitacora (accion, entidad, despues) VALUES ('importar', 'prestamo_heredado', $1)",
      [JSON.stringify({ ...resultado, archivo })],
    );
    await db.query("COMMIT");
    escribirCsv(
      rutaCsv,
      "tipo,folio,utm,n,detalle",
      conflictos.map((c) =>
        [c.tipo, c.folio, c.utm, c.n, c.detalle].map((v) => String(v ?? "")),
      ),
    );
    console.log(JSON.stringify(resultado, null, 2));
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  }
}

// ---------- Programa ----------

const args = process.argv.slice(2);
const ruta = args.find((a) => !a.startsWith("--"));
if (!ruta) {
  console.error("Uso: pnpm migracion:prestamos <ruta-del-dump> [--reemplazar]");
  process.exit(1);
}
const reemplazar = args.includes("--reemplazar");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await comprobar(db, reemplazar);
  await cargarLegacy(db, ruta, TABLAS, DATOS_PERSONALES);
  await transformar(
    db,
    basename(ruta),
    reemplazar,
    join(dirname(ruta), `${basename(ruta, ".sql")}.prestamos.conflictos.csv`),
  );
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.query("DROP SCHEMA IF EXISTS legacy CASCADE");
  await db.end();
}
