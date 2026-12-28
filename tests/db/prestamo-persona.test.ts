import { afterAll, beforeAll, expect, it } from "vitest";
import { baseAntesDe } from "./base";

// Como en producción: la 0025 entera en una transacción, con préstamos ya entregados.
let { cliente, aplicar } = {} as Awaited<ReturnType<typeof baseAntesDe>>;

beforeAll(async () => {
  ({ cliente, aplicar } = await baseAntesDe("0025_prestamo_persona.sql"));
});
afterAll(() => cliente.end());

const enTransaccion = async (fn: () => Promise<unknown>) => {
  await cliente.query("begin");
  try {
    await fn();
    await cliente.query("commit");
  } catch (e) {
    await cliente.query("rollback");
    throw e;
  }
};

let n = 0;
/** Un préstamo entregado y, si se pide, lo que `entregar` anotó de la persona en la bitácora. */
const entregado = (anotado?: object) =>
  enTransaccion(async () => {
    const id = `u${++n}`;
    await cliente.query(
      `insert into "user" (id, name, email, tipo_usuario) values ($1, $1, $1 || '@example.com', 'publico')`,
      [id],
    );
    const { rows } = await cliente.query(
      `with t as (insert into titulo (titulo, categoria_id) select 'Prueba', id from categoria limit 1 returning id),
        e as (insert into ejemplar (titulo_id, numero_utm) select id, $1 from t returning id),
        p as (insert into prestamo (usuario_id, modalidad, estado, activado_en, vence_en) values ($1, 'sala', 'activo', now(), now()) returning id)
      insert into prestamo_item (prestamo_id, ejemplar_id) select p.id, e.id from p, e returning prestamo_id`,
      [id],
    );
    if (anotado)
      await cliente.query(
        `insert into bitacora (accion, entidad, entidad_id, despues) values
          ('entregar', 'prestamo', $1, $2), ('devolver', 'prestamo', $1, '{"tipoUsuario": "empleado"}')`,
        [rows[0].prestamo_id, anotado],
      );
  });

it("los préstamos ya entregados reciben los datos que guardó la bitácora", async () => {
  await entregado({ tipoUsuario: "alumno", carrera: "ICO", semestre: 7 });
  await entregado({ tipoUsuario: "profesor", carrera: null, semestre: null });

  await enTransaccion(aplicar);

  const { rows } = await cliente.query({
    text: "select tipo_usuario, carrera, semestre from prestamo order by folio",
    rowMode: "array",
  });
  expect(rows).toEqual([
    ["alumno", "ICO", 7],
    ["profesor", null, null],
  ]);
  // Ya no se puede guardar uno entregado sin el dato.
  await expect(entregado()).rejects.toMatchObject({
    constraint: "prestamo_entregado_con_tipo",
  });
});
