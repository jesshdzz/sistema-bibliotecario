import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db, schema } from "@/db";
import { fueraDeHora, nombrarDia } from "./atencion";
import {
  type EstadoEjemplar,
  type EstadoPrestamo,
  laHora,
  MODALIDADES,
  type Modalidad,
  type MotivoCancelacion,
  nombreLibro,
  type Prestamo,
  TIPOS_USUARIO,
} from "./biblioteca";
import { sumarDias } from "./calendario";
import type { Errores } from "./catalogo";
import { contiene, textoBuscado } from "./formatos";
import {
  bloquearConfiguracion,
  getParametros,
  type Parametros,
} from "./parametros";
import {
  abiertoEn,
  ajustarVencimiento,
  fechaLocal,
  inicioDia,
  limiteRecogida,
  type Plazo,
  proximaApertura,
  vencimiento,
} from "./plazos";
import { Rechazo } from "./rechazo";
import type { TipoUsuario } from "./usuarios";

// ---------- Reglas puras: las usan la pantalla, para avisar, y la entrega, para rechazar ----------

/** Por qué ese tipo de usuario no puede pedir esa modalidad, si no puede. */
export const bloqueoModalidad = (
  tipo: TipoUsuario,
  modalidad: Modalidad,
  permitidas: Parametros["usuarios.modalidades_por_tipo"],
) =>
  permitidas[tipo].includes(modalidad)
    ? undefined
    : `Una cuenta de tipo ${TIPOS_USUARIO[tipo]} no puede pedir ${MODALIDADES[modalidad].toLowerCase()}.`;

const EN_USO: Record<Exclude<EstadoEjemplar, "disponible">, string> = {
  apartado: "está apartado",
  prestado: "está en préstamo",
  en_sala: "se está usando en sala",
  no_disponible: "está en reparación o revisión",
  baja: "está dado de baja",
};

type Categoria = {
  categoria: string;
  permiteDomicilio: boolean;
  permiteFotocopia: boolean;
};
type Ejemplar = Categoria & { numeroUtm: string; estado: EstadoEjemplar };

/** `libro` es cómo se le nombra: por su UTM en ventanilla, por su título a la persona (Q16). */
export function bloqueoCategoria(
  libro: string,
  c: Categoria,
  modalidad?: Modalidad,
) {
  const es = `${libro} es de ${c.categoria}:`;
  if (modalidad === "domicilio" && !c.permiteDomicilio)
    return `${es} no sale a domicilio.`;
  if (modalidad === "fotocopia" && !c.permiteFotocopia)
    return `${es} no se puede fotocopiar.`;
}

/** Por qué no se puede prestar un ejemplar, si no se puede. Sin modalidad solo revisa que esté disponible. */
export function bloqueoEjemplar(
  e: Ejemplar,
  modalidad?: Modalidad,
): string | undefined {
  if (e.estado !== "disponible")
    return `El ${e.numeroUtm} ${EN_USO[e.estado]}.`;
  return bloqueoCategoria(`El ${e.numeroUtm}`, e, modalidad);
}

type DatosSolicitante = {
  tipoUsuario: TipoUsuario;
  /** El que declaró; distinto mientras no se valide su credencial. */
  tipoSolicitado: TipoUsuario | null;
  vivo?: { folio: number; estado: EstadoPrestamo };
  /** Solicitudes de hoy que canceló o no recogió. */
  sinRecoger: number;
  /** Cuándo podrá volver a solicitar si llegó al tope: «mañana» o «el lunes». */
  cuando?: string;
};

/** Por qué no puede solicitar en línea, si no puede. Se le dice antes de que junte los libros. */
export function bloqueoSolicitud(
  { tipoUsuario, tipoSolicitado, vivo, sinRecoger, cuando }: DatosSolicitante,
  parametros: Pick<
    Parametros,
    "usuarios.solicitan_en_linea" | "prestamo.max_sin_recoger_dia"
  >,
): string | undefined {
  const pueden = parametros["usuarios.solicitan_en_linea"];
  if (!pueden.includes(tipoUsuario))
    return tipoSolicitado && pueden.includes(tipoSolicitado)
      ? "Para solicitar en línea falta validar tu credencial. Llévala a ventanilla."
      : `Una cuenta de tipo ${TIPOS_USUARIO[tipoUsuario]} no puede solicitar en línea. Pide los libros en ventanilla.`;
  if (vivo)
    return vivo.estado === "pre_prestamo"
      ? `Ya tienes una solicitud por recoger: folio ${vivo.folio}.`
      : `Primero devuelve los libros del préstamo ${vivo.folio}.`;
  if (sinRecoger >= parametros["prestamo.max_sin_recoger_dia"])
    return `Hoy cancelaste o no recogiste ${sinRecoger} ${sinRecoger === 1 ? "solicitud" : "solicitudes"}. Puedes pedir los libros en ventanilla${cuando ? ` o solicitar en línea ${cuando}` : ""}.`;
}

type Copia = { id: string; tituloId: string; volumen: string | null };

/**
 * Qué ejemplar se entrega por cada apartado: el mismo o, si no, otro del mismo título y tomo. Uno sin
 * número de tomo solo es igual a otro sin número.
 */
export function emparejar<A extends Copia, E extends Copia>(
  apartados: A[],
  entregados: E[],
): { apartado: A; entregado?: E }[] {
  const libres = new Set(entregados);
  const tomar = (sirve: (e: E) => boolean) => {
    const e = [...libres].find(sirve);
    if (e) libres.delete(e);
    return e;
  };
  const exactos = apartados.map((a) => tomar((e) => e.id === a.id));
  return apartados.map((apartado, i) => ({
    apartado,
    entregado:
      exactos[i] ??
      tomar(
        (e) =>
          e.tituloId === apartado.tituloId && e.volumen === apartado.volumen,
      ),
  }));
}

/** Lo que se dice de un libro que se acaba de escanear para entregar una solicitud. */
export function comoEntro<
  C extends Copia & { numeroUtm: string; titulo: string },
>(
  libro: C,
  parejas: { apartado: C; entregado?: C }[],
): { tono: "success" | "warning"; texto: string; detalle: string } {
  const apartado = parejas.find((p) => p.entregado?.id === libro.id)?.apartado;
  if (apartado)
    return {
      tono: "success",
      texto: nombreLibro(libro),
      detalle:
        apartado.id === libro.id
          ? "Es el que se apartó."
          : `Es igual al ${apartado.numeroUtm}, que se apartó. Se lleva este.`,
    };
  const falta = parejas.find(
    (p) => !p.entregado && p.apartado.tituloId === libro.tituloId,
  )?.apartado;
  const tomo = ({ volumen }: C) =>
    volumen === null ? "no tiene número de tomo" : `es el tomo ${volumen}`;
  return falta
    ? {
        tono: "warning",
        texto: `El ${libro.numeroUtm} ${tomo(libro)}, y el que apartó ${tomo(falta)}`,
        detalle: "Entró como otro libro.",
      }
    : {
        tono: "success",
        texto: nombreLibro(libro),
        detalle: "No estaba en la solicitud: entró como libro agregado.",
      };
}

const MAX_IGUALES = 5;
const OPCIONES = new Intl.ListFormat("es", { type: "disjunction" });

/** `iguales`: los números del mismo título y tomo que sí se pueden entregar. */
export const apartadoParaOtra = (utm: string, iguales: string[]) =>
  `El ${utm} está apartado para otra persona. ${cualesSi(iguales)}`;

function cualesSi(iguales: string[]) {
  const mas = iguales.length - MAX_IGUALES;
  const cuales = OPCIONES.format([
    ...iguales.slice(0, MAX_IGUALES).map((u) => `el ${u}`),
    ...(mas > 0 ? [`${mas} más`] : []),
  ]);
  return cuales
    ? `De este título y tomo puedes entregar ${cuales}.`
    : "No hay otro igual disponible.";
}

export const deMas = (maximo: number, puede = "Puede") =>
  `${puede} llevar ${maximo} ${maximo === 1 ? "libro" : "libros"} como máximo.`;
const sinEjemplar = (utm: string) =>
  `No hay ningún ejemplar con el número ${utm}.`;

/** Lo que se dice de un escaneo que no entró. */
export type AvisoEscaneo = {
  utm: string;
  tono: "error" | "warning";
  texto: string;
  detalle: string;
  /** Ningún ejemplar vigente tiene ese número. */
  desconocido?: boolean;
};

const mayuscula = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}`;

/** `iguales` solo hace falta si está apartado para otra persona: `numerosIguales`. */
export function revisarEscaneo<
  E extends Ejemplar & {
    titulo: string;
    volumen?: string | null;
    iguales?: string[];
  },
>(
  utms: string[],
  encontrados: E[],
  maximo: number,
): { libros: E[]; avisos: AvisoEscaneo[] } {
  const libros: E[] = [];
  const avisos: AvisoEscaneo[] = [];
  for (const utm of utms) {
    const libro = encontrados.find((e) => e.numeroUtm === utm);
    if (!libro)
      avisos.push({
        utm,
        tono: "error",
        texto: `No hay ningún libro con el número ${utm}`,
        detalle: "Revisa la etiqueta o búscalo en Libros.",
        desconocido: true,
      });
    else if (libros.includes(libro))
      avisos.push({
        utm,
        tono: "warning",
        texto: "Ya está en la papeleta",
        detalle: nombreLibro(libro),
      });
    else if (libro.estado === "apartado")
      avisos.push({
        utm,
        tono: "error",
        texto: "Está apartado para otra persona",
        detalle: `${nombreLibro(libro)}, ${utm}. ${cualesSi(libro.iguales ?? [])}`,
      });
    else if (libro.estado !== "disponible")
      avisos.push({
        utm,
        tono: "error",
        texto: mayuscula(EN_USO[libro.estado]),
        detalle: `${nombreLibro(libro)}, ${utm}. No entró a la papeleta.`,
      });
    else if (libros.length >= maximo)
      avisos.push({
        utm,
        tono: "error",
        texto: `Ya lleva ${maximo} ${maximo === 1 ? "libro" : "libros"}`,
        detalle: `${nombreLibro(libro)} no entró. Quita uno si prefiere este.`,
      });
    else libros.push(libro);
  }
  return { libros, avisos };
}

// ---------- Servicio (BD) ----------

const {
  bitacora,
  categoria,
  diaNoHabil,
  ejemplar,
  prestamo,
  prestamoItem,
  titulo,
  user,
} = schema;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Con = Pick<typeof db, "select">;
type Fila = typeof prestamo.$inferSelect;
type Devuelto = {
  id: string;
  condicion: "bueno" | "danado";
  nota?: string;
};

const sinRecogerATiempo = () =>
  sql`${prestamo.estado} = 'pre_prestamo' and ${prestamo.limiteRecogida} < now()`;

export const estadoVisible = () =>
  sql<EstadoPrestamo>`case when ${prestamo.estado} = 'activo' and ${prestamo.venceEn} < now() then 'vencido' when ${sinRecogerATiempo()} then 'cancelado' else ${prestamo.estado} end`;

/**
 * El estado de un ejemplar para mostrarlo o filtrarlo: lo apartado por una solicitud vencida ya está
 * disponible, aunque `cerrarVencidas` todavía no lo haya guardado.
 */
export const estadoEjemplarVisible = () =>
  // La subconsulta no menciona al ejemplar de fuera: Drizzle le quita el nombre de la tabla si la consulta solo tiene una.
  sql<EstadoEjemplar>`case when ${ejemplar.estado} = 'apartado' and ${ejemplar.id} in (select i.ejemplar_id from prestamo_item i join prestamo p on p.id = i.prestamo_id where i.vivo and p.estado = 'pre_prestamo' and p.limite_recogida < now()) then 'disponible' else ${ejemplar.estado} end`;

/** Por qué se canceló, también si `cerrarVencidas` todavía no lo ha guardado. */
const motivoVisible = () =>
  sql<MotivoCancelacion | null>`case when ${sinRecogerATiempo()} then 'no_recogida' else ${prestamo.motivoCancelacion} end`;

const rechazar = (mensaje: string): never => {
  throw new Rechazo({ form: mensaje });
};

const REPETIDOS: Record<string, string> = {
  prestamo_un_vivo_por_usuario: "Ya tiene un préstamo sin devolver.",
  prestamo_item_un_vivo_por_ejemplar:
    "Uno de los libros se acaba de prestar. Vuelve a escanearlo.",
};

async function enTransaccion<T>(
  fn: (tx: Tx) => Promise<T>,
): Promise<T | { errores: Errores }> {
  try {
    return await db.transaction(fn);
  } catch (e) {
    if (e instanceof Rechazo) return { errores: e.errores };
    // Drizzle envuelve el error de pg en DrizzleQueryError (.cause).
    const { constraint = "" } = ((e as { cause?: unknown })?.cause ?? e) as {
      constraint?: string;
    };
    const mensaje = REPETIDOS[constraint];
    if (mensaje) return { errores: { form: mensaje } };
    throw e;
  }
}

type Accion = Cambio["accion"] | "credencial";

/** `usuarioId` es nulo si no lo hizo nadie: una solicitud que venció. */
const anotar = (
  tx: Tx,
  usuarioId: string | null,
  accion: Accion,
  prestamoId: string,
  antes: object | null,
  despues: object,
) =>
  tx.insert(bitacora).values({
    usuarioId,
    accion,
    entidad: "prestamo",
    entidadId: prestamoId,
    antes,
    despues,
  });

const bloquearPrestamos = (tx: Tx, donde: SQL | undefined) =>
  tx
    .select()
    .from(prestamo)
    .where(donde)
    .orderBy(asc(prestamo.id))
    .for("no key update");

type Entregado = Pick<
  Fila,
  | "usuarioId"
  | "modalidad"
  | "activadoEn"
  | "venceEn"
  | "credencialRetenida"
  | "tipoUsuario"
  | "carrera"
  | "semestre"
>;
type Cambio =
  | {
      accion: "solicitar";
      datos: Pick<
        Fila,
        "usuarioId" | "modalidad" | "creadoEn" | "limiteRecogida"
      >;
      ejemplares: string[];
    }
  | {
      accion: "entregar";
      datos: Entregado;
      ejemplares: string[];
      /** Sin ella es un préstamo directo. */
      solicitud?: { id: string; apartados: string[]; noEncontrados: string[] };
    }
  | {
      accion: "cancelar";
      prestamoId: string;
      motivo: MotivoCancelacion;
      cerradoEn: Date;
      apartados: string[];
      noEncontrados?: string[];
    }
  | { accion: "corregir_motivo"; prestamoId: string }
  | {
      accion: "devolver";
      prestamoId: string;
      items: (Devuelto & { ejemplarId: string })[];
      credencialEntregada: boolean;
    }
  | { accion: "recalcular"; prestamoId: string; venceEn: Date };

const ponerEstado = async (
  tx: Tx,
  ids: string[],
  datos: Pick<typeof ejemplar.$inferInsert, "estado" | "noEncontradoEn">,
) => {
  if (ids.length)
    await tx.update(ejemplar).set(datos).where(inArray(ejemplar.id, ids));
};

/** Los apartados que no se entregan: vuelven al estante, salvo los que no aparecieron. */
async function soltarApartados(
  tx: Tx,
  apartados: string[],
  noEncontrados: string[],
) {
  await ponerEstado(
    tx,
    apartados.filter((id) => !noEncontrados.includes(id)),
    { estado: "disponible" },
  );
  await ponerEstado(tx, noEncontrados, {
    estado: "no_disponible",
    noEncontradoEn: new Date(),
  });
}

const crearItems = (tx: Tx, prestamoId: string, ejemplares: string[]) =>
  tx
    .insert(prestamoItem)
    .values(ejemplares.map((ejemplarId) => ({ prestamoId, ejemplarId })));

/**
 * El único código que escribe estados de préstamos. Quien lo llama ya tomó los candados y revisó las reglas;
 * aquí solo se comprueba que el préstamo siga en el estado del que parte el cambio.
 */
async function cambiarEstado(
  tx: Tx,
  cambio: Cambio,
  usuarioId: string | null,
): Promise<Fila> {
  if (cambio.accion === "solicitar") {
    const { datos, ejemplares } = cambio;
    const [nuevo] = await tx
      .insert(prestamo)
      .values({ ...datos, estado: "pre_prestamo" })
      .returning();
    await crearItems(tx, nuevo.id, ejemplares);
    await ponerEstado(tx, ejemplares, { estado: "apartado" });
    await anotar(tx, usuarioId, "solicitar", nuevo.id, null, {
      ...nuevo,
      ejemplares,
    });
    return nuevo;
  }

  if (cambio.accion === "entregar") {
    const { datos, ejemplares, solicitud } = cambio;
    const entregado = {
      ...datos,
      estado: "activo",
      atendidoPor: usuarioId,
    } as const;
    let antes: object | null = null;
    let nuevo: Fila;
    if (solicitud) {
      const { id, apartados, noEncontrados } = solicitud;
      const fila = await partirDe(tx, id, "pre_prestamo");
      antes = { ...fila, ejemplares: apartados };
      [nuevo] = await tx
        .update(prestamo)
        .set(entregado)
        .where(eq(prestamo.id, id))
        .returning();
      // Lo que no se llevó no se queda como ítem: cada ítem de un préstamo entregado cuenta como un libro prestado.
      await tx.delete(prestamoItem).where(eq(prestamoItem.prestamoId, id));
      await soltarApartados(
        tx,
        apartados.filter((a) => !ejemplares.includes(a)),
        noEncontrados,
      );
    } else [nuevo] = await tx.insert(prestamo).values(entregado).returning();
    await crearItems(tx, nuevo.id, ejemplares);
    await ponerEstado(tx, ejemplares, {
      // La fotocopiadora está dentro de la biblioteca (Q06).
      estado: datos.modalidad === "domicilio" ? "prestado" : "en_sala",
    });
    await anotar(tx, usuarioId, "entregar", nuevo.id, antes, {
      ...nuevo,
      ejemplares,
      ...(solicitud?.noEncontrados.length && {
        noEncontrados: solicitud.noEncontrados,
      }),
    });
    return nuevo;
  }

  const cambiar = async (datos: Partial<Fila>) => {
    const [despues] = await tx
      .update(prestamo)
      .set(datos)
      .where(eq(prestamo.id, cambio.prestamoId))
      .returning();
    return despues;
  };

  if (cambio.accion === "cancelar") {
    const { motivo, cerradoEn, apartados, noEncontrados = [] } = cambio;
    const antes = await partirDe(tx, cambio.prestamoId, "pre_prestamo");
    const despues = await cambiar({
      estado: "cancelado",
      motivoCancelacion: motivo,
      cerradoEn,
    });
    await tx
      .update(prestamoItem)
      .set({ vivo: false })
      .where(eq(prestamoItem.prestamoId, antes.id));
    await soltarApartados(tx, apartados, noEncontrados);
    await anotar(tx, usuarioId, "cancelar", antes.id, antes, {
      ...despues,
      ...(noEncontrados.length && { noEncontrados }),
    });
    return despues;
  }

  if (cambio.accion === "corregir_motivo") {
    const antes = await partirDe(tx, cambio.prestamoId, "cancelado");
    const motivoCancelacion = "suspension";
    const despues = await cambiar({ motivoCancelacion });
    await anotar(
      tx,
      usuarioId,
      "corregir_motivo",
      antes.id,
      { motivoCancelacion: antes.motivoCancelacion },
      { motivoCancelacion },
    );
    return despues;
  }

  const antes = await partirDe(tx, cambio.prestamoId, "activo");
  if (cambio.accion === "recalcular") {
    const { venceEn } = cambio;
    const despues = await cambiar({ venceEn });
    await anotar(
      tx,
      usuarioId,
      "recalcular",
      antes.id,
      { venceEn: antes.venceEn },
      { venceEn },
    );
    return despues;
  }

  const ahora = new Date();
  for (const { id, ejemplarId, condicion, nota } of cambio.items) {
    await tx
      .update(prestamoItem)
      .set({
        vivo: false,
        devueltoEn: ahora,
        condicionDevolucion: condicion,
        notaDevolucion: nota,
      })
      .where(eq(prestamoItem.id, id));
    await ponerEstado(tx, [ejemplarId], {
      estado: condicion === "danado" ? "no_disponible" : "disponible",
    });
  }
  const cierra = !(await tx.$count(
    prestamoItem,
    and(eq(prestamoItem.prestamoId, antes.id), eq(prestamoItem.vivo, true)),
  ));
  const despues = cierra
    ? await cambiar({
        estado: "devuelto",
        cerradoEn: ahora,
        credencialRetenida:
          antes.credencialRetenida && !cambio.credencialEntregada,
      })
    : antes;
  await anotar(tx, usuarioId, "devolver", antes.id, antes, {
    ...despues,
    items: cambio.items.map(({ ejemplarId: _, ...item }) => item),
  });
  return despues;
}

/** Bloquea el préstamo y comprueba que siga en ese estado. */
async function partirDe(
  tx: Tx,
  id: string,
  estado: "pre_prestamo" | "activo" | "cancelado",
): Promise<Fila> {
  const [antes] = await bloquearPrestamos(tx, eq(prestamo.id, id));
  if (antes.estado !== estado)
    rechazar(
      estado === "activo"
        ? `El préstamo ${antes.folio} no está activo.`
        : yaNoEsta(antes),
    );
  return antes;
}

const yaNoEsta = (p: Fila) => `La solicitud ${p.folio} ya no está por recoger.`;

// ---------- Solicitudes en línea ----------

/**
 * Cancela las solicitudes por recoger que cumplan `donde` y dice cuántas fueron. Bloquea primero todas y después
 * todos sus ejemplares: de una en una podría trabarse con una entrega que tome los mismos libros.
 */
async function cancelarSolicitudes(
  tx: Tx,
  donde: SQL | undefined,
  motivo: "no_recogida" | "suspension",
  usuarioId: string | null,
) {
  const solicitudes = await bloquearPrestamos(
    tx,
    and(eq(prestamo.estado, "pre_prestamo"), donde),
  );
  if (!solicitudes.length) return 0;
  const apartados = await bloquearApartados(
    tx,
    solicitudes.map((s) => s.id),
  );
  const ahora = new Date();
  for (const s of solicitudes)
    await cambiarEstado(
      tx,
      {
        accion: "cancelar",
        prestamoId: s.id,
        motivo,
        // La hora en que venció, no la hora en que alguien lo notó.
        cerradoEn:
          motivo === "no_recogida" ? (s.limiteRecogida ?? ahora) : ahora,
        apartados: apartados
          .filter((a) => a.prestamoId === s.id)
          .map((a) => a.id),
      },
      usuarioId,
    );
  return solicitudes.length;
}

const bloquearApartados = (tx: Tx, prestamos: string[]) =>
  tx
    .select({ prestamoId: prestamoItem.prestamoId, id: ejemplar.id })
    .from(prestamoItem)
    .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
    .where(
      and(
        inArray(prestamoItem.prestamoId, prestamos),
        eq(prestamoItem.vivo, true),
      ),
    )
    .orderBy(asc(ejemplar.id))
    .for("no key update", { of: ejemplar });

const cancelarVencidas = (tx: Tx) =>
  cancelarSolicitudes(
    tx,
    lt(prestamo.limiteRecogida, new Date()),
    "no_recogida",
    null,
  );

/**
 * Guarda como canceladas las solicitudes que ya vencieron. Toda operación que toque préstamos o ejemplares
 * empieza por aquí: los índices únicos solo ven lo guardado. No hay tarea programada (spec 03, Flujo).
 */
export const cerrarVencidas = () =>
  db.transaction(async (tx) => {
    // Como todo el que bloquea varios préstamos: sin él se traba con `cancelarPorSuspension`, que los bloquea en dos tandas.
    await bloquearConfiguracion(tx, "compartido");
    return cancelarVencidas(tx);
  });

/**
 * Cancela las solicitudes que ya no se podrán recoger con el horario y los días no hábiles recién guardados.
 * En las `fechas` que se agregan, lo que ya había vencido deja de contar como no recogido.
 */
export async function cancelarPorSuspension(
  tx: Tx,
  { fechas = [], usuarioId }: { fechas?: string[]; usuarioId: string },
): Promise<number> {
  await cancelarVencidas(tx);
  const cal = await calendario(tx, await getParametros(tx));
  const vigentes = await tx
    .select()
    .from(prestamo)
    .where(eq(prestamo.estado, "pre_prestamo"));
  const noCaben = vigentes.filter(
    (p) => p.limiteRecogida && !abiertoEn(p.limiteRecogida, p.modalidad, cal),
  );
  const canceladas = noCaben.length
    ? await cancelarSolicitudes(
        tx,
        inArray(
          prestamo.id,
          noCaben.map((p) => p.id),
        ),
        "suspension",
        usuarioId,
      )
    : 0;

  const dias = [...fechas].sort();
  if (dias.length) {
    const vencidas = await bloquearPrestamos(
      tx,
      and(
        eq(prestamo.motivoCancelacion, "no_recogida"),
        gte(prestamo.limiteRecogida, inicioDia(dias[0])),
        lt(
          prestamo.limiteRecogida,
          inicioDia(sumarDias(dias[dias.length - 1], 1)),
        ),
      ),
    );
    for (const p of vencidas)
      if (p.limiteRecogida && fechas.includes(fechaLocal(p.limiteRecogida)))
        await cambiarEstado(
          tx,
          { accion: "corregir_motivo", prestamoId: p.id },
          usuarioId,
        );
  }
  return canceladas;
}

/** Candados y datos con los que empieza todo préstamo, en línea o en ventanilla. */
async function abrir(tx: Tx, personaId: string) {
  await bloquearConfiguracion(tx, "compartido");
  const [persona] = await tx
    .select({
      tipoUsuario: user.tipoUsuario,
      tipoSolicitado: user.tipoSolicitado,
      carrera: user.carrera,
      semestre: user.semestre,
    })
    .from(user)
    .where(eq(user.id, personaId))
    .for("no key update");
  if (!persona) return rechazar("La cuenta no existe.");
  const suyos = await bloquearPrestamos(
    tx,
    and(
      eq(prestamo.usuarioId, personaId),
      or(
        inArray(prestamo.estado, ["pre_prestamo", "activo"]),
        eq(prestamo.credencialRetenida, true),
      ),
    ),
  );
  return {
    persona,
    suyos,
    vivo: suyos.find((p) => p.estado !== "devuelto"),
    parametros: await getParametros(tx),
  };
}

/** Lo que no depende de cada ejemplar. `puede`: a quién se le dice, «Puede» o «Puedes». */
function revisarPedido(
  tipo: TipoUsuario,
  modalidad: Modalidad,
  cuantos: number,
  parametros: Parametros,
  puede?: string,
) {
  const sinPermiso = bloqueoModalidad(
    tipo,
    modalidad,
    parametros["usuarios.modalidades_por_tipo"],
  );
  if (sinPermiso) rechazar(sinPermiso);
  const maximo = parametros["prestamo.max_libros"];
  if (!cuantos) rechazar("Agrega al menos un libro.");
  if (cuantos > maximo) rechazar(deMas(maximo, puede));
}

const conTomo = (l: { titulo: string; volumen: string | null }) =>
  nombreLibro({ ...l, titulo: `«${l.titulo}»` });

/** Un libro de una solicitud: se pide título y tomo, y el sistema elige el ejemplar. */
export type LibroPedido = { tituloId: string; volumen: string | null };

export const claveLibro = (l: LibroPedido) =>
  JSON.stringify([l.tituloId, l.volumen]);

const mismoLibro = ({ tituloId, volumen }: LibroPedido) =>
  and(
    eq(ejemplar.tituloId, tituloId),
    volumen === null ? isNull(ejemplar.volumen) : eq(ejemplar.volumen, volumen),
  );

/** Las solicitudes de hoy que esa persona canceló o no recogió: las que cuentan en su tope. */
export const contarSinRecoger = (
  con: Pick<typeof db, "$count">,
  personaId: string,
  hoy: string,
) =>
  con.$count(
    prestamo,
    and(
      eq(prestamo.usuarioId, personaId),
      inArray(motivoVisible(), ["persona", "no_recogida"]),
      gte(prestamo.creadoEn, inicioDia(hoy)),
    ),
  );

/**
 * Aparta los libros para que la persona los recoja, todos o ninguno. Repetir la solicitud que ya tiene por
 * recoger la devuelve: un segundo toque no es un error.
 */
export async function solicitar({
  personaId,
  modalidad,
  libros,
}: {
  personaId: string;
  modalidad: Modalidad;
  libros: LibroPedido[];
}) {
  await cerrarVencidas();
  return enTransaccion(async (tx) => {
    const { persona, vivo, parametros } = await abrir(tx, personaId);
    const ahora = new Date();
    const hoy = fechaLocal(ahora);
    const cal = await calendario(tx, parametros);
    const abre = proximaApertura(ahora, cal, { saltaHoy: true });
    const pedidos = new Map(libros.map((l) => [claveLibro(l), l]));
    if (
      vivo?.estado === "pre_prestamo" &&
      vivo.limiteRecogida &&
      vivo.modalidad === modalidad
    ) {
      const suyos = await tx
        .select({ tituloId: ejemplar.tituloId, volumen: ejemplar.volumen })
        .from(prestamoItem)
        .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
        .where(eq(prestamoItem.prestamoId, vivo.id));
      if (
        suyos.length === pedidos.size &&
        suyos.every((l) => pedidos.has(claveLibro(l)))
      )
        return { folio: vivo.folio, limiteRecogida: vivo.limiteRecogida };
    }
    const bloqueo = bloqueoSolicitud(
      {
        ...persona,
        vivo,
        sinRecoger: await contarSinRecoger(tx, personaId, hoy),
        cuando: abre && nombrarDia(abre.fecha, hoy),
      },
      parametros,
    );
    if (bloqueo) rechazar(bloqueo);

    revisarPedido(
      persona.tipoUsuario,
      modalidad,
      pedidos.size,
      parametros,
      "Puedes",
    );
    const ventana = parametros["prestamo.ventana_recogida_min"];
    const plazo = limiteRecogida(ahora, modalidad, cal, ventana);
    if ("error" in plazo)
      return rechazar(
        fueraDeHora(ahora, [modalidad], cal, ventana)?.texto ?? plazo.error,
      );

    const ejemplares: string[] = [];
    for (const pedido of pedidos.values()) {
      const [libro] = await leerLibros(
        tx,
        and(mismoLibro(pedido), eq(ejemplar.estado, "disponible")),
      )
        .orderBy(asc(ejemplar.id))
        .limit(1)
        // Sin `skipLocked`, dos personas esperarían por la misma copia y la segunda no vería que hay otra.
        .for("no key update", { of: ejemplar, skipLocked: true });
      if (!libro) {
        const [t] = await tx
          .select({ titulo: titulo.titulo })
          .from(titulo)
          .where(eq(titulo.id, pedido.tituloId));
        return rechazar(
          t
            ? `Ya no hay ejemplares disponibles de ${conTomo({ ...t, ...pedido })}. Quítalo o elige otro.`
            : "Uno de los libros ya no está en el catálogo. Quítalo de tu solicitud.",
        );
      }
      const noVa = bloqueoCategoria(`«${libro.titulo}»`, libro, modalidad);
      if (noVa) rechazar(noVa);
      ejemplares.push(libro.id);
    }

    const nuevo = await cambiarEstado(
      tx,
      {
        accion: "solicitar",
        datos: {
          usuarioId: personaId,
          modalidad,
          creadoEn: ahora,
          limiteRecogida: plazo.fecha,
        },
        ejemplares,
      },
      personaId,
    );
    return { folio: nuevo.folio, limiteRecogida: plazo.fecha };
  });
}

/** `propia`: la cancela la persona, así que tiene que ser suya. */
export async function cancelar({
  prestamoId,
  usuarioId,
  propia = false,
  noEncontrados = [],
}: {
  prestamoId: string;
  usuarioId: string;
  propia?: boolean;
  noEncontrados?: string[];
}) {
  await cerrarVencidas();
  return enTransaccion(async (tx) => {
    const [p] = await bloquearPrestamos(tx, eq(prestamo.id, prestamoId));
    if (!p || (propia && p.usuarioId !== usuarioId))
      return rechazar("La solicitud no existe.");
    if (p.estado !== "pre_prestamo")
      rechazar(
        p.motivoCancelacion === "no_recogida" && p.limiteRecogida
          ? `La solicitud ${p.folio} ya había vencido a ${laHora(p.limiteRecogida.toISOString())}`
          : yaNoEsta(p),
      );
    const apartados = (await bloquearApartados(tx, [prestamoId])).map(
      (a) => a.id,
    );
    if (noEncontrados.some((id) => !apartados.includes(id)))
      rechazar("Uno de los libros no es de esta solicitud.");
    await cambiarEstado(
      tx,
      {
        accion: "cancelar",
        prestamoId,
        motivo: noEncontrados.length ? "no_entregada" : "persona",
        cerradoEn: new Date(),
        apartados,
        noEncontrados,
      },
      usuarioId,
    );
    return { folio: p.folio };
  });
}

// ---------- Entrega ----------

/** Los números iguales a ese que sí se pueden entregar: los disponibles y los apartados de esta solicitud. */
const utmsIguales = async (
  con: Con,
  libro: LibroPedido,
  propios: string[],
  puestos: string[],
  estado: SQL<EstadoEjemplar> = sql<EstadoEjemplar>`${ejemplar.estado}`,
) =>
  (
    await con
      .select({ id: ejemplar.id, utm: ejemplar.numeroUtm })
      .from(ejemplar)
      .where(
        and(
          mismoLibro(libro),
          or(eq(estado, "disponible"), inArray(ejemplar.id, propios)),
        ),
      )
      .orderBy(sql`length(${ejemplar.numeroUtm})`, asc(ejemplar.numeroUtm))
  )
    .filter((e) => !puestos.includes(e.id))
    .map((e) => e.utm);

/** Lo mismo, para la pantalla. `propios` son los de la solicitud que se entrega; `puestos`, los ya escaneados. */
export const numerosIguales = (
  libro: LibroPedido,
  propios: string[],
  puestos: string[],
) => utmsIguales(db, libro, propios, puestos, estadoEjemplarVisible());

// Sin punto tras la hora: ya termina en «a.m.» o «p.m.».
const vencio = (folio: number, limite: Date) =>
  `La solicitud ${folio} venció a ${laHora(limite.toISOString())} Puedes entregar los mismos libros como préstamo directo.`;

/** Por qué una solicitud de esa persona ya no se puede entregar. */
async function yaNoSeEntrega(tx: Tx, prestamoId: string, personaId: string) {
  const [s] = await tx
    .select()
    .from(prestamo)
    .where(and(eq(prestamo.id, prestamoId), eq(prestamo.usuarioId, personaId)));
  if (!s) return "La solicitud no existe.";
  return s.motivoCancelacion === "no_recogida" && s.limiteRecogida
    ? vencio(s.folio, s.limiteRecogida)
    : yaNoEsta(s);
}

/**
 * Entrega libros en ventanilla. Con `apartado`, lo que la persona solicitó en línea: puede llevarse menos libros,
 * otros o con otra modalidad, pero hay que decir qué pasó con cada uno que apartó.
 */
export async function entregar({
  personaId,
  modalidad,
  ejemplares,
  fechaSenalada,
  credencialRetenida,
  usuarioId,
  apartado,
}: {
  personaId: string;
  modalidad: Modalidad;
  ejemplares: string[];
  fechaSenalada?: string;
  credencialRetenida: boolean;
  usuarioId: string;
  /** `noLleva` y `noEncontrados` son ejemplares apartados. */
  apartado?: {
    prestamoId: string;
    noLleva: string[];
    noEncontrados: string[];
  };
}) {
  await cerrarVencidas();
  return enTransaccion(async (tx) => {
    const { persona, suyos, vivo, parametros } = await abrir(tx, personaId);
    const { tipoSolicitado: _, ...datosPersona } = persona;
    const solicitud =
      vivo?.estado === "pre_prestamo" && vivo.id === apartado?.prestamoId
        ? vivo
        : undefined;
    if (vivo && !solicitud)
      rechazar(
        vivo.estado === "pre_prestamo"
          ? `Acaba de solicitar en línea: folio ${vivo.folio}.`
          : `Ya tiene un préstamo sin devolver: folio ${vivo.folio}.`,
      );
    if (apartado && !solicitud)
      rechazar(await yaNoSeEntrega(tx, apartado.prestamoId, personaId));

    const pedidos = new Set(ejemplares);
    revisarPedido(persona.tipoUsuario, modalidad, pedidos.size, parametros);
    const apartados = solicitud
      ? (
          await tx
            .select({ id: prestamoItem.ejemplarId })
            .from(prestamoItem)
            .where(eq(prestamoItem.prestamoId, solicitud.id))
        ).map((i) => i.id)
      : [];
    const bloqueados = await leerLibros(
      tx,
      inArray(ejemplar.id, [...new Set([...pedidos, ...apartados])]),
    )
      .orderBy(asc(ejemplar.id))
      .for("no key update", { of: ejemplar });
    const libros = bloqueados.filter((l) => pedidos.has(l.id));
    if (libros.length < pedidos.size)
      rechazar("Uno de los libros ya no existe. Vuelve a escanearlos.");
    for (const libro of libros) {
      const propio = apartados.includes(libro.id);
      if (libro.estado === "apartado" && !propio)
        rechazar(
          apartadoParaOtra(
            libro.numeroUtm,
            await utmsIguales(tx, libro, apartados, ejemplares),
          ),
        );
      const bloqueo = bloqueoEjemplar(
        propio ? { ...libro, estado: "disponible" } : libro,
        modalidad,
      );
      if (bloqueo) rechazar(bloqueo);
    }

    const { noLleva, noEncontrados } = apartado ?? {
      noLleva: [],
      noEncontrados: [],
    };
    if (noEncontrados.some((id) => !apartados.includes(id) || pedidos.has(id)))
      rechazar(
        "Un libro que no se encontró tiene que ser de la solicitud y no estarse entregando.",
      );
    const falta = emparejar(
      bloqueados.filter((l) => apartados.includes(l.id)),
      libros,
    ).find(
      (p) =>
        !p.entregado && ![...noLleva, ...noEncontrados].includes(p.apartado.id),
    );
    if (falta)
      rechazar(
        `Falta escanear ${conTomo(falta.apartado)}, o decir qué pasó con él.`,
      );

    const entrega = new Date();
    if (solicitud?.limiteRecogida && solicitud.limiteRecogida < entrega)
      rechazar(vencio(solicitud.folio, solicitud.limiteRecogida));
    const plazo = vencimiento(
      {
        entrega,
        modalidad,
        tipoUsuario: persona.tipoUsuario,
        fechaSenalada,
      },
      await calendario(tx, parametros),
      parametros,
    );
    if ("error" in plazo) return rechazar(plazo.error);

    const nuevo = await cambiarEstado(
      tx,
      {
        accion: "entregar",
        datos: {
          usuarioId: personaId,
          modalidad,
          activadoEn: entrega,
          venceEn: plazo.fecha,
          credencialRetenida,
          ...datosPersona,
        },
        ejemplares: libros.map((l) => l.id),
        solicitud: solicitud && { id: solicitud.id, apartados, noEncontrados },
      },
      usuarioId,
    );
    if (credencialRetenida)
      for (const p of suyos)
        if (p.credencialRetenida)
          await soltarCredencial(tx, p.id, usuarioId, { pasaA: nuevo.folio });
    return { folio: nuevo.folio, venceEn: plazo.fecha };
  });
}

/** `estado`: el guardado, para decidir después de `cerrarVencidas`; para mostrar, `estadoEjemplarVisible`. */
const leerLibros = (
  con: Con,
  donde: SQL | undefined,
  estado: SQL<EstadoEjemplar> = sql<EstadoEjemplar>`${ejemplar.estado}`,
) =>
  con
    .select({
      id: ejemplar.id,
      tituloId: ejemplar.tituloId,
      volumen: ejemplar.volumen,
      numeroUtm: ejemplar.numeroUtm,
      estado,
      titulo: titulo.titulo,
      autor: titulo.autorPrincipal,
      signatura: titulo.clasificacionLcc,
      categoria: categoria.nombre,
      permiteDomicilio: categoria.permiteDomicilio,
      permiteFotocopia: categoria.permiteFotocopia,
    })
    .from(ejemplar)
    .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
    .innerJoin(categoria, eq(titulo.categoriaId, categoria.id))
    .where(donde);

export const librosPorUtm = async (utms: string[]) =>
  utms.length
    ? leerLibros(
        db,
        and(inArray(ejemplar.numeroUtm, utms), ne(ejemplar.estado, "baja")),
        estadoEjemplarVisible(),
      )
    : [];

/** Los libros que alguien quiere solicitar, en su orden y sin los que ya no están en el catálogo. */
export async function librosPedidos(libros: LibroPedido[]) {
  if (!libros.length) return [];
  const copias = await leerLibros(
    db,
    and(
      inArray(
        ejemplar.tituloId,
        libros.map((l) => l.tituloId),
      ),
      ne(ejemplar.estado, "baja"),
    ),
    estadoEjemplarVisible(),
  );
  return libros.flatMap((l) => {
    const suyas = copias.filter((c) => claveLibro(c) === claveLibro(l));
    return suyas.slice(0, 1).map((c) => ({
      ...c,
      disponible: suyas.some((s) => s.estado === "disponible"),
    }));
  });
}

/** La solicitud por recoger de esa persona, con los ejemplares que se apartaron. */
export async function solicitudDe(usuarioId: string) {
  const [s] = await db
    .select({
      id: prestamo.id,
      folio: prestamo.folio,
      modalidad: prestamo.modalidad,
      limiteRecogida: prestamo.limiteRecogida,
    })
    .from(prestamo)
    .where(
      and(
        eq(prestamo.usuarioId, usuarioId),
        eq(estadoVisible(), "pre_prestamo"),
      ),
    );
  if (!s?.limiteRecogida) return undefined;
  const items = await db
    .select({ id: prestamoItem.ejemplarId })
    .from(prestamoItem)
    .where(eq(prestamoItem.prestamoId, s.id));
  return {
    ...s,
    limiteRecogida: s.limiteRecogida,
    libros: await leerLibros(
      db,
      inArray(
        ejemplar.id,
        items.map((i) => i.id),
      ),
    ).orderBy(asc(titulo.titulo), asc(ejemplar.volumen), asc(ejemplar.id)),
  };
}

export async function calendario(con: Con, parametros: Parametros) {
  const dias = await con.select({ fecha: diaNoHabil.fecha }).from(diaNoHabil);
  return {
    horario: parametros["biblioteca.horario"],
    noHabiles: new Set(dias.map((d) => d.fecha)),
  };
}

export async function preverEntregas(
  tipoUsuario: TipoUsuario,
  parametros: Parametros,
): Promise<Record<Modalidad, Plazo>> {
  const entrega = new Date();
  const dias = await calendario(db, parametros);
  const prever = (modalidad: Modalidad) =>
    vencimiento(
      {
        entrega,
        modalidad,
        tipoUsuario,
        fechaSenalada: fechaLocal(entrega),
      },
      dias,
      parametros,
    );
  return {
    domicilio: prever("domicilio"),
    sala: prever("sala"),
    fotocopia: prever("fotocopia"),
  };
}

const MAX_NOTA = 500;

export function devolver({
  prestamoId,
  items,
  credencialEntregada,
  usuarioId,
}: {
  prestamoId: string;
  items: Devuelto[];
  credencialEntregada: boolean;
  usuarioId: string;
}) {
  return enTransaccion(async (tx) => {
    const errores: Errores = {};
    const devueltos = items.map(({ id, condicion, nota }) => {
      if (condicion === "bueno") return { id, condicion };
      const texto = nota?.trim() ?? "";
      if (!texto) errores[`items.${id}.nota`] = "Escribe qué daño tiene.";
      else if (texto.length > MAX_NOTA)
        errores[`items.${id}.nota`] = `Usa ${MAX_NOTA} caracteres como máximo.`;
      return { id, condicion, nota: texto };
    });
    if (Object.keys(errores).length) throw new Rechazo(errores);
    if (!items.length) rechazar("Marca al menos un libro.");

    const [p] = await bloquearPrestamos(tx, eq(prestamo.id, prestamoId));
    if (!p) rechazar("El préstamo no existe.");
    const suyos = await tx
      .select({
        id: prestamoItem.id,
        vivo: prestamoItem.vivo,
        ejemplarId: ejemplar.id,
        numeroUtm: ejemplar.numeroUtm,
      })
      .from(prestamoItem)
      .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
      .where(eq(prestamoItem.prestamoId, prestamoId))
      .orderBy(asc(ejemplar.id))
      .for("no key update", { of: ejemplar });
    const conEjemplar = devueltos.map((d) => {
      const suyo = suyos.find((s) => s.id === d.id);
      if (!suyo) return rechazar("Uno de los libros no es de este préstamo.");
      if (!suyo.vivo)
        rechazar(
          `Alguien más ya registró la devolución del ${suyo.numeroUtm}. Revisa la lista.`,
        );
      return { ...d, ejemplarId: suyo.ejemplarId };
    });

    await cambiarEstado(
      tx,
      {
        accion: "devolver",
        prestamoId,
        items: conEjemplar,
        credencialEntregada,
      },
      usuarioId,
    );
    const quedan = suyos.filter(
      (s) => s.vivo && !devueltos.some((d) => d.id === s.id),
    ).length;
    return { folio: p.folio, quedan };
  });
}

async function soltarCredencial(
  tx: Tx,
  prestamoId: string,
  usuarioId: string,
  detalle: { pasaA?: number } = {},
) {
  await tx
    .update(prestamo)
    .set({ credencialRetenida: false })
    .where(eq(prestamo.id, prestamoId));
  await anotar(
    tx,
    usuarioId,
    "credencial",
    prestamoId,
    { credencialRetenida: true },
    { credencialRetenida: false, ...detalle },
  );
}

export function marcarCredencialEntregada({
  prestamoId,
  usuarioId,
}: {
  prestamoId: string;
  usuarioId: string;
}) {
  return enTransaccion(async (tx) => {
    const [p] = await bloquearPrestamos(tx, eq(prestamo.id, prestamoId));
    if (p?.estado !== "devuelto" || !p.credencialRetenida)
      return rechazar("Esa credencial ya no está pendiente.");
    await soltarCredencial(tx, p.id, usuarioId);
    return { folio: p.folio };
  });
}

/**
 * Mueve los préstamos a domicilio que ya no se pueden devolver el día en que vencen y dice cuántos fueron.
 */
export async function recalcularVencimientos(
  tx: Tx,
  {
    fechas,
    usuarioId,
  }: {
    fechas?: string[];
    usuarioId: string;
  },
): Promise<number> {
  const ahora = new Date();
  const activos = await tx
    .select({
      id: prestamo.id,
      venceEn: prestamo.venceEn,
      tipoUsuario: user.tipoUsuario,
    })
    .from(prestamo)
    .innerJoin(user, eq(prestamo.usuarioId, user.id))
    .where(
      and(eq(prestamo.estado, "activo"), eq(prestamo.modalidad, "domicilio")),
    )
    .orderBy(asc(prestamo.id))
    .for("no key update", { of: prestamo });
  const parametros = await getParametros(tx);
  const cal = await calendario(tx, parametros);

  let sinDia = 0;
  let movidos = 0;
  for (const { id, venceEn, tipoUsuario } of activos) {
    if (!venceEn) continue;
    if (fechas ? !fechas.includes(fechaLocal(venceEn)) : venceEn < ahora)
      continue;
    const plazo = ajustarVencimiento(
      venceEn,
      tipoUsuario,
      cal,
      parametros["prestamo.hora_vencimiento"],
    );
    if ("error" in plazo) sinDia++;
    else if (plazo.fecha > venceEn) {
      await cambiarEstado(
        tx,
        { accion: "recalcular", prestamoId: id, venceEn: plazo.fecha },
        usuarioId,
      );
      movidos++;
    }
  }
  if (sinDia)
    rechazar(
      `Con este cambio, ${sinDia === 1 ? "1 préstamo a domicilio se queda" : `${sinDia} préstamos a domicilio se quedan`} sin día para devolverse. Deja abierto al menos un día entre lunes y viernes.`,
    );
  return movidos;
}

// ---------- Lecturas ----------

/** Un préstamo por fila, del más reciente al más antiguo salvo que se pida otro orden. */
export async function listarPrestamos({
  estados,
  q,
  usuarioId,
  folio,
  orden,
  pagina = 1,
  porPagina = 50,
}: {
  estados?: EstadoPrestamo[];
  q?: string;
  usuarioId?: string;
  folio?: number;
  orden?: "vence" | "cierre" | "recoge";
  pagina?: number;
  porPagina?: number;
} = {}): Promise<{ filas: Prestamo[]; total: number }> {
  const donde = and(
    estados && inArray(estadoVisible(), estados),
    coincide(q),
    usuarioId === undefined ? undefined : eq(prestamo.usuarioId, usuarioId),
    folio === undefined ? undefined : eq(prestamo.folio, folio),
  );
  const filas = await db
    .select({
      id: prestamo.id,
      folio: prestamo.folio,
      usuario: {
        id: user.id,
        nombre: user.name,
        matricula: sql<string>`coalesce(${user.matricula}, ${user.numeroTrabajador}, '')`,
      },
      modalidad: prestamo.modalidad,
      estado: estadoVisible(),
      limiteRecogida: prestamo.limiteRecogida,
      motivo: motivoVisible(),
      venceEn: prestamo.venceEn,
      cerradoEn:
        sql`case when ${sinRecogerATiempo()} then ${prestamo.limiteRecogida} else ${prestamo.cerradoEn} end`.mapWith(
          prestamo.cerradoEn,
        ),
      credencialRetenida: prestamo.credencialRetenida,
    })
    .from(prestamo)
    .innerJoin(user, eq(prestamo.usuarioId, user.id))
    .where(donde)
    .orderBy(
      ...(orden === "vence" ? [asc(prestamo.venceEn)] : []),
      ...(orden === "cierre" ? [desc(prestamo.cerradoEn)] : []),
      ...(orden === "recoge" ? [asc(prestamo.limiteRecogida)] : []),
      desc(prestamo.folio),
    )
    .limit(porPagina)
    .offset((Math.max(1, pagina) - 1) * porPagina);
  const [{ total }] = await db
    .select({ total: count() })
    .from(prestamo)
    .innerJoin(user, eq(prestamo.usuarioId, user.id))
    .where(donde);
  const items = filas.length
    ? await db
        .select({
          prestamoId: prestamoItem.prestamoId,
          id: prestamoItem.id,
          titulo: titulo.titulo,
          volumen: ejemplar.volumen,
          codigoBarras: ejemplar.numeroUtm,
          devueltoEn: prestamoItem.devueltoEn,
        })
        .from(prestamoItem)
        .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
        .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
        .where(
          inArray(
            prestamoItem.prestamoId,
            filas.map((p) => p.id),
          ),
        )
        .orderBy(sql`length(${ejemplar.numeroUtm})`, ejemplar.numeroUtm)
    : [];
  return {
    total,
    filas: filas.map(
      ({ limiteRecogida, motivo, venceEn, cerradoEn, ...p }) => ({
        ...p,
        limiteRecogida: limiteRecogida?.toISOString(),
        motivo: motivo ?? undefined,
        venceEn: venceEn?.toISOString(),
        devueltoEn: cerradoEn?.toISOString(),
        titulos: items
          .filter((i) => i.prestamoId === p.id)
          .map(({ prestamoId: _, titulo, volumen, devueltoEn, ...i }) => ({
            ...i,
            titulo: nombreLibro({ titulo, volumen }),
            devueltoEn: devueltoEn?.toISOString(),
          })),
      }),
    ),
  };
}

/** Todas las palabras en los datos de la persona, sin importar el orden ni los acentos. */
export const coincidePersona = (texto: string) =>
  and(
    ...texto
      .split(/\s+/)
      .filter(Boolean)
      .map(
        (palabra) =>
          sql`normalizar(concat_ws(' ', ${user.name}, ${user.email}, ${user.matricula}, ${user.numeroTrabajador})) like normalizar(${contiene(palabra)})`,
      ),
  );

function coincide(q?: string) {
  const texto = textoBuscado(q);
  if (!texto) return undefined;
  return /^\d+$/.test(texto)
    ? or(
        sql`${prestamo.folio}::text = ${texto}`,
        eq(user.matricula, texto),
        eq(user.numeroTrabajador, texto),
      )
    : coincidePersona(texto);
}

export async function contarPorEstado(
  q?: string,
): Promise<Record<EstadoPrestamo, number>> {
  const filas = await db
    .select({ estado: estadoVisible(), total: count() })
    .from(prestamo)
    .innerJoin(user, eq(prestamo.usuarioId, user.id))
    .where(coincide(q))
    .groupBy(estadoVisible());
  return {
    pre_prestamo: 0,
    activo: 0,
    vencido: 0,
    devuelto: 0,
    cancelado: 0,
    ...Object.fromEntries(filas.map((f) => [f.estado, f.total])),
  };
}

export const POR_DEVOLVER: EstadoPrestamo[] = ["activo", "vencido"];

export async function buscarPrestado(
  utm: string,
): Promise<{ prestamo?: Prestamo; aviso?: string; desconocido?: boolean }> {
  const [libro] = await librosPorUtm([utm]);
  if (!libro) return { aviso: sinEjemplar(utm), desconocido: true };
  const [suyo] = await db
    .select({ folio: prestamo.folio })
    .from(prestamoItem)
    .innerJoin(prestamo, eq(prestamoItem.prestamoId, prestamo.id))
    .where(
      and(
        eq(prestamoItem.ejemplarId, libro.id),
        eq(prestamoItem.vivo, true),
        inArray(estadoVisible(), POR_DEVOLVER),
      ),
    );
  if (suyo)
    return {
      prestamo: (await listarPrestamos({ folio: suyo.folio })).filas[0],
    };
  const estado =
    libro.estado === "disponible" ? "está disponible" : EN_USO[libro.estado];
  return { aviso: `El ${utm} no está en préstamo: ${estado}.` };
}

export const prestamoPorDevolver = async (
  folio: number,
): Promise<Prestamo | undefined> =>
  (await listarPrestamos({ folio, estados: POR_DEVOLVER })).filas[0];

export async function credencialPendiente(usuarioId: string) {
  const [pendiente] = await db
    .select({ id: prestamo.id, folio: prestamo.folio })
    .from(prestamo)
    .where(
      and(
        eq(prestamo.usuarioId, usuarioId),
        eq(estadoVisible(), "devuelto"),
        eq(prestamo.credencialRetenida, true),
      ),
    )
    .orderBy(desc(prestamo.folio))
    .limit(1);
  return pendiente as typeof pendiente | undefined;
}

/**
 * Los `no_disponible` que esperan a un administrador, del más reciente al más antiguo: los que no se encontraron al
 * entregarlos (`noEncontradoEn`) y los que se devolvieron con daño (`nota`, `devueltoEn` y `folio`).
 */
export async function ejemplaresPorRevisar(ejemplarId?: string) {
  const cual =
    ejemplarId === undefined ? undefined : eq(ejemplar.id, ejemplarId);
  const ultima = db
    .selectDistinctOn([ejemplar.id], {
      id: ejemplar.id,
      tituloId: ejemplar.tituloId,
      titulo: titulo.titulo,
      numeroUtm: ejemplar.numeroUtm,
      nota: prestamoItem.notaDevolucion,
      devueltoEn: prestamoItem.devueltoEn,
      folio: prestamo.folio,
      condicion: prestamoItem.condicionDevolucion,
    })
    .from(ejemplar)
    .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
    .innerJoin(prestamoItem, eq(prestamoItem.ejemplarId, ejemplar.id))
    .innerJoin(prestamo, eq(prestamoItem.prestamoId, prestamo.id))
    .where(
      and(
        eq(ejemplar.estado, "no_disponible"),
        isNull(ejemplar.noEncontradoEn),
        isNotNull(prestamoItem.devueltoEn),
        cual,
      ),
    )
    .orderBy(ejemplar.id, desc(prestamoItem.devueltoEn))
    .as("ultima");
  const { condicion, ...columnas } = ultima._.selectedFields;
  const [danados, noEncontrados] = await Promise.all([
    db
      .select(columnas)
      .from(ultima)
      .where(eq(condicion, "danado"))
      .orderBy(desc(ultima.devueltoEn)),
    db
      .select({
        id: ejemplar.id,
        tituloId: ejemplar.tituloId,
        titulo: titulo.titulo,
        numeroUtm: ejemplar.numeroUtm,
        noEncontradoEn: ejemplar.noEncontradoEn,
      })
      .from(ejemplar)
      .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
      .where(and(isNotNull(ejemplar.noEncontradoEn), cual)),
  ]);
  const cuando = (e: {
    devueltoEn: Date | null;
    noEncontradoEn: Date | null;
  }) => (e.noEncontradoEn ?? e.devueltoEn)?.getTime() ?? 0;
  return [
    ...danados.map((e) => ({ ...e, noEncontradoEn: null })),
    ...noEncontrados.map((e) => ({
      ...e,
      nota: null,
      devueltoEn: null,
      folio: null,
    })),
  ].sort((a, b) => cuando(b) - cuando(a));
}
