import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  ne,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { db, schema } from "@/db";
import {
  type EstadoEjemplar,
  type EstadoPrestamo,
  MODALIDADES,
  type Modalidad,
  type Prestamo,
  TIPOS_USUARIO,
} from "./biblioteca";
import type { Errores } from "./catalogo";
import { contiene, textoBuscado } from "./formatos";
import {
  bloquearConfiguracion,
  getParametros,
  type Parametros,
} from "./parametros";
import {
  ajustarVencimiento,
  fechaLocal,
  type Plazo,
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

type Ejemplar = {
  numeroUtm: string;
  estado: EstadoEjemplar;
  categoria: string;
  permiteDomicilio: boolean;
  permiteFotocopia: boolean;
};

/** Por qué no se puede prestar un ejemplar, si no se puede. Sin modalidad solo revisa que esté disponible. */
export function bloqueoEjemplar(
  e: Ejemplar,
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

const deMas = (maximo: number) =>
  `puede llevar ${maximo} ${maximo === 1 ? "libro" : "libros"} como máximo.`;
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

export function revisarEscaneo<E extends Ejemplar & { titulo: string }>(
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
        detalle: libro.titulo,
      });
    else if (libro.estado !== "disponible")
      avisos.push({
        utm,
        tono: "error",
        texto: mayuscula(EN_USO[libro.estado]),
        detalle: `${libro.titulo}, ${utm}. No entró a la papeleta.`,
      });
    else if (libros.length >= maximo)
      avisos.push({
        utm,
        tono: "error",
        texto: `Ya lleva ${maximo} ${maximo === 1 ? "libro" : "libros"}`,
        detalle: `${libro.titulo} no entró. Quita uno si prefiere este.`,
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
    if (pedidos.size > maximo) rechazar(deMas(maximo).replace("p", "P"));
    const libros = await leerLibros(tx, inArray(ejemplar.id, [...pedidos]))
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

const leerLibros = (con: Con, donde: SQL | undefined) =>
  con
    .select({
      id: ejemplar.id,
      numeroUtm: ejemplar.numeroUtm,
      estado: ejemplar.estado,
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
      )
    : [];

async function calendario(con: Con, parametros: Parametros) {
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
  orden?: "vence" | "cierre";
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
      venceEn: prestamo.venceEn,
      cerradoEn: prestamo.cerradoEn,
      credencialRetenida: prestamo.credencialRetenida,
    })
    .from(prestamo)
    .innerJoin(user, eq(prestamo.usuarioId, user.id))
    .where(donde)
    .orderBy(
      ...(orden === "vence" ? [asc(prestamo.venceEn)] : []),
      ...(orden === "cierre" ? [desc(prestamo.cerradoEn)] : []),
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
    filas: filas.map(({ venceEn, cerradoEn, ...p }) => ({
      ...p,
      venceEn: venceEn?.toISOString(),
      devueltoEn: cerradoEn?.toISOString(),
      titulos: items
        .filter((i) => i.prestamoId === p.id)
        .map(({ prestamoId: _, devueltoEn, ...i }) => ({
          ...i,
          devueltoEn: devueltoEn?.toISOString(),
        })),
    })),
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

export function ejemplaresPorRevisar(ejemplarId?: string) {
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
        isNotNull(prestamoItem.devueltoEn),
        ejemplarId === undefined ? undefined : eq(ejemplar.id, ejemplarId),
      ),
    )
    .orderBy(ejemplar.id, desc(prestamoItem.devueltoEn))
    .as("ultima");
  const { condicion, ...columnas } = ultima._.selectedFields;
  return db
    .select(columnas)
    .from(ultima)
    .where(eq(condicion, "danado"))
    .orderBy(desc(ultima.devueltoEn));
}
