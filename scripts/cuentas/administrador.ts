// Cuenta inicial del personal: da el rol `administrador` a una cuenta ya registrada.
// Uso: pnpm cuenta:administrador <correo>
// La persona se registra antes en /registro: la contraseña solo la maneja better-auth.
import pg from "pg";

const correo = process.argv[2]?.trim().toLowerCase(); // better-auth guarda el correo en minúsculas
if (!correo) {
  console.error("Uso: pnpm cuenta:administrador <correo>");
  process.exit(1);
}

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  await db.query("BEGIN");
  const { rows } = await db.query<{ id: string; rol: string }>(
    'SELECT id, rol FROM "user" WHERE email = $1 FOR UPDATE',
    [correo],
  );
  const cuenta = rows[0];
  if (!cuenta) {
    console.error(
      `No hay una cuenta con el correo ${correo}: regístrala primero en /registro`,
    );
    process.exitCode = 1;
  } else if (cuenta.rol === "administrador") {
    console.log(`${correo} ya es administrador`);
  } else {
    await db.query(
      `UPDATE "user" SET rol = 'administrador', updated_at = now() WHERE id = $1`,
      [cuenta.id],
    );
    // usuario_id nulo: el cambio lo hizo el sistema, no una sesión
    await db.query(
      "INSERT INTO bitacora (accion, entidad, entidad_id, antes, despues) VALUES ('cambiar_rol', 'user', $1, $2, $3)",
      [cuenta.id, { rol: cuenta.rol }, { rol: "administrador" }],
    );
    console.log(`${correo} ahora es administrador (antes: ${cuenta.rol})`);
  }
  await db.query("COMMIT");
} catch (e) {
  await db.query("ROLLBACK");
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.end();
}
