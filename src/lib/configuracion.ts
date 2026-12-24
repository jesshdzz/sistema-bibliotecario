import { isDeepStrictEqual } from "node:util";
import { asc, between, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { CATEGORIA_TESIS, normalizar } from "./biblioteca";
import { type Aviso, type Errores, faltaConfirmar } from "./catalogo";
import { admite } from "./formatos";
import {
  type Cambios,
  type Clave,
  PARAMETROS,
  type Parametros,
  valorDe,
} from "./parametros";
import { sumarDias } from "./plazos";

/** Catálogos de `catalogo_valor` que se editan en la configuración; la clave es la ruta. */
export const CATALOGOS = {
  carreras: {
    catalogo: "carrera",
    titulo: "Carreras",
    descripcion:
      "Se eligen al registrarse y al capturar una tesis. Desactiva las que cierren.",
  },
  idiomas: {
    catalogo: "idioma",
    titulo: "Idiomas",
    descripcion: "Se eligen al capturar un título y sirven para filtrar.",
  },
  paises: {
    catalogo: "pais",
    titulo: "Países",
    descripcion: "País de publicación, se elige al capturar un título.",
  },
  obtenciones: {
    catalogo: "obtencion",
    titulo: "Formas de obtención",
    descripcion: "Cómo llegó cada ejemplar a la biblioteca.",
  },
} as const;
export type Catalogo = (typeof CATALOGOS)[keyof typeof CATALOGOS]["catalogo"];

// ---------- Validación pura (sin BD) ----------

type DatosValor = {
  etiqueta: string;
  /** Vacío: conserva el que tenía o, si es nuevo, va al final. */
  orden: number | null;
  activo: boolean;
  /** Solo carreras; null usa el semestre máximo general. */
  semestreMax?: number | null;
};

// `datos` solo es utilizable si `errores` viene vacío.
export function validarValor(
  entrada: Record<string, unknown>,
  catalogo: Catalogo | "categoria",
): { datos: DatosValor; errores: Errores } {
  const errores: Errores = {};
  const entero = (campo: string, min: number, max: number) => {
    const t = String(entrada[campo] ?? "").trim();
    if (!t) return null;
    const n = /^\d+$/.test(t) ? Number(t) : Number.NaN;
    if (n >= min && n <= max) return n;
    errores[campo] = `Escribe un número entero de ${min} a ${max}.`;
    return null;
  };
  const etiqueta = String(entrada.etiqueta ?? "").trim();
  if (!etiqueta) errores.etiqueta = "Escribe un nombre.";
  else if (etiqueta.length > 120)
    errores.etiqueta = "Usa 120 caracteres como máximo.";
  else if (catalogo !== "categoria" && !admite("nombre", etiqueta))
    errores.etiqueta = "Usa solo letras, sin números ni símbolos.";
  return {
    datos: {
      etiqueta,
      orden: entero("orden", 0, 9999),
      activo: !!entrada.activo,
      ...(catalogo === "carrera" && {
        semestreMax: entero("semestreMax", 1, 20),
      }),
    },
    errores,
  };
}

/** Código que le toca a un valor, o null si no es válido. Es lo que guardan títulos y cuentas. */
export function codigoDe(
  catalogo: Catalogo,
  entrada: Record<string, unknown>,
): string | null {
  if (catalogo === "carrera") {
    const codigo = String(entrada.codigo ?? "").trim();
    return /^\d{1,10}$/.test(codigo) ? codigo : null;
  }
  return (
    normalizar(String(entrada.etiqueta ?? ""))
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || null
  );
}

const minutos = (hora: string) =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
const hora = (min: number) =>
  [Math.floor(min / 60), min % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");

export const avisosHorario = (
  horario: Parametros["biblioteca.horario"],
  ventanaMin: number,
): Aviso[] =>
  horario.flatMap(({ desde, hasta, fin }, i) => {
    const hay = minutos(fin) - minutos(hasta);
    if (hay >= ventanaMin) return [];
    const antes = minutos(fin) - ventanaMin;
    const remedio =
      antes > minutos(desde)
        ? `termina las solicitudes a las ${hora(antes)}`
        : "pon un cierre más tarde";
    return {
      texto: `Bloque ${i + 1}: quien pida al final tendrá ${hay} ${hay === 1 ? "minuto" : "minutos"} para recoger, no ${ventanaMin}. Para dar los ${ventanaMin}, ${remedio}.`,
    };
  });

type NoHabil = { fecha: string; motivo: string };
type Rango = { del: string; al: string; motivo: string };
export type GrupoNoHabil = Rango & { dias: number };

// `datos` solo es utilizable si `errores` viene vacío.
export function validarRango(entrada: Record<string, unknown>): {
  datos: Rango;
  errores: Errores;
} {
  const errores: Errores = {};
  const texto = (campo: string) => String(entrada[campo] ?? "").trim();
  const del = texto("del");
  const al = texto("al");
  // Un solo día: basta con «Del».
  const datos = { del, al: al || del, motivo: texto("motivo") };
  for (const campo of al ? (["del", "al"] as const) : (["del"] as const))
    if (!z.iso.date().safeParse(datos[campo]).success)
      errores[campo] = "Escribe una fecha válida.";
    // Al teclear «26», el navegador manda el año 0026.
    else if (datos[campo] < "2000" || datos[campo] > "2100-12-31")
      errores[campo] = "Revisa el año: va de 2000 a 2100.";
  if (!errores.del && !errores.al) {
    if (datos.al < datos.del) errores.al = "No puede ser anterior a «Del».";
    // Un año mal escrito llenaría la tabla.
    else if (datos.al > sumarDias(datos.del, 365))
      errores.al = "Captura 366 días como máximo.";
  }
  if (!datos.motivo) errores.motivo = "Escribe el motivo.";
  else if (datos.motivo.length > 120)
    errores.motivo = "Usa 120 caracteres como máximo.";
  return { datos, errores };
}

/** Junta las fechas seguidas con el mismo motivo; `filas` viene en orden de fecha. */
export function agruparNoHabiles(filas: NoHabil[]): GrupoNoHabil[] {
  const grupos: GrupoNoHabil[] = [];
  for (const { fecha, motivo } of filas) {
    const ultimo = grupos.at(-1);
    if (ultimo?.motivo === motivo && sumarDias(ultimo.al, 1) === fecha) {
      ultimo.al = fecha;
      ultimo.dias++;
    } else grupos.push({ del: fecha, al: fecha, motivo, dias: 1 });
  }
  return grupos;
}

const FECHA_LARGA = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "long",
  timeZone: "UTC",
});

export function textoRango(del: string, al: string): string {
  const [inicio, fin] = [del, al].map((f) => FECHA_LARGA.format(new Date(f)));
  return del === al ? inicio : `Del ${inicio} al ${fin}`;
}

// ---------- Servicio (BD) ----------

const {
  bitacora,
  catalogoValor,
  categoria,
  diaNoHabil,
  parametro,
  titulo,
  user,
} = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Resultado = { errores?: Errores; avisos?: Aviso[] };

// Deshace la transacción y devuelve los errores, o los avisos por confirmar, al formulario.
class Rechazo extends Error {
  constructor(
    readonly errores: Errores,
    readonly avisos?: Aviso[],
  ) {
    super("configuración rechazada");
  }
}

async function enTransaccion(
  fn: (tx: Tx) => Promise<void>,
): Promise<Resultado> {
  try {
    await db.transaction(async (tx) => {
      // De uno en uno: dos personas a la vez podrían pisar el mismo parámetro o repetir un valor.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('configuracion'))`,
      );
      await fn(tx);
    });
    return {};
  } catch (e) {
    if (e instanceof Rechazo)
      return e.avisos ? { avisos: e.avisos } : { errores: e.errores };
    throw e;
  }
}

async function leer<K extends Clave>(tx: Tx, clave: K) {
  const [fila] = await tx
    .select({ valor: parametro.valor })
    .from(parametro)
    .where(eq(parametro.clave, clave));
  return valorDe(clave, fila?.valor);
}

/**
 * Guarda un parámetro y lo anota en la bitácora; si el valor no es válido, devuelve los errores.
 * Los del horario dicen su bloque y su campo: «biblioteca.horario.1.fin».
 */
async function aplicar<K extends Clave>(
  tx: Tx,
  clave: K,
  cambio: (actual: Parametros[K]) => unknown,
  usuarioId: string,
): Promise<Errores> {
  const antes = await leer(tx, clave);
  const r = PARAMETROS[clave].esquema.safeParse(cambio(antes));
  if (!r.success) {
    const errores: Errores = {};
    for (const { path, message } of r.error.issues) {
      const ruta = clave === "biblioteca.horario" ? path.slice(0, 2) : [];
      errores[[clave, ...ruta].join(".")] ??= message;
    }
    return errores;
  }
  if (isDeepStrictEqual(antes, r.data)) return {};
  const nuevo = {
    valor: r.data,
    actualizadoPor: usuarioId,
    actualizadoEn: new Date(),
  };
  await tx
    .insert(parametro)
    .values({ clave, ...nuevo })
    .onConflictDoUpdate({ target: parametro.clave, set: nuevo });
  await tx.insert(bitacora).values({
    usuarioId,
    accion: "configurar",
    entidad: "parametro",
    entidadId: clave,
    antes,
    despues: r.data,
  });
  return {};
}

export function guardarParametros(
  cambios: Cambios,
  usuarioId: string,
  confirmar: string[] = [],
): Promise<Resultado> {
  return enTransaccion(async (tx) => {
    const errores: Errores = {};
    for (const clave of Object.keys(cambios) as Clave[]) {
      const cambio = cambios[clave] as (actual: unknown) => unknown;
      Object.assign(errores, await aplicar(tx, clave, cambio, usuarioId));
    }
    if (Object.keys(errores).length) throw new Rechazo(errores);
    if (!cambios["biblioteca.horario"]) return;
    const avisos = avisosHorario(
      await leer(tx, "biblioteca.horario"),
      await leer(tx, "prestamo.ventana_recogida_min"),
    );
    if (faltaConfirmar(avisos, confirmar)) throw new Rechazo({}, avisos);
  });
}

// Comparte las reglas entre categorías y valores: nombre sin repetir y orden al final si no se indica.
function revisarLista(
  filas: { id: string; nombre: string; orden: number; activo: boolean }[],
  id: string | undefined,
  datos: DatosValor,
) {
  const actual = filas.find((f) => f.id === id);
  if (id && !actual) throw new Rechazo({ form: "El valor ya no existe." });
  const repetido = filas.find(
    (f) => f.id !== id && normalizar(f.nombre) === normalizar(datos.etiqueta),
  );
  if (repetido)
    throw new Rechazo({
      etiqueta: `Ya existe «${repetido.nombre}»${repetido.activo ? "" : ", está desactivado"}.`,
    });
  const ultimo = Math.max(0, ...filas.map((f) => f.orden));
  // Si toda la lista está en 0, es alfabética y lo nuevo también.
  return datos.orden ?? actual?.orden ?? (ultimo ? ultimo + 1 : 0);
}

export async function guardarValor({
  catalogo,
  id,
  entrada,
  usuarioId,
}: {
  catalogo: Catalogo;
  id?: string;
  entrada: Record<string, unknown>;
  usuarioId: string;
}): Promise<Resultado> {
  const { datos, errores } = validarValor(entrada, catalogo);

  return enTransaccion(async (tx) => {
    const filas = await tx
      .select()
      .from(catalogoValor)
      .where(eq(catalogoValor.catalogo, catalogo));
    const antes = filas.find((f) => f.id === id);
    // Solo el de las carreras se edita. El que ya tenía letras se conserva mientras no se cambie.
    const conserva =
      antes && (catalogo !== "carrera" || entrada.codigo === antes.codigo);
    const codigo = conserva ? antes.codigo : codigoDe(catalogo, entrada);
    if (codigo === null) {
      if (catalogo === "carrera")
        errores.codigo = "Usa de 1 a 10 dígitos, sin letras ni espacios.";
      else errores.etiqueta ??= "El nombre debe tener letras o números.";
    }
    if (codigo === null || Object.keys(errores).length)
      throw new Rechazo(errores);
    const orden = revisarLista(
      filas.map((f) => ({ ...f, nombre: f.etiqueta })),
      id,
      datos,
    );
    const mismoCodigo = filas.find((f) => f.codigo === codigo && f.id !== id);
    if (mismoCodigo)
      throw new Rechazo({
        [catalogo === "carrera" ? "codigo" : "etiqueta"]:
          `Ya lo usa «${mismoCodigo.etiqueta}».`,
      });

    const nuevo = {
      codigo,
      etiqueta: datos.etiqueta,
      activo: datos.activo,
      orden,
    };
    if (!antes || !isDeepStrictEqual({ ...antes, ...nuevo }, antes)) {
      const [despues] = antes
        ? await tx
            .update(catalogoValor)
            .set(nuevo)
            .where(eq(catalogoValor.id, antes.id))
            .returning()
        : await tx
            .insert(catalogoValor)
            .values({ catalogo, ...nuevo })
            .returning();
      await tx.insert(bitacora).values({
        usuarioId,
        accion: antes ? "editar" : "crear",
        entidad: "catalogo_valor",
        entidadId: despues.id,
        antes,
        despues,
      });
    }
    if (antes && antes.codigo !== codigo) {
      await tx
        .update(user)
        .set({ carrera: codigo })
        .where(eq(user.carrera, antes.codigo));
      await tx
        .update(titulo)
        // La fecha se conserva: nadie editó la ficha, y cambiarla avisaría a quien la tenga abierta.
        .set({ carrera: codigo, actualizadoEn: sql`${titulo.actualizadoEn}` })
        .where(eq(titulo.carrera, antes.codigo));
    }
    const { semestreMax } = datos;
    if (semestreMax !== undefined) {
      const clave = antes?.codigo ?? codigo;
      const [error] = Object.values(
        await aplicar(
          tx,
          "registro.semestre_max",
          ({ por_defecto, por_carrera: { [clave]: _, ...resto } }) => ({
            por_defecto,
            por_carrera:
              semestreMax === null
                ? resto
                : { ...resto, [codigo]: semestreMax },
          }),
          usuarioId,
        ),
      );
      if (error) throw new Rechazo({ semestreMax: error });
    }
  });
}

export async function guardarCategoria({
  id,
  entrada,
  usuarioId,
}: {
  id?: string;
  entrada: Record<string, unknown>;
  usuarioId: string;
}): Promise<Resultado> {
  const { datos, errores } = validarValor(entrada, "categoria");
  if (Object.keys(errores).length) return { errores };
  return enTransaccion(async (tx) => {
    const filas = await tx.select().from(categoria);
    const orden = revisarLista(
      filas.map((f) => ({ ...f, activo: f.activa })),
      id,
      datos,
    );
    const antes = filas.find((f) => f.id === id);
    if (antes?.nombre === CATEGORIA_TESIS && datos.etiqueta !== CATEGORIA_TESIS)
      throw new Rechazo({
        etiqueta:
          "El sistema reconoce las tesis por esta categoría: no se puede renombrar.",
      });
    const nuevo = {
      nombre: datos.etiqueta,
      permiteDomicilio: !!entrada.permiteDomicilio,
      permiteFotocopia: !!entrada.permiteFotocopia,
      activa: datos.activo,
      orden,
    };
    if (antes && isDeepStrictEqual({ ...antes, ...nuevo }, antes)) return;
    const [despues] = antes
      ? await tx
          .update(categoria)
          .set(nuevo)
          .where(eq(categoria.id, antes.id))
          .returning()
      : await tx.insert(categoria).values(nuevo).returning();
    await tx.insert(bitacora).values({
      usuarioId,
      accion: antes ? "editar" : "crear",
      entidad: "categoria",
      entidadId: despues.id,
      antes,
      despues,
    });
  });
}

// shortcut: no recalcula préstamos; hacerlo aquí, con la función de cambios de estado, antes de registrar el primer préstamo (spec 03, Plazos).
/** Las fechas que ya estaban conservan su motivo y se cuentan en `repetidos`. */
export async function agregarNoHabiles({
  entrada,
  usuarioId,
}: {
  entrada: Record<string, unknown>;
  usuarioId: string;
}): Promise<Resultado & { agregados?: number; repetidos?: number }> {
  const { datos, errores } = validarRango(entrada);
  if (Object.keys(errores).length) return { errores };
  const { del, al, motivo } = datos;
  const filas: NoHabil[] = [];
  for (let fecha = del; fecha <= al; fecha = sumarDias(fecha, 1))
    filas.push({ fecha, motivo });

  let agregados = 0;
  const r = await enTransaccion(async (tx) => {
    const nuevas = await tx
      .insert(diaNoHabil)
      .values(filas)
      .onConflictDoNothing()
      .returning({ fecha: diaNoHabil.fecha });
    if (!nuevas.length)
      throw new Rechazo({ form: "Esos días ya estaban capturados." });
    agregados = nuevas.length;
    await tx.insert(bitacora).values({
      usuarioId,
      accion: "crear",
      entidad: "dia_no_habil",
      entidadId: del,
      despues: { ...datos, fechas: nuevas.map((n) => n.fecha) },
    });
  });
  return r.errores ? r : { agregados, repetidos: filas.length - agregados };
}

/** Quita todas las fechas guardadas de `del` a `al`. */
export async function quitarNoHabiles({
  del,
  al,
  usuarioId,
}: {
  del: string;
  al: string;
  usuarioId: string;
}): Promise<Resultado & { quitados?: number }> {
  let quitados = 0;
  const r = await enTransaccion(async (tx) => {
    const quitadas = await tx
      .delete(diaNoHabil)
      .where(between(diaNoHabil.fecha, del, al))
      .returning();
    if (!quitadas.length)
      throw new Rechazo({ form: "Esos días ya no están en la lista." });
    quitados = quitadas.length;
    await tx.insert(bitacora).values({
      usuarioId,
      accion: "eliminar",
      entidad: "dia_no_habil",
      entidadId: del,
      antes: quitadas.sort((a, b) => a.fecha.localeCompare(b.fecha)),
    });
  });
  return r.errores ? r : { quitados };
}

export const listarNoHabiles = () =>
  db.select().from(diaNoHabil).orderBy(asc(diaNoHabil.fecha));

export const listarValores = (catalogo: Catalogo) =>
  db
    .select()
    .from(catalogoValor)
    .where(eq(catalogoValor.catalogo, catalogo))
    .orderBy(asc(catalogoValor.orden), asc(catalogoValor.etiqueta));

export const listarCategorias = () =>
  db.select().from(categoria).orderBy(asc(categoria.orden), categoria.nombre);
