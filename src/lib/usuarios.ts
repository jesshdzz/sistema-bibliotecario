import { and, asc, count, eq, inArray, ne, or, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  ESTADOS_VIVOS,
  type EstadoPrestamo,
  esTrabajador,
  TIPOS_TRABAJADOR,
  TIPOS_USUARIO,
} from "./biblioteca";
import { getCarreras } from "./carreras";
import type { Errores } from "./catalogo";
import { contiene, textoBuscado } from "./formatos";
import { estadoVisible } from "./prestamos";
import { type Carreras, datosRegistro } from "./registro";

export type Rol = (typeof schema.rolUsuario.enumValues)[number];
export type TipoUsuario = (typeof schema.tipoUsuario.enumValues)[number];
export type DatosTipo = {
  tipoSolicitado: TipoUsuario;
  matricula: string | null;
  carrera: string | null;
  semestre: number | null;
  numeroTrabajador: string | null;
};

// ---------- Validación pura (sin BD) ----------

/** Lo corregido en ventanilla, con las reglas del registro pero sin la del correo institucional. */
export function datosTipo(
  entrada: Record<string, unknown>,
  carreras: Carreras,
): { datos: DatosTipo } | { error: string; campo?: string } {
  const s = entrada.semestre;
  // Del formulario llega texto: vacío es ausente.
  const semestre = s == null || s === "" ? undefined : Number(s);
  if (Number.isNaN(semestre))
    return { error: "El semestre debe ser un número.", campo: "semestre" };
  return datosRegistro({ ...entrada, semestre }, { dominios: null, carreras });
}

/** Error al cambiar un rol, o null si se permite. */
export function reglaRol({
  actorId,
  objetivoId,
  rolActual,
  rolNuevo,
  administradores,
}: {
  actorId: string;
  objetivoId: string;
  rolActual: Rol;
  rolNuevo: Rol;
  administradores: number;
}): string | null {
  if (rolActual !== "administrador" || rolNuevo === "administrador")
    return null;
  if (actorId === objetivoId)
    return "No puedes quitarte tu propio rol de administrador.";
  if (administradores <= 1) return "Debe quedar al menos un administrador.";
  return null;
}

/** «Alumno · 2021020304 · Ingeniería en Computación · 5.º semestre», con los datos de ese tipo: el declarado o el validado. */
export function resumenUsuario(
  u: FilaUsuario,
  carreras: Carreras,
  tipo: TipoUsuario,
) {
  const partes: (string | number | null)[] = [TIPOS_USUARIO[tipo]];
  if (tipo === "alumno")
    partes.push(
      u.matricula,
      u.carrera && (carreras.get(u.carrera)?.etiqueta ?? u.carrera),
      u.semestre && `${u.semestre}.º semestre`,
    );
  if (esTrabajador(tipo))
    partes.push(u.numeroTrabajador && `Nº ${u.numeroTrabajador}`);
  return partes.filter(Boolean).join(" · ");
}

// ---------- Servicio (BD) ----------

const { user, bitacora, prestamo } = schema;

export type FilaUsuario = {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  tipoUsuario: TipoUsuario;
  tipoSolicitado: TipoUsuario;
  matricula: string | null;
  numeroTrabajador: string | null;
  carrera: string | null;
  semestre: number | null;
};
type Resultado = { id: string } | { errores: Errores };

const COLUMNAS = {
  id: user.id,
  nombre: user.name,
  correo: user.email,
  rol: user.rol,
  tipoUsuario: user.tipoUsuario,
  tipoSolicitado: user.tipoSolicitado,
  matricula: user.matricula,
  numeroTrabajador: user.numeroTrabajador,
  carrera: user.carrera,
  semestre: user.semestre,
};

const esRol = (v: unknown): v is Rol =>
  (schema.rolUsuario.enumValues as readonly unknown[]).includes(v);

export async function buscarUsuarios({
  q,
  rol,
  pendientes,
  pagina,
  porPagina = 50,
}: {
  q?: string;
  rol?: string;
  pendientes: boolean;
  pagina: number;
  porPagina?: number;
}): Promise<{
  filas: (FilaUsuario & {
    prestamo: { folio: number; estado: EstadoPrestamo } | null;
  })[];
  total: number;
}> {
  const texto = textoBuscado(q);
  const donde = and(
    ...texto
      .split(/\s+/)
      .filter(Boolean)
      .map(
        (palabra) =>
          sql`normalizar(concat_ws(' ', ${user.name}, ${user.email}, ${user.matricula}, ${user.numeroTrabajador})) like normalizar(${contiene(palabra)})`,
      ),
    esRol(rol) ? eq(user.rol, rol) : undefined,
    pendientes ? ne(user.tipoSolicitado, user.tipoUsuario) : undefined,
  );
  const filas = await db
    .select({
      ...COLUMNAS,
      prestamo: { folio: prestamo.folio, estado: estadoVisible() },
    })
    .from(user)
    .leftJoin(
      prestamo,
      and(
        eq(prestamo.usuarioId, user.id),
        inArray(estadoVisible(), ESTADOS_VIVOS),
      ),
    )
    .where(donde)
    .orderBy(
      sql`${texto} in (coalesce(${user.matricula}, ''), coalesce(${user.numeroTrabajador}, '')) and ${texto} <> '' desc`,
      asc(user.name),
      asc(user.email),
    )
    .limit(porPagina)
    .offset((Math.max(1, pagina) - 1) * porPagina);
  const [{ total }] = await db
    .select({ total: count() })
    .from(user)
    .where(donde);
  return { filas, total };
}

export async function obtenerUsuario(
  id: string,
): Promise<FilaUsuario | undefined> {
  const [fila] = await db.select(COLUMNAS).from(user).where(eq(user.id, id));
  return fila;
}

export async function personaPorMatricula(
  matricula: string,
): Promise<{ id: string; nombre: string } | undefined> {
  const [persona] = await db
    .select({ id: user.id, nombre: user.name })
    .from(user)
    .where(eq(user.matricula, matricula));
  return persona;
}

const CAMPOS_TIPO = new Set([
  "matricula",
  "carrera",
  "semestre",
  "numeroTrabajador",
]);

const INDICE_CAMPO: Record<string, "matricula" | "numeroTrabajador"> = {
  user_matricula_alumno_uidx: "matricula",
  user_numero_trabajador_uidx: "numeroTrabajador",
};

export async function validarTipo({
  id,
  entrada,
  usuarioId,
}: {
  id: string;
  entrada: Record<string, unknown>;
  usuarioId: string;
}): Promise<Resultado> {
  if (id === usuarioId)
    return {
      errores: { form: "Otra persona del personal debe validar tu cuenta." },
    };
  const cuenta = await obtenerUsuario(id);
  const r = datosTipo(entrada, await getCarreras(cuenta?.carrera));
  if ("error" in r)
    return {
      errores: {
        [r.campo && CAMPOS_TIPO.has(r.campo) ? r.campo : "form"]: r.error,
      },
    };
  const despues = { tipoUsuario: r.datos.tipoSolicitado, ...r.datos };
  try {
    return await db.transaction(async (tx): Promise<Resultado> => {
      const [antes] = await tx
        .select({
          tipoUsuario: user.tipoUsuario,
          tipoSolicitado: user.tipoSolicitado,
          matricula: user.matricula,
          carrera: user.carrera,
          semestre: user.semestre,
          numeroTrabajador: user.numeroTrabajador,
        })
        .from(user)
        .where(eq(user.id, id))
        .for("no key update");
      if (!antes) return { errores: { form: "La cuenta no existe." } };
      const iguales = (Object.keys(despues) as (keyof typeof despues)[]).every(
        (k) => antes[k] === despues[k],
      );
      if (iguales) return { id };
      await tx.update(user).set(despues).where(eq(user.id, id));
      await tx.insert(bitacora).values({
        usuarioId,
        accion: "validar_tipo",
        entidad: "user",
        entidadId: id,
        antes,
        despues,
      });
      return { id };
    });
  } catch (e) {
    // Drizzle envuelve el error de pg en DrizzleQueryError (.cause).
    const c = ((e as { cause?: unknown })?.cause ?? e) as {
      code?: string;
      constraint?: string;
    };
    const campo = c.code === "23505" && INDICE_CAMPO[c.constraint ?? ""];
    if (!campo) throw e;
    const [otra] = await db
      .select({ nombre: user.name, correo: user.email })
      .from(user)
      .where(
        campo === "matricula"
          ? and(
              eq(user.tipoUsuario, "alumno"),
              eq(user.matricula, despues.matricula ?? ""),
            )
          : and(
              inArray(user.tipoUsuario, TIPOS_TRABAJADOR),
              eq(user.numeroTrabajador, despues.numeroTrabajador ?? ""),
            ),
      );
    return {
      errores: {
        [campo]: otra
          ? `Ya está validada en la cuenta de ${otra.nombre} (${otra.correo}).`
          : "Ya está validada en otra cuenta.",
      },
    };
  }
}

export async function cambiarRol({
  id,
  rol,
  usuarioId,
}: {
  id: string;
  rol: string;
  usuarioId: string;
}): Promise<Resultado> {
  if (!esRol(rol)) return { errores: { rol: "Elige un rol válido." } };
  return db.transaction(async (tx): Promise<Resultado> => {
    // Un solo bloqueo, ordenado: la cuenta y los administradores, sin interbloqueos entre dos cambios a la vez.
    // «no key update» no choca con el FOR KEY SHARE que toma la llave foránea de bitacora (validarTipo a la vez).
    const filas = await tx
      .select({ id: user.id, rol: user.rol })
      .from(user)
      .where(or(eq(user.id, id), eq(user.rol, "administrador")))
      .orderBy(asc(user.id))
      .for("no key update");
    const cuenta = filas.find((f) => f.id === id);
    if (!cuenta) return { errores: { form: "La cuenta no existe." } };
    if (cuenta.rol === rol) return { id };
    const error = reglaRol({
      actorId: usuarioId,
      objetivoId: id,
      rolActual: cuenta.rol,
      rolNuevo: rol,
      administradores: filas.filter((f) => f.rol === "administrador").length,
    });
    if (error) return { errores: { rol: error } };
    await tx.update(user).set({ rol }).where(eq(user.id, id));
    await tx.insert(bitacora).values({
      usuarioId,
      accion: "cambiar_rol",
      entidad: "user",
      entidadId: id,
      antes: { rol: cuenta.rol },
      despues: { rol },
    });
    return { id };
  });
}
