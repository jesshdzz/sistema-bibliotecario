import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { tipoUsuario, user } from "./auth";

export const tipoMaterial = pgEnum("tipo_material", [
  "libro",
  "revista",
  "articulo",
]);

export const estadoEjemplar = pgEnum("estado_ejemplar", [
  "disponible",
  "apartado",
  "prestado",
  "en_sala",
  "no_disponible",
  "baja",
]);

export const modalidadPrestamo = pgEnum("modalidad_prestamo", [
  "domicilio",
  "sala",
  "fotocopia",
]);

export const estadoPrestamo = pgEnum("estado_prestamo", [
  "pre_prestamo",
  "activo",
  "vencido",
  "devuelto",
  "cancelado",
]);

/** `no_entregada`: la biblioteca no pudo entregarla, así que no cuenta contra la persona. */
export const motivoCancelacion = pgEnum("motivo_cancelacion", [
  "persona",
  "no_recogida",
  "suspension",
  "no_entregada",
]);

export const tipoAutor = pgEnum("tipo_autor", [
  "personal",
  "corporativo",
  "congreso",
]);

export const condicionDevolucion = pgEnum("condicion_devolucion", [
  "bueno",
  "danado",
]);

export const tipoNoHabil = pgEnum("tipo_no_habil", [
  "vacaciones",
  "festivo",
  "suspension",
  "otro",
]);

export const categoria = pgTable("categoria", {
  id: uuid("id").primaryKey().defaultRandom(),
  nombre: text("nombre").notNull().unique(),
  permiteDomicilio: boolean("permite_domicilio").notNull().default(true),
  permiteFotocopia: boolean("permite_fotocopia").notNull().default(true),
  orden: integer("orden").notNull().default(0),
  activa: boolean("activa").notNull().default(true),
});

export const catalogoValor = pgTable(
  "catalogo_valor",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    catalogo: text("catalogo").notNull(),
    codigo: text("codigo").notNull(),
    etiqueta: text("etiqueta").notNull(),
    activo: boolean("activo").notNull().default(true),
    orden: integer("orden").notNull().default(0),
  },
  (t) => [
    uniqueIndex("catalogo_valor_catalogo_codigo").on(t.catalogo, t.codigo),
  ],
);

export const titulo = pgTable(
  "titulo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titulo: text("titulo").notNull(),
    editorial: text("editorial"),
    tipo: tipoMaterial("tipo"),
    migrado: boolean("migrado").notNull().default(false),
    numeroFicha: integer("numero_ficha")
      .notNull()
      .generatedAlwaysAsIdentity()
      .unique(),
    categoriaId: uuid("categoria_id")
      .notNull()
      .references(() => categoria.id, { onDelete: "restrict" }),
    autorPrincipal: text("autor_principal"),
    tipoAutor: tipoAutor("tipo_autor"),
    mencionResponsabilidad: text("mencion_responsabilidad"),
    edicion: text("edicion"),
    lugarPublicacion: text("lugar_publicacion"),
    paisPublicacion: text("pais_publicacion"),
    idioma: text("idioma"),
    fechaPublicacion: text("fecha_publicacion"),
    pieImprenta: text("pie_imprenta"),
    descripcionFisica: text("descripcion_fisica"),
    coleccionSerie: text("coleccion_serie"),
    notasGenerales: text("notas_generales"),
    notasContenido: text("notas_contenido"),
    notasTesis: text("notas_tesis"),
    contenido: text("contenido"),
    coautor: text("coautor"),
    traductor: text("traductor"),
    editor: text("editor"),
    compilador: text("compilador"),
    coordinador: text("coordinador"),
    asesor: text("asesor"),
    ilustrador: text("ilustrador"),
    prologo: text("prologo"),
    prefacio: text("prefacio"),
    introduccion: text("introduccion"),
    esTesis: boolean("es_tesis").notNull().default(false),
    carrera: text("carrera"),
    clasificacionLcc: text("clasificacion_lcc"),
    clasificacionLccOrden: text("clasificacion_lcc_orden"),
    capturadoPor: text("capturado_por").references(() => user.id, {
      onDelete: "set null",
    }),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("titulo_titulo_idx").on(t.titulo),
    index("titulo_categoria_idx").on(t.categoriaId),
    index("titulo_lcc_orden_idx").on(t.clasificacionLccOrden),
  ],
);

// Texto de búsqueda de cada título (src/lib/busqueda.ts). Lo escriben los disparadores de
// drizzle/0014_texto_busqueda.sql: un campo nuevo que deba encontrarse se agrega allá.
export const tituloBusqueda = pgTable(
  "titulo_busqueda",
  {
    tituloId: uuid("titulo_id")
      .primaryKey()
      .references(() => titulo.id, { onDelete: "cascade" }),
    texto: text("texto").notNull(),
  },
  (t) => [
    index("titulo_busqueda_texto_trgm_idx").using(
      "gin",
      sql`${t.texto} gin_trgm_ops`,
    ),
    index("titulo_busqueda_texto_fts_idx").using(
      "gin",
      sql`to_tsvector('spanish', ${t.texto})`,
    ),
  ],
);

export const tituloMateria = pgTable(
  "titulo_materia",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tituloId: uuid("titulo_id")
      .notNull()
      .references(() => titulo.id, { onDelete: "cascade" }),
    materia: text("materia").notNull(),
  },
  (t) => [
    uniqueIndex("titulo_materia_unica").on(t.tituloId, t.materia),
    index("titulo_materia_materia_idx").on(t.materia),
  ],
);

// MARC 020 es repetible y el ISBN se repite legítimamente entre ediciones y colecciones.
export const tituloIsbn = pgTable(
  "titulo_isbn",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tituloId: uuid("titulo_id")
      .notNull()
      .references(() => titulo.id, { onDelete: "cascade" }),
    isbn: text("isbn").notNull(),
    nota: text("nota"),
  },
  (t) => [
    uniqueIndex("titulo_isbn_unico").on(t.tituloId, t.isbn),
    index("titulo_isbn_isbn_idx").on(t.isbn),
  ],
);

export const ejemplar = pgTable(
  "ejemplar",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tituloId: uuid("titulo_id")
      .notNull()
      .references(() => titulo.id, { onDelete: "restrict" }),
    numeroUtm: text("numero_utm").notNull(),
    volumen: text("volumen"),
    copia: text("copia"),
    obtencion: text("obtencion"),
    estado: estadoEjemplar("estado").notNull().default("disponible"),
    capturadoPor: text("capturado_por").references(() => user.id, {
      onDelete: "set null",
    }),
    bajaEn: timestamp("baja_en", { withTimezone: true }),
    motivoBaja: text("motivo_baja"),
    /** Se buscó para entregarlo y no apareció en el estante. */
    noEncontradoEn: timestamp("no_encontrado_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (t) => [
    index("ejemplar_titulo_idx").on(t.tituloId),
    uniqueIndex("ejemplar_utm_vigente")
      .on(t.numeroUtm)
      .where(sql`${t.estado} <> 'baja'`),
    check(
      "ejemplar_baja_coherente",
      sql`(${t.estado} = 'baja') = (${t.bajaEn} is not null and ${t.motivoBaja} is not null)`,
    ),
    check(
      "ejemplar_no_encontrado_no_disponible",
      sql`${t.noEncontradoEn} is null or ${t.estado} = 'no_disponible'`,
    ),
  ],
);

// Números que el sistema anterior ya usaba y no se migraron: el libro puede seguir en el estante con
// ellos, así que no se ofrecen como libres.
// La llena scripts/migracion/libros.ts; la fila se queda aunque el número se use, por si se usó por error.
export const numeroApartado = pgTable(
  "numero_apartado",
  {
    tipo: text("tipo", { enum: ["ficha", "utm"] }).notNull(),
    numero: integer("numero").notNull(),
    motivo: text("motivo").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tipo, t.numero] }),
    check("numero_apartado_tipo", sql`${t.tipo} in ('ficha', 'utm')`),
  ],
);

export const prestamo = pgTable(
  "prestamo",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    folio: integer("folio").notNull().generatedAlwaysAsIdentity().unique(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    modalidad: modalidadPrestamo("modalidad").notNull(),
    estado: estadoPrestamo("estado").notNull().default("pre_prestamo"),
    credencialRetenida: boolean("credencial_retenida").notNull().default(false),
    limiteRecogida: timestamp("limite_recogida", { withTimezone: true }),
    activadoEn: timestamp("activado_en", { withTimezone: true }),
    atendidoPor: text("atendido_por").references(() => user.id, {
      onDelete: "set null",
    }),
    venceEn: timestamp("vence_en", { withTimezone: true }),
    tipoUsuario: tipoUsuario("tipo_usuario"),
    carrera: text("carrera"),
    semestre: integer("semestre"),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
    cerradoEn: timestamp("cerrado_en", { withTimezone: true }),
    motivoCancelacion: motivoCancelacion("motivo_cancelacion"),
  },
  (t) => [
    uniqueIndex("prestamo_un_vivo_por_usuario")
      .on(t.usuarioId)
      .where(sql`${t.estado} in ('pre_prestamo', 'activo', 'vencido')`),
    index("prestamo_estado_idx").on(t.estado),
    check(
      "prestamo_estado_coherente",
      sql`(${t.estado} <> 'pre_prestamo' or ${t.limiteRecogida} is not null)
        and (${t.estado} not in ('activo', 'vencido', 'devuelto') or (${t.activadoEn} is not null and ${t.venceEn} is not null))
        and (${t.estado} in ('devuelto', 'cancelado')) = (${t.cerradoEn} is not null)`,
    ),
    check("prestamo_vencido_no_se_guarda", sql`${t.estado} <> 'vencido'`),
    check(
      "prestamo_entregado_con_tipo",
      sql`${t.activadoEn} is null or ${t.tipoUsuario} is not null`,
    ),
    check(
      "prestamo_cancelado_con_motivo",
      sql`(${t.estado} = 'cancelado') = (${t.motivoCancelacion} is not null)`,
    ),
  ],
);

export const prestamoItem = pgTable(
  "prestamo_item",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    prestamoId: uuid("prestamo_id")
      .notNull()
      .references(() => prestamo.id, { onDelete: "cascade" }),
    ejemplarId: uuid("ejemplar_id")
      .notNull()
      .references(() => ejemplar.id, { onDelete: "restrict" }),
    vivo: boolean("vivo").notNull().default(true),
    devueltoEn: timestamp("devuelto_en", { withTimezone: true }),
    condicionDevolucion: condicionDevolucion("condicion_devolucion"),
    notaDevolucion: text("nota_devolucion"),
  },
  (t) => [
    uniqueIndex("prestamo_item_un_vivo_por_ejemplar")
      .on(t.ejemplarId)
      .where(sql`${t.vivo} = true`),
    index("prestamo_item_prestamo_idx").on(t.prestamoId),
    index("prestamo_item_ejemplar_idx").on(t.ejemplarId),
    check(
      "prestamo_item_vivo_sin_devolucion",
      sql`not ${t.vivo} or ${t.devueltoEn} is null`,
    ),
  ],
);

// Préstamos del sistema anterior, uno por libro y sin datos personales (Q29): solo para estadísticas.
// La llena scripts/migracion/prestamos.ts y nadie más la escribe.
export const prestamoHeredado = pgTable(
  "prestamo_heredado",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tituloId: uuid("titulo_id")
      .notNull()
      .references(() => titulo.id, { onDelete: "restrict" }),
    ejemplarId: uuid("ejemplar_id").references(() => ejemplar.id, {
      onDelete: "restrict",
    }),
    modalidad: modalidadPrestamo("modalidad"),
    // Nulo es el código 3 del sistema anterior: una cuenta institucional, no una persona (Q30).
    tipoUsuario: tipoUsuario("tipo_usuario"),
    prestadoEn: timestamp("prestado_en", { withTimezone: true }).notNull(),
    devueltoEn: timestamp("devuelto_en", { withTimezone: true }),
  },
  (t) => [
    index("prestamo_heredado_titulo_idx").on(t.tituloId),
    index("prestamo_heredado_ejemplar_idx").on(t.ejemplarId),
    check(
      "prestamo_heredado_fechas",
      sql`${t.devueltoEn} is null or ${t.devueltoEn} >= ${t.prestadoEn}`,
    ),
  ],
);

/**
 * Parámetros editables del reglamento. Se editan desde la pantalla de configuración
 */
export const parametro = pgTable("parametro", {
  clave: text("clave").primaryKey(),
  valor: jsonb("valor").notNull(),
  descripcion: text("descripcion"),
  actualizadoEn: timestamp("actualizado_en", { withTimezone: true })
    .notNull()
    .defaultNow(),
  actualizadoPor: text("actualizado_por").references(() => user.id, {
    onDelete: "set null",
  }),
});

/** Feriados y suspensiones, una fila por fecha. Se capturan y se quitan por rango (src/lib/configuracion.ts). */
export const diaNoHabil = pgTable("dia_no_habil", {
  fecha: date("fecha").primaryKey(),
  tipo: tipoNoHabil("tipo").notNull().default("otro"),
  motivo: text("motivo").notNull(),
});

export const bitacora = pgTable(
  "bitacora",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    usuarioId: text("usuario_id").references(() => user.id, {
      onDelete: "set null",
    }),
    accion: text("accion").notNull(),
    entidad: text("entidad").notNull(),
    entidadId: text("entidad_id"),
    antes: jsonb("antes"),
    despues: jsonb("despues"),
    creadoEn: timestamp("creado_en", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    index("bitacora_entidad_idx").on(t.entidad, t.entidadId),
    index("bitacora_creado_en_idx").on(t.creadoEn),
  ],
);
