import { type SQL, sql } from "drizzle-orm";
import { expect, vi } from "vitest";
import { db } from "@/db";

/**
 * Corre dos operaciones a la vez de verdad: retiene `bloqueo` hasta que las dos esperan por él
 * o entre sí, y lo suelta.
 */
export async function aLaVez<A, B = A>(
  bloqueo: SQL,
  una: () => Promise<A>,
  otra: () => Promise<B>,
) {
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
