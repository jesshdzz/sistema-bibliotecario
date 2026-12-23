import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { DATOS_ANEXOS } from "./biblioteca";

// ---------- Registro único de claves (spec 04, sección 2) ----------

const ENTERO = "Escribe un número entero.";
const entero = (max: number) =>
  z
    .number({ error: ENTERO })
    .int(ENTERO)
    .min(1, "Debe ser al menos 1.")
    .max(max, `Debe ser ${max} como máximo.`);

const hora = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Escribe una hora válida.");

// Sin dominios, nadie podría registrarse con ese tipo de cuenta.
const dominios = z
  .array(
    z
      .string()
      .regex(
        /^[a-z0-9-]+(\.[a-z0-9-]+)+$/,
        "Escribe solo el dominio, por ejemplo gs.utm.mx.",
      ),
  )
  .min(1, "Escribe al menos un dominio.");

/** Campos del alta de títulos que se pueden exigir; título y categoría se exigen siempre. */
export const CAMPOS_EXIGIBLES = {
  ejemplares: "Al menos un ejemplar",
  mencionResponsabilidad: "Mención de responsabilidad",
  autorPrincipal: "Autor principal",
  tipoAutor: "Tipo de autor",
  tipo: "Tipo de material",
  clasificacionLcc: "Clasificación LCC",
  edicion: "Edición",
  editorial: "Editorial",
  lugarPublicacion: "Lugar de publicación",
  paisPublicacion: "País",
  idioma: "Idioma",
  fechaPublicacion: "Fecha de publicación",
  pieImprenta: "Pie de imprenta",
  descripcionFisica: "Descripción física",
  coleccionSerie: "Colección o serie",
  ...DATOS_ANEXOS,
  notasGenerales: "Notas generales",
  notasContenido: "Notas de contenido",
  contenido: "Contenido (índice)",
  isbns: "ISBN",
  materias: "Encabezamientos de materia (temas)",
};
const FIJOS = ["titulo", "categoriaId"];

export const GRUPOS = {
  biblioteca: "Horario de atención",
  prestamos: "Préstamos",
  sanciones: "Sanciones",
  registro: "Registro de cuentas",
  libros: "Captura de libros",
} as const;
export type Grupo = keyof typeof GRUPOS;

export const PARAMETROS = {
  "biblioteca.horario": {
    grupo: "biblioteca",
    etiqueta: "Horario",
    defecto: { dias: [1, 2, 3, 4, 5], abre: "07:00", cierra: "20:00" },
    // `dias`: 1 es lunes y 7 es domingo.
    // shortcut: un mismo horario para todos los días abiertos; pasar a uno por día si la biblioteca lo pide.
    esquema: z
      .object({
        dias: z
          .array(
            z
              .number({ error: "Día no válido." })
              .int("Día no válido.")
              .min(1, "Día no válido.")
              .max(7, "Día no válido."),
          )
          .min(1, "Elige al menos un día."),
        abre: hora,
        cierra: hora,
      })
      .refine(
        (h) => h.abre < h.cierra,
        "La hora de cierre debe ser posterior a la de apertura.",
      ),
  },
  "prestamo.ventana_recogida_min": {
    grupo: "prestamos",
    etiqueta: "Minutos para recoger una solicitud",
    defecto: 30,
    esquema: entero(1440),
  },
  "prestamo.max_libros": {
    grupo: "prestamos",
    etiqueta: "Máximo de libros por préstamo",
    defecto: 3,
    esquema: entero(50),
  },
  "prestamo.hora_vencimiento": {
    grupo: "prestamos",
    etiqueta: "Hora de devolución, el siguiente día hábil",
    defecto: "10:00",
    esquema: hora,
  },
  "sala.horas": {
    grupo: "prestamos",
    etiqueta: "Horas de uso en sala",
    defecto: 2,
    esquema: entero(24),
  },
  "sancion.llamados_para_sancion": {
    grupo: "sanciones",
    etiqueta: "Llamados de atención que equivalen a una sanción",
    defecto: 3,
    esquema: entero(50),
  },
  "sancion.multas_activas": {
    grupo: "sanciones",
    etiqueta: "Aplicar sanciones",
    defecto: true,
    esquema: z.boolean(),
  },
  "registro.dominios_alumno": {
    grupo: "registro",
    etiqueta: "Dominios de correo de alumnos",
    defecto: ["gs.utm.mx"],
    esquema: dominios,
  },
  "registro.dominios_trabajador": {
    grupo: "registro",
    etiqueta: "Dominios de correo de empleados y profesores",
    defecto: ["gs.utm.mx", "mixteco.utm.mx"],
    esquema: dominios,
  },
  // `por_carrera` se edita en el catálogo de carreras.
  "registro.semestre_max": {
    grupo: "registro",
    etiqueta: "Semestre máximo de las carreras que no indican otro",
    defecto: { por_defecto: 10, por_carrera: { POS: 4, MAE: 4 } },
    esquema: z.object({
      por_defecto: entero(20),
      por_carrera: z.record(z.string(), entero(20)),
    }),
  },
  // Nombres de los campos del formulario.
  "formulario.campos_obligatorios": {
    grupo: "libros",
    etiqueta: "Campos obligatorios al capturar un título",
    defecto: [...FIJOS, "ejemplares"],
    esquema: z.array(
      z.enum([...FIJOS, ...Object.keys(CAMPOS_EXIGIBLES)], {
        error: "Campo no válido.",
      }),
    ),
  },
} satisfies Record<
  string,
  { grupo: Grupo; etiqueta: string; defecto: unknown; esquema: z.ZodType }
>;

export type Clave = keyof typeof PARAMETROS;
export type Parametros = {
  [K in Clave]: z.infer<(typeof PARAMETROS)[K]["esquema"]>;
};
/** Cada cambio recibe el valor guardado, para poder tocar solo una parte. */
export type Cambios = { [K in Clave]?: (actual: Parametros[K]) => unknown };

/** Valor guardado si cumple su esquema; si falta o no es válido, el valor por defecto. */
export function valorDe<K extends Clave>(
  clave: K,
  guardado: unknown,
): Parametros[K] {
  const { defecto, esquema } = PARAMETROS[clave];
  const r = esquema.safeParse(guardado);
  return (r.success ? r.data : defecto) as Parametros[K];
}

/** Lo que envía el formulario de un grupo, todavía sin validar. */
export function cambiosFormulario(grupo: Grupo, f: FormData): Cambios {
  const texto = (n: string) => String(f.get(n) ?? "").trim();
  const numero = (n: string) => (texto(n) ? Number(texto(n)) : undefined);
  const lista = (n: string) => [
    ...new Set(
      texto(n)
        .split(/[\s,]+/)
        .map((d) => d.replace(/^@/, "").toLowerCase())
        .filter(Boolean),
    ),
  ];
  const compuestos: Cambios = {
    "registro.semestre_max": (actual) => ({
      ...actual,
      por_defecto: numero("registro.semestre_max"),
    }),
    "formulario.campos_obligatorios": () => [
      ...FIJOS,
      ...f.getAll("formulario.campos_obligatorios"),
    ],
    "biblioteca.horario": () => ({
      dias: f.getAll("biblioteca.horario.dias").map(Number),
      abre: texto("biblioteca.horario.abre"),
      cierra: texto("biblioteca.horario.cierra"),
    }),
  };
  return Object.fromEntries(
    Object.entries(PARAMETROS)
      .filter(([, p]) => p.grupo === grupo)
      .map(([clave, { defecto }]) => [
        clave,
        compuestos[clave as Clave] ??
          (() =>
            typeof defecto === "number"
              ? numero(clave)
              : typeof defecto === "boolean"
                ? f.has(clave)
                : Array.isArray(defecto)
                  ? lista(clave)
                  : texto(clave)),
      ]),
  );
}

export const DIAS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

/** «Lunes a viernes, de 07:00 a 20:00». */
export function textoHorario(h: Parametros["biblioteca.horario"]): string {
  const tramos: number[][] = [];
  for (const d of [...h.dias].sort()) {
    const ultimo = tramos.at(-1);
    if (ultimo?.at(-1) === d - 1) ultimo.push(d);
    else tramos.push([d]);
  }
  const dias = new Intl.ListFormat("es").format(
    tramos.flatMap((t) =>
      t.length > 2
        ? `${DIAS[t[0] - 1]} a ${DIAS[t[t.length - 1] - 1]}`
        : t.map((d) => DIAS[d - 1]),
    ),
  );
  return `${dias[0].toUpperCase()}${dias.slice(1)}, de ${h.abre} a ${h.cierra}`;
}

// ---------- Lectura ----------

// shortcut: sin caché; añadir una por clave si la lectura pesa.
export async function getParametro<K extends Clave>(
  clave: K,
): Promise<Parametros[K]> {
  const [fila] = await db
    .select({ valor: schema.parametro.valor })
    .from(schema.parametro)
    .where(eq(schema.parametro.clave, clave));
  return valorDe(clave, fila?.valor);
}

export async function getParametros(): Promise<Parametros> {
  const filas = await db
    .select({ clave: schema.parametro.clave, valor: schema.parametro.valor })
    .from(schema.parametro);
  return Object.fromEntries(
    (Object.keys(PARAMETROS) as Clave[]).map((clave) => [
      clave,
      valorDe(clave, filas.find((f) => f.clave === clave)?.valor),
    ]),
  ) as Parametros;
}
