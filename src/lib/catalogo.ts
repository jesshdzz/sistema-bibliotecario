import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { cache } from "react";
import { z } from "zod";
import { db, schema } from "@/db";
import {
  bloqueoBaja,
  CATEGORIA_TESIS,
  DATOS_ANEXOS,
  type DatoAnexo,
  fecha,
} from "./biblioteca";
import { fechaPublicacionValida } from "./fecha-publicacion";
import { admite } from "./formatos";
import { isbnValido, normalizarIsbn } from "./isbn";
import { lccParsea, ordenLcc } from "./lcc";
import { saltosUtm, siguienteFicha, siguienteUtm } from "./numeracion";
import { getParametro } from "./parametros";

export type Errores = Record<string, string>;
export type Aviso = {
  texto: string;
  href?: string;
  /** Lo que se acepta al confirmar, si el texto no basta para distinguirlo de otro aviso. */
  clave?: string;
};
export type Resultado =
  /** `ficha`: la que quedó, al crear un título. */
  { id: string; ficha?: number } | { errores: Errores } | { avisos: Aviso[] };

// ---------- Validación pura (sin BD) ----------

const RELLENOS = ["0", ".", "NINGUNO"];
const OBLIGATORIO = "Este campo es obligatorio.";

// Recorta; vacío es null; rechaza rellenos. No cambia mayúsculas.
function texto(valor: unknown, ruta: string, errores: Errores): string | null {
  const t = typeof valor === "string" ? valor.trim() : "";
  if (!t) return null;
  if (RELLENOS.includes(t.toUpperCase())) {
    errores[ruta] = "Valor de relleno no válido.";
    return null;
  }
  return t;
}

function opcion<T extends string>(
  valor: unknown,
  validos: readonly T[],
  ruta: string,
  errores: Errores,
): T | null {
  const t = texto(valor, ruta, errores);
  if (t === null) return null;
  if (!(validos as readonly string[]).includes(t)) {
    errores[ruta] = "Valor no válido.";
    return null;
  }
  return t as T;
}

export type Ficha = Omit<
  typeof schema.titulo.$inferInsert,
  "id" | "numeroFicha" | "capturadoPor" | "creadoEn" | "actualizadoEn"
> & {
  titulo: string;
  categoriaId: string;
  isbns: { isbn: string; nota: string | null }[];
  materias: string[];
};

const TEXTOS = [
  "mencionResponsabilidad",
  "autorPrincipal",
  "edicion",
  "editorial",
  "lugarPublicacion",
  "paisPublicacion",
  "idioma",
  "pieImprenta",
  "descripcionFisica",
  "coleccionSerie",
  "notasGenerales",
  "notasContenido",
  "contenido",
  "clasificacionLcc",
  ...(Object.keys(DATOS_ANEXOS) as DatoAnexo[]),
] as const;

// `datos` solo es utilizable si `errores` viene vacío.
export function validarFicha(
  entrada: Record<string, unknown>,
  obligatorios: string[],
  ahora = new Date(),
): { datos: Ficha; errores: Errores } {
  const errores: Errores = {};
  const t = (campo: string) => texto(entrada[campo], campo, errores);

  const textos = Object.fromEntries(TEXTOS.map((c) => [c, t(c)])) as Record<
    (typeof TEXTOS)[number],
    string | null
  >;

  const categoria = t("categoriaId");
  if (categoria && !z.uuid().safeParse(categoria).success)
    errores.categoriaId = "Elige una categoría válida.";

  const fecha = t("fechaPublicacion");
  if (fecha && !fechaPublicacionValida(fecha, ahora))
    errores.fechaPublicacion =
      "Usa un año de 4 dígitos (no posterior al siguiente), «c1991» o «s.f.».";

  const esTesis = entrada.esTesis === true;
  const vistos = new Set<string>();
  const isbns = (Array.isArray(entrada.isbns) ? entrada.isbns : []).flatMap(
    (x: { isbn?: unknown; nota?: unknown }, i) => {
      const isbn = normalizarIsbn(String(x?.isbn ?? ""));
      const nota = texto(x?.nota, `isbns.${i}.nota`, errores);
      if (!isbn) return [];
      if (!isbnValido(isbn))
        errores[`isbns.${i}.isbn`] =
          "ISBN no válido. Si está ilegible, anótalo en notas generales.";
      else if (vistos.has(isbn)) errores[`isbns.${i}.isbn`] = "ISBN repetido.";
      vistos.add(isbn);
      return [{ isbn, nota }];
    },
  );

  // De los repetidos queda el primero, tal como se escribió.
  const materias = (Array.isArray(entrada.materias) ? entrada.materias : [])
    .flatMap((m, i) => texto(m, `materias.${i}`, errores) ?? [])
    .filter(
      (m, i, todas) =>
        todas.findIndex((x) => x.toLowerCase() === m.toLowerCase()) === i,
    );

  const lcc = textos.clasificacionLcc;
  const datos: Ficha = {
    ...textos,
    titulo: t("titulo") ?? "",
    categoriaId: categoria ?? "",
    tipo: opcion(entrada.tipo, schema.tipoMaterial.enumValues, "tipo", errores),
    tipoAutor: opcion(
      entrada.tipoAutor,
      schema.tipoAutor.enumValues,
      "tipoAutor",
      errores,
    ),
    fechaPublicacion: fecha,
    esTesis,
    carrera: esTesis ? t("carrera") : null,
    notasTesis: esTesis ? t("notasTesis") : null,
    clasificacionLccOrden: lcc ? ordenLcc(lcc) : null,
    isbns,
    materias,
  };

  for (const campo of ["titulo", "categoriaId", ...obligatorios]) {
    if (campo === "ejemplares" || errores[campo]) continue;
    const v = (datos as Record<string, unknown>)[campo];
    if (v == null || v === "" || (Array.isArray(v) && v.length === 0))
      errores[campo] = OBLIGATORIO;
  }
  return { datos, errores };
}

/** Ficha elegida al crear un título; vacía, la asigna la base. */
export function validarNumeroFicha(valor: unknown): {
  numero: number | null;
  error?: string;
} {
  const t = typeof valor === "string" ? valor.trim() : "";
  if (!t) return { numero: null };
  if (!/^\d{1,9}$/.test(t) || Number(t) === 0)
    return { numero: null, error: "Escribe un número de ficha válido." };
  return { numero: Number(t) };
}

export type EjemplarDatos = {
  numeroUtm: string;
  volumen: string | null;
  copia: string | null;
  obtencion: string | null;
};

// `prefijo` da la ruta de cada fila: "ejemplares.0." en lista, "" para uno solo.
export function validarEjemplares(
  lista: Record<string, unknown>[],
  prefijo: (i: number) => string = (i) => `ejemplares.${i}.`,
): { datos: EjemplarDatos[]; errores: Errores } {
  const errores: Errores = {};
  const vistos = new Set<string>();
  const datos = lista.map((e, i) => {
    const t = (c: string) => texto(e[c], `${prefijo(i)}${c}`, errores);
    const digitos = (c: string, max: number) => {
      const v = t(c);
      if (v && (!admite("digitos", v) || v.length > max || !Number(v)))
        errores[`${prefijo(i)}${c}`] =
          `Escribe solo dígitos, ${max} como máximo.`;
      return v;
    };
    // Sin ceros a la izquierda: 0084 y 84 son el mismo número.
    const numeroUtm = digitos("numeroUtm", 9)?.replace(/^0+/, "");
    const ruta = `${prefijo(i)}numeroUtm`;
    if (!numeroUtm) errores[ruta] ||= "El número UTM es obligatorio.";
    else if (!errores[ruta] && vistos.has(numeroUtm))
      errores[ruta] = "Número UTM repetido en el formulario.";
    vistos.add(numeroUtm ?? "");
    return {
      numeroUtm: numeroUtm ?? "",
      volumen: digitos("volumen", 4),
      copia: digitos("copia", 4),
      obtencion: t("obtencion"),
    };
  });
  return { datos, errores };
}

/** Si hay algún aviso que la persona no ha visto; `aceptados` son las claves de los que confirmó. */
export const faltaConfirmar = (avisos: Aviso[], aceptados: string[]) =>
  avisos.some((a) => !aceptados.includes(a.clave ?? a.texto));

// ---------- Servicio (BD) ----------

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const {
  titulo,
  tituloIsbn,
  tituloMateria,
  ejemplar,
  numeroApartado,
  prestamoItem,
} = schema;

const MSG_UTM = "Ese número UTM ya lo tiene otro ejemplar vigente.";
const MSG_FICHA = "Esa ficha ya la tiene otro título.";
/** Deshace el alta de quien escribió una ficha y la perdió por un instante. */
const FICHA_TOMADA = new Error(MSG_FICHA);
const form = (msg: string) => ({ errores: { form: msg } });

async function enCatalogo(tx: Tx, catalogo: string, codigo: string) {
  const [fila] = await tx
    .select({ id: schema.catalogoValor.id })
    .from(schema.catalogoValor)
    .where(
      and(
        eq(schema.catalogoValor.catalogo, catalogo),
        eq(schema.catalogoValor.codigo, codigo),
        eq(schema.catalogoValor.activo, true),
      ),
    );
  return !!fila;
}

/** Es tesis si su categoría es Tesis: no se captura aparte. */
async function conTesis(ficha: Record<string, unknown>) {
  const [tesis] = await db
    .select({ id: schema.categoria.id })
    .from(schema.categoria)
    .where(eq(schema.categoria.nombre, CATEGORIA_TESIS));
  return { ...ficha, esTesis: !!tesis && ficha.categoriaId === tesis.id };
}

async function bloqueosFicha(
  tx: Tx,
  f: Ficha,
  errores: Errores,
  antes?: typeof titulo.$inferSelect,
) {
  const [cat] = await tx
    .select({ activa: schema.categoria.activa })
    .from(schema.categoria)
    .where(eq(schema.categoria.id, f.categoriaId));
  if (!cat?.activa && f.categoriaId !== antes?.categoriaId)
    errores.categoriaId = "Elige una categoría activa.";
  for (const [campo, catalogo] of [
    ["idioma", "idioma"],
    ["paisPublicacion", "pais"],
    ["carrera", "carrera"],
  ] as const) {
    const v = f[campo];
    if (v && v !== antes?.[campo] && !(await enCatalogo(tx, catalogo, v)))
      errores[campo] = "Elige un valor de la lista.";
  }
  const lugar = f.lugarPublicacion;
  // Algunos migrados traen números: se conservan mientras no se cambien.
  if (
    lugar &&
    lugar !== antes?.lugarPublicacion &&
    !admite("sinDigitos", lugar)
  )
    errores.lugarPublicacion = "El lugar no lleva números.";
}

async function bloqueosEjemplares(
  tx: Tx,
  lista: EjemplarDatos[],
  prefijo: (i: number) => string,
  errores: Errores,
  antes?: { id: string; obtencion: string | null },
) {
  const vigentes = await tx
    .select({ utm: ejemplar.numeroUtm })
    .from(ejemplar)
    .where(
      and(
        inArray(
          ejemplar.numeroUtm,
          lista.map((e) => e.numeroUtm),
        ),
        ne(ejemplar.estado, "baja"),
        antes && ne(ejemplar.id, antes.id),
      ),
    );
  for (const [i, e] of lista.entries())
    if (vigentes.some((v) => v.utm === e.numeroUtm))
      errores[`${prefijo(i)}numeroUtm`] = MSG_UTM;
  for (const [i, e] of lista.entries())
    if (
      e.obtencion &&
      e.obtencion !== antes?.obtencion &&
      !(await enCatalogo(tx, "obtencion", e.obtencion))
    )
      errores[`${prefijo(i)}obtencion`] = "Elige un valor de la lista.";
}

async function avisosTitulo(tx: Tx, f: Ficha, excluirId?: string) {
  const avisos: Aviso[] = [];
  const isbns = f.isbns.map((i) => i.isbn);
  if (isbns.length) {
    const filas = await tx
      .select({
        isbn: tituloIsbn.isbn,
        id: titulo.id,
        ficha: titulo.numeroFicha,
        titulo: titulo.titulo,
        edicion: titulo.edicion,
      })
      .from(tituloIsbn)
      .innerJoin(titulo, eq(tituloIsbn.tituloId, titulo.id))
      .where(
        and(
          inArray(tituloIsbn.isbn, isbns),
          excluirId ? ne(titulo.id, excluirId) : undefined,
        ),
      )
      // Orden fijo: el texto del aviso debe salir igual al confirmarlo.
      .orderBy(titulo.numeroFicha);
    for (const isbn of isbns) {
      const fichas = [
        ...new Set(filas.filter((x) => x.isbn === isbn).map((x) => x.ficha)),
      ];
      if (fichas.length)
        avisos.push({
          texto: `El ISBN ${isbn} ya existe en la ficha ${fichas.join(", ")}.`,
        });
    }
    const minus = (s: string | null) => (s ?? "").toLowerCase();
    const duplicados = new Map(
      filas
        .filter(
          (x) =>
            minus(x.titulo) === minus(f.titulo) &&
            minus(x.edicion) === minus(f.edicion ?? null),
        )
        .map((x) => [x.id, x.ficha]),
    );
    for (const [id, ficha] of duplicados)
      avisos.push({
        texto: `Posible duplicado de la ficha ${ficha}: mismo título, edición e ISBN.`,
        href: `/admin/catalogo/${id}`,
      });
  }
  if (f.clasificacionLcc && !lccParsea(f.clasificacionLcc))
    avisos.push({
      texto: `La clasificación LCC «${f.clasificacionLcc}» no parece tener letras de clase y número.`,
    });
  return avisos;
}

/** Filas de `numero_apartado` de esos números; los que llevan letras nunca están ahí. */
const esApartado = (tipo: "ficha" | "utm", numeros: string[]) =>
  and(
    eq(numeroApartado.tipo, tipo),
    inArray(
      numeroApartado.numero,
      numeros.filter((x) => /^\d{1,9}$/.test(x)).map(Number),
    ),
  );

async function avisosUtm(tx: Tx, utms: string[]): Promise<Aviso[]> {
  if (!utms.length) return [];
  const filas = await tx
    .select({ utm: ejemplar.numeroUtm })
    .from(ejemplar)
    .where(and(inArray(ejemplar.numeroUtm, utms), eq(ejemplar.estado, "baja")));
  const conflictos = await tx
    .select({ numero: numeroApartado.numero, motivo: numeroApartado.motivo })
    .from(numeroApartado)
    .where(esApartado("utm", utms))
    .orderBy(numeroApartado.numero);
  // Lo eliminado ya no está en la base, pero el libro puede seguir en el estante con su etiqueta.
  const { rows: eliminados } = await tx.execute<{
    utm: string;
    titulo: string;
    el: string;
  }>(sql`
    select distinct on (utm) e->>'numeroUtm' as utm, antes->>'titulo' as titulo,
      to_json(creado_en)#>>'{}' as el
    from bitacora, jsonb_array_elements(antes->'ejemplares') e
    where entidad = 'titulo' and accion = 'eliminar'
      and e->>'numeroUtm' in ${utms}
    order by utm, creado_en desc`);
  return [
    ...[...new Set(filas.map((x) => x.utm))].map((utm) => ({
      clave: `utm-baja:${utm}`,
      texto: `El UTM ${utm} perteneció a un ejemplar dado de baja: confirma que se quitó su etiqueta.`,
    })),
    ...conflictos.map(({ numero, motivo }) => ({
      clave: `utm-conflicto:${numero}`,
      texto: `El UTM ${numero} ya existía en el sistema anterior: ${motivo}. Confirma que es el de este libro.`,
    })),
    ...eliminados.map((x) => ({
      clave: `utm-eliminado:${x.utm}`,
      texto: `El UTM ${x.utm} fue de «${x.titulo}», eliminado el ${fecha(x.el)}: confirma que es el de este libro.`,
    })),
    ...saltosUtm(utms, await siguienteUtm(tx)).map(({ utm, siguiente }) => ({
      clave: `utm-salto:${utm}`,
      texto: `El UTM ${utm} se salta la numeración: el siguiente es ${siguiente}.`,
    })),
  ];
}

/** Error de la ficha elegida, o `undefined` si se puede usar. */
async function bloqueoFicha(tx: Tx, numero: number, siguiente: number) {
  if (numero > siguiente)
    return `La siguiente ficha es ${siguiente}: deja el campo vacío para tomarla.`;
  if (await tx.$count(titulo, eq(titulo.numeroFicha, numero))) return MSG_FICHA;
}

async function avisosNumeroFicha(tx: Tx, numero: number): Promise<Aviso[]> {
  const conflictos = await tx
    .select({ motivo: numeroApartado.motivo })
    .from(numeroApartado)
    .where(esApartado("ficha", [String(numero)]));
  const { antes, creadoEn, entidad, accion } = schema.bitacora;
  const eliminados = await tx
    .select({ titulo: sql<string>`${antes}->>'titulo'`, el: creadoEn })
    .from(schema.bitacora)
    .where(
      and(
        eq(entidad, "titulo"),
        eq(accion, "eliminar"),
        sql`${antes}->>'numeroFicha' = ${String(numero)}`,
      ),
    )
    .orderBy(desc(creadoEn))
    .limit(1);
  return [
    ...conflictos.map(({ motivo }) => ({
      clave: `ficha-conflicto:${numero}`,
      texto: `La ficha ${numero} ya existía en el sistema anterior: ${motivo}. Confirma que es la de este título.`,
    })),
    ...eliminados.map((e) => ({
      clave: `ficha-eliminada:${numero}`,
      texto: `La ficha ${numero} fue de «${e.titulo}», eliminado el ${fecha(e.el.toISOString())}.`,
    })),
  ];
}

export type Revision = { error?: string; avisos: string[] };

const SOLO_LECTURA = { accessMode: "read only" } as const;

export async function revisarFicha(
  valor: unknown,
): Promise<Revision | undefined> {
  const { numero, error } = validarNumeroFicha(valor);
  if (error) return { error, avisos: [] };
  if (!numero) return;
  return db.transaction(async (tx) => {
    const siguiente = await siguienteFicha(tx);
    if (numero === siguiente) return { avisos: [] };
    const bloqueo = await bloqueoFicha(tx, numero, siguiente);
    if (bloqueo) return { error: bloqueo, avisos: [] };
    const avisos = await avisosNumeroFicha(tx, numero);
    return { avisos: avisos.map((a) => a.texto) };
  }, SOLO_LECTURA);
}

/**
 * Revisa, sin guardar nada, los UTM de un formulario: juntos, porque los seguidos no se saltan la numeración.
 * No revisa los vacíos ni el que ya tiene `ejemplarId`.
 */
export async function revisarUtms(
  valores: string[],
  ejemplarId?: string,
): Promise<(Revision | undefined)[]> {
  const { datos, errores } = validarEjemplares(
    valores.map((numeroUtm) => ({ numeroUtm })),
  );
  return db.transaction(async (tx) => {
    const [propio] = ejemplarId
      ? await tx.select().from(ejemplar).where(eq(ejemplar.id, ejemplarId))
      : [];
    await bloqueosEjemplares(
      tx,
      datos,
      (i) => `ejemplares.${i}.`,
      errores,
      propio,
    );
    const error = (i: number) => errores[`ejemplares.${i}.numeroUtm`];
    const utms = datos.map((e) => e.numeroUtm);
    const avisos = await avisosUtm(
      tx,
      utms.filter((utm, i) => !error(i) && utm !== propio?.numeroUtm),
    );
    return utms.map((utm, i) => {
      if (!valores[i].trim() || utm === propio?.numeroUtm) return undefined;
      if (error(i)) return { error: error(i), avisos: [] };
      return {
        avisos: avisos
          .filter((a) => a.clave?.endsWith(`:${utm}`))
          .map((a) => a.texto),
      };
    });
  }, SOLO_LECTURA);
}

// Convierte en error del campo el choque con un UTM vigente o con una ficha ocupada; relanza lo demás.
function errorNumero(
  e: unknown,
  utms: string[],
  ruta: (i: number) => string,
): { errores: Errores } {
  if (e === FICHA_TOMADA) return { errores: { numeroFicha: MSG_FICHA } };
  // Drizzle envuelve el error de pg en DrizzleQueryError (.cause).
  const c = ((e as { cause?: unknown })?.cause ?? e) as {
    code?: string;
    constraint?: string;
    detail?: string;
  };
  if (c.code === "23505" && c.constraint === "titulo_numero_ficha_unique")
    return { errores: { numeroFicha: MSG_FICHA } };
  if (c.code !== "23505" || c.constraint !== "ejemplar_utm_vigente") throw e;
  const i = Math.max(
    0,
    utms.findIndex((u) => c.detail?.includes(`=(${u})`)),
  );
  return { errores: { [ruta(i)]: MSG_UTM } };
}

async function bitacora(
  tx: Tx,
  usuarioId: string,
  accion: "crear" | "editar" | "eliminar" | "baja",
  entidad: "titulo" | "ejemplar",
  entidadId: string,
  antes: unknown,
  despues: unknown,
) {
  await tx
    .insert(schema.bitacora)
    .values({ usuarioId, accion, entidad, entidadId, antes, despues });
}

async function fichaCompleta(tx: Tx, id: string) {
  const [fila] = await tx.select().from(titulo).where(eq(titulo.id, id));
  if (!fila) return undefined;
  const isbns = await tx
    .select({ isbn: tituloIsbn.isbn, nota: tituloIsbn.nota })
    .from(tituloIsbn)
    .where(eq(tituloIsbn.tituloId, id));
  const materias = await tx
    .select({ materia: tituloMateria.materia })
    .from(tituloMateria)
    .where(eq(tituloMateria.tituloId, id));
  return { ...fila, isbns, materias: materias.map((m) => m.materia) };
}

async function guardarHijos(tx: Tx, id: string, f: Ficha) {
  if (f.isbns.length)
    await tx
      .insert(tituloIsbn)
      .values(f.isbns.map((i) => ({ ...i, tituloId: id })));
  if (f.materias.length)
    await tx
      .insert(tituloMateria)
      .values(f.materias.map((materia) => ({ materia, tituloId: id })));
}

export async function crearTitulo({
  ficha,
  ejemplares,
  confirmar,
  usuarioId,
}: {
  ficha: Record<string, unknown>;
  ejemplares: Record<string, unknown>[];
  /** Claves de los avisos que se confirmaron. */
  confirmar: string[];
  usuarioId: string;
}): Promise<Resultado> {
  const obligatorios = await getParametro("formulario.campos_obligatorios");
  const f = validarFicha(await conTesis(ficha), obligatorios);
  const e = validarEjemplares(ejemplares);
  const errores = { ...f.errores, ...e.errores };
  const elegida = validarNumeroFicha(ficha.numeroFicha);
  if (elegida.error) errores.numeroFicha = elegida.error;
  if (obligatorios.includes("ejemplares") && ejemplares.length === 0)
    errores.ejemplares = "Captura al menos un ejemplar.";
  if (Object.keys(errores).length) return { errores };

  const ruta = (i: number) => `ejemplares.${i}.numeroUtm`;
  try {
    return await db.transaction(async (tx) => {
      await bloqueosFicha(tx, f.datos, errores);
      await bloqueosEjemplares(tx, e.datos, (i) => `ejemplares.${i}.`, errores);
      const siguiente = await siguienteFicha(tx);
      // La siguiente la pone la secuencia: insertarla a mano la haría chocar en la próxima alta.
      const numero = elegida.numero === siguiente ? null : elegida.numero;
      const bloqueo = numero && (await bloqueoFicha(tx, numero, siguiente));
      if (bloqueo) errores.numeroFicha = bloqueo;
      if (Object.keys(errores).length) return { errores };
      const avisos = [
        ...(numero ? await avisosNumeroFicha(tx, numero) : []),
        ...(await avisosTitulo(tx, f.datos)),
        ...(await avisosUtm(
          tx,
          e.datos.map((x) => x.numeroUtm),
        )),
      ];
      if (faltaConfirmar(avisos, confirmar)) return { avisos };

      const { isbns, materias, ...columnas } = f.datos;
      const [nuevo] = await tx
        .insert(titulo)
        // La columna es de identidad: sin esto PostgreSQL rechaza un número elegido. Sin número, lo pone ella.
        .overridingSystemValue()
        .values({
          ...columnas,
          numeroFicha: numero ?? undefined,
          capturadoPor: usuarioId,
        })
        .returning({ id: titulo.id, ficha: titulo.numeroFicha });
      if (elegida.numero && elegida.numero !== nuevo.ficha) throw FICHA_TOMADA;
      await guardarHijos(tx, nuevo.id, f.datos);
      if (e.datos.length)
        await tx.insert(ejemplar).values(
          e.datos.map((x) => ({
            ...x,
            tituloId: nuevo.id,
            capturadoPor: usuarioId,
          })),
        );
      const despues = {
        ...(await fichaCompleta(tx, nuevo.id)),
        ejemplares: e.datos,
      };
      await bitacora(tx, usuarioId, "crear", "titulo", nuevo.id, null, despues);
      return nuevo;
    });
  } catch (err) {
    return errorNumero(
      err,
      e.datos.map((x) => x.numeroUtm),
      ruta,
    );
  }
}

export async function actualizarTitulo({
  id,
  ficha,
  version,
  confirmar,
  usuarioId,
}: {
  id: string;
  ficha: Record<string, unknown>;
  /** `actualizado_en` del título cuando se abrió el formulario. */
  version: string;
  /** Claves de los avisos que se confirmaron. */
  confirmar: string[];
  usuarioId: string;
}): Promise<Resultado> {
  const f = validarFicha(
    await conTesis(ficha),
    await getParametro("formulario.campos_obligatorios"),
  );
  if (Object.keys(f.errores).length) return { errores: f.errores };

  return db.transaction(async (tx) => {
    // De uno en uno: dos personas que guardan a la vez verían la misma versión.
    await tx
      .select({ id: titulo.id })
      .from(titulo)
      .where(eq(titulo.id, id))
      .for("no key update");
    const antes = await fichaCompleta(tx, id);
    if (!antes) return form("El título no existe.");
    const errores: Errores = {};
    await bloqueosFicha(tx, f.datos, errores, antes);
    if (Object.keys(errores).length) return { errores };
    const avisos = await avisosTitulo(tx, f.datos, id);
    const actual = antes.actualizadoEn.toISOString();
    if (version !== actual)
      avisos.unshift({
        // Se confirma una versión concreta: no autoriza a pisar un cambio que llegó después.
        clave: actual,
        texto:
          "Alguien guardó cambios en este título después de que lo abriste. Si guardas, los tuyos reemplazan a los suyos; los suyos quedan en el historial de cambios.",
      });
    if (faltaConfirmar(avisos, confirmar)) return { avisos };

    const { isbns, materias, ...columnas } = f.datos;
    await tx.update(titulo).set(columnas).where(eq(titulo.id, id));
    await tx.delete(tituloIsbn).where(eq(tituloIsbn.tituloId, id));
    await tx.delete(tituloMateria).where(eq(tituloMateria.tituloId, id));
    await guardarHijos(tx, id, f.datos);
    const despues = await fichaCompleta(tx, id);
    await bitacora(tx, usuarioId, "editar", "titulo", id, antes, despues);
    return { id };
  });
}

export async function eliminarTitulo({
  id,
  usuarioId,
}: {
  id: string;
  usuarioId: string;
}): Promise<Resultado> {
  return db.transaction(async (tx) => {
    const antes = await fichaCompleta(tx, id);
    if (!antes) return form("El título no existe.");
    // shortcut: bloquea todo título migrado; quitar al migrar el historial de préstamos (fase 2), cuando la comprobación de historial lo cubra.
    if (antes.migrado)
      return form(
        "Título migrado del sistema anterior: no se puede eliminar hasta migrar su historial de préstamos.",
      );
    const ejemplares = await tx
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.tituloId, id));
    const [historial] = await tx
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .innerJoin(ejemplar, eq(prestamoItem.ejemplarId, ejemplar.id))
      .where(eq(ejemplar.tituloId, id))
      .limit(1);
    if (historial)
      return form(
        "El título tiene historial de préstamos: da de baja sus ejemplares.",
      );
    await tx.delete(ejemplar).where(eq(ejemplar.tituloId, id));
    await tx.delete(titulo).where(eq(titulo.id, id));
    await bitacora(
      tx,
      usuarioId,
      "eliminar",
      "titulo",
      id,
      { ...antes, ejemplares },
      null,
    );
    return { id };
  });
}

export async function agregarEjemplar({
  tituloId,
  ejemplar: entrada,
  confirmar,
  usuarioId,
}: {
  tituloId: string;
  ejemplar: Record<string, unknown>;
  /** Claves de los avisos que se confirmaron. */
  confirmar: string[];
  usuarioId: string;
}): Promise<Resultado> {
  const v = validarEjemplares([entrada], () => "");
  if (Object.keys(v.errores).length) return { errores: v.errores };
  const [datos] = v.datos;

  try {
    return await db.transaction(async (tx) => {
      const [t] = await tx
        .select({ id: titulo.id })
        .from(titulo)
        .where(eq(titulo.id, tituloId));
      if (!t) return form("El título no existe.");
      const errores: Errores = {};
      await bloqueosEjemplares(tx, [datos], () => "", errores);
      if (Object.keys(errores).length) return { errores };
      const avisos = await avisosUtm(tx, [datos.numeroUtm]);
      if (faltaConfirmar(avisos, confirmar)) return { avisos };

      const [nuevo] = await tx
        .insert(ejemplar)
        .values({ ...datos, tituloId, capturadoPor: usuarioId })
        .returning();
      await bitacora(tx, usuarioId, "crear", "ejemplar", nuevo.id, null, nuevo);
      return { id: nuevo.id };
    });
  } catch (err) {
    return errorNumero(err, [datos.numeroUtm], () => "numeroUtm");
  }
}

const EDITABLES = ["disponible", "no_disponible"];

export async function actualizarEjemplar({
  id,
  ejemplar: entrada,
  estado,
  confirmar,
  usuarioId,
}: {
  id: string;
  ejemplar: Record<string, unknown>;
  estado?: "disponible" | "no_disponible";
  /** Claves de los avisos que se confirmaron. */
  confirmar: string[];
  usuarioId: string;
}): Promise<Resultado> {
  const v = validarEjemplares([entrada], () => "");
  if (Object.keys(v.errores).length) return { errores: v.errores };
  const [datos] = v.datos;

  try {
    return await db.transaction(async (tx) => {
      const [antes] = await tx
        .select()
        .from(ejemplar)
        .where(eq(ejemplar.id, id))
        .for("update");
      if (!antes) return form("El ejemplar no existe.");
      if (antes.estado === "baja")
        return form("Un ejemplar dado de baja no se puede editar.");
      const errores: Errores = {};
      if (
        estado &&
        estado !== antes.estado &&
        !EDITABLES.includes(antes.estado)
      )
        errores.estado = "El estado actual no se puede cambiar a mano.";
      await bloqueosEjemplares(tx, [datos], () => "", errores, antes);
      if (Object.keys(errores).length) return { errores };
      const avisos =
        datos.numeroUtm === antes.numeroUtm
          ? []
          : await avisosUtm(tx, [datos.numeroUtm]);
      if (faltaConfirmar(avisos, confirmar)) return { avisos };

      const [despues] = await tx
        .update(ejemplar)
        .set({ ...datos, ...(estado && { estado }) })
        .where(eq(ejemplar.id, id))
        .returning();
      await bitacora(tx, usuarioId, "editar", "ejemplar", id, antes, despues);
      return { id };
    });
  } catch (err) {
    return errorNumero(err, [datos.numeroUtm], () => "numeroUtm");
  }
}

export async function darDeBajaEjemplar({
  id,
  motivo,
  usuarioId,
}: {
  id: string;
  motivo: unknown;
  usuarioId: string;
}): Promise<Resultado> {
  const errores: Errores = {};
  const m = texto(motivo, "motivo", errores);
  if (!m)
    return {
      errores: { motivo: errores.motivo ?? "El motivo es obligatorio." },
    };

  return db.transaction(async (tx) => {
    const [antes] = await tx
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.id, id))
      .for("update");
    if (!antes) return form("El ejemplar no existe.");
    if (antes.estado === "baja")
      return form("El ejemplar ya está dado de baja.");
    const bloqueo = bloqueoBaja(antes.estado);
    if (bloqueo) return form(bloqueo);
    const [vivo] = await tx
      .select({ id: prestamoItem.id })
      .from(prestamoItem)
      .where(and(eq(prestamoItem.ejemplarId, id), eq(prestamoItem.vivo, true)))
      .limit(1);
    if (vivo) return form("El ejemplar tiene un préstamo vivo.");
    const [despues] = await tx
      .update(ejemplar)
      .set({ estado: "baja", bajaEn: new Date(), motivoBaja: m })
      .where(eq(ejemplar.id, id))
      .returning();
    await bitacora(tx, usuarioId, "baja", "ejemplar", id, antes, despues);
    return { id };
  });
}

// ---------- Lecturas ----------

const esUuid = (v: unknown): v is string => z.uuid().safeParse(v).success;

// cache: la página y el título de la pestaña piden lo mismo en una sola petición.
export const obtenerTitulo = cache(async (id: string) => {
  if (!esUuid(id)) return undefined;
  const [fila] = await db.select().from(titulo).where(eq(titulo.id, id));
  if (!fila) return undefined;
  const [isbns, materias, ejemplares] = await Promise.all([
    db
      .select({ isbn: tituloIsbn.isbn, nota: tituloIsbn.nota })
      .from(tituloIsbn)
      .where(eq(tituloIsbn.tituloId, id)),
    db
      .select({ materia: tituloMateria.materia })
      .from(tituloMateria)
      .where(eq(tituloMateria.tituloId, id)),
    db
      .select()
      .from(ejemplar)
      .where(eq(ejemplar.tituloId, id))
      // El UTM es texto: por largo primero, para que 4 quede antes que 3131.
      .orderBy(
        ejemplar.creadoEn,
        sql`length(${ejemplar.numeroUtm})`,
        ejemplar.numeroUtm,
      ),
  ]);
  return {
    ...fila,
    isbns,
    materias: materias.map((m) => m.materia),
    ejemplares,
  };
});

/** Todos los valores, también los inactivos: los títulos viejos los conservan y hay que poder mostrarlos. */
export async function opcionesCatalogo() {
  const valores = await db
    .select()
    .from(schema.catalogoValor)
    .orderBy(schema.catalogoValor.orden, schema.catalogoValor.etiqueta);
  const de = (c: string) =>
    valores
      .filter((v) => v.catalogo === c)
      .map(({ codigo, etiqueta, activo }) => ({ codigo, etiqueta, activo }));
  const categorias = await db
    .select()
    .from(schema.categoria)
    .orderBy(schema.categoria.orden, schema.categoria.nombre);
  return {
    categorias,
    idiomas: de("idioma"),
    paises: de("pais"),
    carreras: de("carrera"),
    obtenciones: de("obtencion"),
  };
}
