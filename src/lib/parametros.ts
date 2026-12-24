import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import { DATOS_ANEXOS, MODALIDADES, type Modalidad } from "./biblioteca";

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

const DIA = "Día no válido.";
const bloque = z.object({
  /** 1 es lunes y 7 es domingo. */
  dias: z.array(z.number({ error: DIA }).int(DIA).min(1, DIA).max(7, DIA)),
  /** Se solicita desde `desde` y antes de `hasta`. */
  desde: hora,
  hasta: hora,
  /** Límite para recoger y entregar, y para devolver en sala. */
  fin: hora,
  modalidades: z.array(
    z.enum(Object.keys(MODALIDADES) as Modalidad[], {
      error: "Modalidad no válida.",
    }),
  ),
});
type Bloque = z.infer<typeof bloque>;

/** Si algún día la misma modalidad estaría en los dos bloques a la vez, contando hasta `fin`. */
const seEnciman = (a: Bloque, b: Bloque) =>
  a.dias.some((d) => b.dias.includes(d)) &&
  a.modalidades.some((m) => b.modalidades.includes(m)) &&
  a.desde < b.fin &&
  b.desde < a.fin;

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
    defecto: [
      {
        dias: [1, 2, 3, 4, 5],
        desde: "07:00",
        hasta: "19:30",
        fin: "20:00",
        modalidades: ["domicilio", "sala", "fotocopia"],
      },
    ],
    esquema: z
      .array(bloque)
      .min(1, "Agrega al menos un bloque.")
      .superRefine((bloques, ctx) => {
        // `path` lleva al campo del bloque; sin él, el error es de todo el horario.
        const error = (message: string, ...path: (string | number)[]) =>
          ctx.addIssue({ code: "custom", message, path });
        bloques.forEach((b, i) => {
          if (!b.dias.length) error("Elige al menos un día.", i, "dias");
          if (!b.modalidades.length)
            error("Elige al menos una modalidad.", i, "modalidades");
          if (b.desde >= b.hasta)
            error("Debe ser posterior a «Solicitudes desde».", i, "hasta");
          if (b.fin < b.hasta)
            error("No puede ser anterior a «Solicitudes hasta».", i, "fin");
          bloques.slice(0, i).forEach((a, k) => {
            if (seEnciman(a, b))
              error(
                `Los bloques ${k + 1} y ${i + 1} se enciman: comparten días y modalidades.`,
              );
          });
        });
      }),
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
  "prestamo.dias_domicilio": {
    grupo: "prestamos",
    etiqueta: "Días hábiles para devolver un préstamo a domicilio",
    defecto: 1,
    esquema: entero(30),
  },
  "prestamo.hora_vencimiento": {
    grupo: "prestamos",
    etiqueta: "Hora de devolución de los préstamos a domicilio",
    defecto: "10:00",
    esquema: hora,
  },
  "prestamo.max_dias_profesor": {
    grupo: "prestamos",
    etiqueta:
      "Máximo de días que puede tener un préstamo a domicilio de un profesor",
    defecto: 15,
    esquema: entero(365),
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
    // Cada bloque manda su clave: las casillas sin marcar no llegan y no se podrían juntar por posición.
    "biblioteca.horario": () =>
      f.getAll("biblioteca.horario").map((clave) => {
        const campo = (n: string) => `biblioteca.horario.${clave}.${n}`;
        return {
          dias: f.getAll(campo("dias")).map(Number),
          desde: texto(campo("desde")),
          hasta: texto(campo("hasta")),
          fin: texto(campo("fin")),
          modalidades: f.getAll(campo("modalidades")),
        };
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
