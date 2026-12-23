import { type SQL, sql } from "drizzle-orm";
import { db } from "@/db";

/** La base o una transacción. */
type Con = Pick<typeof db, "execute">;

export type Disponibles = {
  siguiente: number;
  libres: { numero: number; deBaja: boolean }[];
};

const MAX_LIBRES = 500;

// `case` y no `where`: PostgreSQL puede convertir antes de filtrar y fallar con un UTM con letras.
const UTM_NUMERICO = sql`case when numero_utm ~ '^[0-9]{1,9}$' then numero_utm::int end`;

const apartados = (tipo: "ficha" | "utm") =>
  sql`select numero from numero_apartado where tipo = ${tipo}`;

async function numero(con: Con, consulta: SQL) {
  const { rows } = await con.execute<{ n: number }>(consulta);
  return rows[0].n;
}

/** La que asignaría la base a un título sin ficha elegida. */
export const siguienteFicha = (con: Con = db) =>
  numero(
    con,
    sql`select (last_value + is_called::int)::int as n from titulo_numero_ficha_seq`,
  );

/**
 * El que sigue al mayor vigente o en conflicto, sin repetir uno dado de baja. Una baja muy por encima no
 * cuenta: es la forma de deshacer un UTM mal tecleado sin que la numeración salte para siempre.
 */
export const siguienteUtm = (con: Con = db) =>
  numero(
    con,
    sql`
      with bajas as (select ${UTM_NUMERICO} as n from ejemplar where estado = 'baja'),
      mayor as (
        select coalesce(max(n), 0) as n
        from (select ${UTM_NUMERICO} from ejemplar where estado <> 'baja' union all ${apartados("utm")}) u(n)
      )
      select min(c.n) as n
      from (
        select n + 1 as n from mayor
        union select bajas.n + 1 from bajas, mayor where bajas.n > mayor.n
      ) c
      where not exists (select 1 from bajas where bajas.n = c.n)`,
  );

/** Los huecos entre `usados` (una columna) hasta antes de `siguiente`, de menor a mayor. */
async function libres(usados: SQL, siguiente: number) {
  // Por rangos: generar toda la serie costaría caro si un UTM mal tecleado deja un hueco enorme.
  const { rows } = await db.execute<{ numero: number; deBaja: boolean }>(sql`
    select n as numero,
      n::text in (select numero_utm from ejemplar where estado = 'baja') as "deBaja"
    from (
      select * from (
        select n + 1 as desde, lead(n) over (order by n) - 1 as hasta
        from (
          select 0 as n
          union select n from (${usados}) u(n) where n is not null
          union select ${siguiente}::int
        ) x
      ) h
      where hasta >= desde
      -- Cada hueco da al menos un número. Sin este límite, PostgreSQL estima millones de filas y tarda 6 veces más.
      order by desde limit ${MAX_LIBRES}
    ) r
    cross join lateral generate_series(desde, least(hasta, desde + ${MAX_LIBRES - 1})) n
    order by n limit ${MAX_LIBRES}`);
  return rows;
}

export async function fichasDisponibles(): Promise<Disponibles> {
  const siguiente = await siguienteFicha();
  const filas = await libres(
    sql`select numero_ficha from titulo union all ${apartados("ficha")}`,
    siguiente,
  );
  // Las bajas son de ejemplares: una ficha con el mismo número no tiene que ver.
  return {
    siguiente,
    libres: filas.map((f) => ({ numero: f.numero, deBaja: false })),
  };
}

export async function utmsDisponibles(): Promise<Disponibles> {
  const siguiente = await siguienteUtm();
  return {
    siguiente,
    libres: await libres(
      sql`select ${UTM_NUMERICO} from ejemplar where estado <> 'baja' union all ${apartados("utm")}`,
      siguiente,
    ),
  };
}

/** Los UTM que dejarían números sin usar, con el que seguía. No importa el orden en que se capturaron. */
export function saltosUtm(utms: string[], siguiente: number) {
  let sigue = siguiente;
  return utms
    .filter((u) => /^\d+$/.test(u))
    .sort((a, b) => Number(a) - Number(b))
    .flatMap((utm) => {
      if (Number(utm) === sigue) sigue++;
      else if (Number(utm) > sigue) return [{ utm, siguiente: sigue }];
      return [];
    });
}
