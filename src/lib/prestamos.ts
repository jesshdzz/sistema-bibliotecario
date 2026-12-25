import { and, asc, eq, inArray, or, type SQL, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import {
  type EstadoEjemplar,
  type EstadoPrestamo,
  MODALIDADES,
  type Modalidad,
  TIPOS_USUARIO,
} from "./biblioteca";
import type { Errores } from "./catalogo";
import {
  bloquearConfiguracion,
  getParametros,
  type Parametros,
} from "./parametros";
import { ajustarVencimiento, fechaLocal, vencimiento } from "./plazos";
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

/** Por qué no se puede prestar un ejemplar, si no se puede. Sin modalidad solo revisa que esté disponible. */
export function bloqueoEjemplar(
  e: {
    numeroUtm: string;
    estado: EstadoEjemplar;
    categoria: string;
    permiteDomicilio: boolean;
    permiteFotocopia: boolean;
  },
  modalidad?: Modalidad,
): string | undefined {
  if (e.estado !== "disponible")
    return `El ${e.numeroUtm} ${EN_USO[e.estado]}.`;
  const es = `El ${e.numeroUtm} es de ${e.categoria}:`;
  if (modalidad === "domicilio" && !e.permiteDomicilio)
    return `${es} no sale a domicilio.`;
  if (modalidad === "fotocopia" && !e.permiteFotocopia)
    return `${es} no se puede fotocopiar.`;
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
type Fila = typeof prestamo.$inferSelect;
type Devuelto = {
  /** De `prestamo_item`. */
  id: string;
  condicion: "bueno" | "danado";
  /** Obligatoria si está dañado. */
  nota?: string;
};

/**
 * El estado que se muestra: `vencido` no se guarda, es un activo con la fecha pasada. Toda lectura,
 * filtro o conteo por estado usa esto, nunca la columna.
 */
export const estadoVisible = () =>
  sql<EstadoPrestamo>`case when ${prestamo.estado} = 'activo' and ${prestamo.venceEn} < now() then 'vencido' else ${prestamo.estado} end`;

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

const anotar = (
  tx: Tx,
  usuarioId: string,
  accion: "entregar" | "devolver" | "recalcular" | "credencial",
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

type Cambio =
  | {
      accion: "entregar";
      datos: Pick<
        Fila,
        | "usuarioId"
        | "modalidad"
        | "activadoEn"
        | "venceEn"
        | "credencialRetenida"
      >;
      ejemplares: string[];
      persona: Pick<
        typeof user.$inferSelect,
        "tipoUsuario" | "carrera" | "semestre"
      >;
    }
  | {
      accion: "devolver";
      prestamoId: string;
      items: (Devuelto & { ejemplarId: string })[];
      credencialEntregada: boolean;
    }
  | { accion: "recalcular"; prestamoId: string; venceEn: Date };

const TRANSICIONES: Partial<Record<EstadoPrestamo, EstadoPrestamo[]>> = {
  activo: ["activo", "devuelto"],
};

async function cambiarEstado(
  tx: Tx,
  cambio: Cambio,
  usuarioId: string,
): Promise<Fila> {
  if (cambio.accion === "entregar") {
    const { datos, ejemplares, persona } = cambio;
    const [nuevo] = await tx
      .insert(prestamo)
      .values({ ...datos, estado: "activo", atendidoPor: usuarioId })
      .returning();
    await tx
      .insert(prestamoItem)
      .values(
        ejemplares.map((ejemplarId) => ({ prestamoId: nuevo.id, ejemplarId })),
      );
    await tx
      .update(ejemplar)
      // La fotocopiadora está dentro de la biblioteca (Q06).
      .set({ estado: datos.modalidad === "domicilio" ? "prestado" : "en_sala" })
      .where(inArray(ejemplar.id, ejemplares));
    await anotar(tx, usuarioId, "entregar", nuevo.id, null, {
      ...nuevo,
      ejemplares,
      ...persona,
    });
    return nuevo;
  }

  const [antes] = await bloquearPrestamos(
    tx,
    eq(prestamo.id, cambio.prestamoId),
  );
  const pasarA = async (estado: EstadoPrestamo, datos: Partial<Fila>) => {
    if (!TRANSICIONES[antes.estado]?.includes(estado))
      rechazar(`El préstamo ${antes.folio} no está activo.`);
    const [despues] = await tx
      .update(prestamo)
      .set({ ...datos, estado })
      .where(eq(prestamo.id, antes.id))
      .returning();
    return despues;
  };

  if (cambio.accion === "recalcular") {
    const { venceEn } = cambio;
    const despues = await pasarA("activo", { venceEn });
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
    await tx
      .update(ejemplar)
      .set({ estado: condicion === "danado" ? "no_disponible" : "disponible" })
      .where(eq(ejemplar.id, ejemplarId));
  }
  const cierra = !(await tx.$count(
    prestamoItem,
    and(eq(prestamoItem.prestamoId, antes.id), eq(prestamoItem.vivo, true)),
  ));
  const despues = await pasarA(
    cierra ? "devuelto" : "activo",
    cierra
      ? {
          cerradoEn: ahora,
          credencialRetenida:
            antes.credencialRetenida && !cambio.credencialEntregada,
        }
      : {},
  );
  await anotar(tx, usuarioId, "devolver", antes.id, antes, {
    ...despues,
    items: cambio.items.map(({ ejemplarId: _, ...item }) => item),
  });
  return despues;
}

export function entregar({
  personaId,
  modalidad,
  ejemplares,
  fechaSenalada,
  credencialRetenida,
  usuarioId,
}: {
  personaId: string;
  modalidad: Modalidad;
  ejemplares: string[];
  fechaSenalada?: string;
  credencialRetenida: boolean;
  usuarioId: string;
}) {
  return enTransaccion(async (tx) => {
    await bloquearConfiguracion(tx, "compartido");
    const [persona] = await tx
      .select({
        tipoUsuario: user.tipoUsuario,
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
    const vivo = suyos.find((p) => p.estado !== "devuelto");
    if (vivo)
      rechazar(`Ya tiene un préstamo sin devolver: folio ${vivo.folio}.`);

    const parametros = await getParametros(tx);
    const sinPermiso = bloqueoModalidad(
      persona.tipoUsuario,
      modalidad,
      parametros["usuarios.modalidades_por_tipo"],
    );
    if (sinPermiso) rechazar(sinPermiso);

    const pedidos = new Set(ejemplares);
    const maximo = parametros["prestamo.max_libros"];
    if (!pedidos.size) rechazar("Agrega al menos un libro.");
    if (pedidos.size > maximo)
      rechazar(
        `Puede llevar ${maximo} ${maximo === 1 ? "libro" : "libros"} como máximo.`,
      );
    const libros = await tx
      .select({
        id: ejemplar.id,
        numeroUtm: ejemplar.numeroUtm,
        estado: ejemplar.estado,
        categoria: categoria.nombre,
        permiteDomicilio: categoria.permiteDomicilio,
        permiteFotocopia: categoria.permiteFotocopia,
      })
      .from(ejemplar)
      .innerJoin(titulo, eq(ejemplar.tituloId, titulo.id))
      .innerJoin(categoria, eq(titulo.categoriaId, categoria.id))
      .where(inArray(ejemplar.id, [...pedidos]))
      .orderBy(asc(ejemplar.id))
      .for("no key update", { of: ejemplar });
    if (libros.length < pedidos.size)
      rechazar("Uno de los libros ya no existe. Vuelve a escanearlos.");
    for (const libro of libros) {
      const bloqueo = bloqueoEjemplar(libro, modalidad);
      if (bloqueo) rechazar(bloqueo);
    }

    const entrega = new Date();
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
        },
        ejemplares: libros.map((l) => l.id),
        persona,
      },
      usuarioId,
    );
    if (credencialRetenida)
      for (const p of suyos)
        await soltarCredencial(tx, p.id, usuarioId, { pasaA: nuevo.folio });
    return { folio: nuevo.folio, venceEn: plazo.fecha };
  });
}

async function calendario(tx: Tx, parametros: Parametros) {
  const dias = await tx.select({ fecha: diaNoHabil.fecha }).from(diaNoHabil);
  return {
    horario: parametros["biblioteca.horario"],
    noHabiles: new Set(dias.map((d) => d.fecha)),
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
