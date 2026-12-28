import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "@/db";
import {
  DATOS_ANEXOS,
  MODALIDADES,
  type Modalidad,
  TIPOS_USUARIO,
} from "./biblioteca";
import type { TipoUsuario } from "./usuarios";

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

/** Desde este día el sistema anterior dejó de registrar la mayoría de los préstamos (spec 04, sección 1). */
export const REGISTRO_INCOMPLETO_DESDE = "2020-01-01";

const TIPOS = Object.keys(TIPOS_USUARIO) as TipoUsuario[];
const tipoUsuario = z.enum(TIPOS, { error: "Tipo de usuario no válido." });
const modalidad = z.enum(Object.keys(MODALIDADES) as Modalidad[], {
  error: "Modalidad no válida.",
});

const DIA = "Día no válido.";
const HORARIO = "Horario no válido.";
const bloque = z.object(
  {
    /** 1 es lunes y 7 es domingo. */
    dias: z.array(z.number({ error: DIA }).int(DIA).min(1, DIA).max(7, DIA)),
    desde: hora,
    /** Cierre. Las solicitudes terminan `prestamo.ventana_recogida_min` antes. */
    fin: hora,
    modalidades: z.array(modalidad),
  },
  { error: HORARIO },
);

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
        fin: "20:00",
        modalidades: ["domicilio", "sala", "fotocopia"],
      },
    ],
    esquema: z
      .array(bloque, { error: HORARIO })
      .min(1, "Abre al menos un día.")
      .superRefine((bloques, ctx) => {
        const vistos = new Set<number>();
        bloques.forEach((b, i) => {
          const error = (campo: string, message: string) =>
            ctx.addIssue({ code: "custom", message, path: [i, campo] });
          if (!b.dias.length) error("dias", "Elige al menos un día.");
          for (const d of b.dias) {
            if (vistos.has(d)) {
              error("dias", "Cada día lleva un solo horario.");
              break;
            }
            vistos.add(d);
          }
          if (!b.modalidades.length)
            error("modalidades", "Elige al menos una modalidad.");
          if (b.fin <= b.desde) error("fin", "Debe ser después de abrir.");
        });
      }),
  },
  "prestamo.ventana_recogida_min": {
    grupo: "biblioteca",
    etiqueta: "Minutos para recoger una solicitud",
    defecto: 30,
    esquema: entero(1440),
  },
  // Un tipo sin ninguna no puede pedir libros.
  "usuarios.modalidades_por_tipo": {
    grupo: "prestamos",
    etiqueta: "Qué puede pedir cada tipo de usuario",
    defecto: {
      alumno: ["domicilio", "sala", "fotocopia"],
      empleado: ["domicilio", "sala", "fotocopia"],
      profesor: ["domicilio", "sala", "fotocopia"],
      publico: ["sala", "fotocopia"],
    },
    esquema: z.record(z.enum(TIPOS), z.array(modalidad)),
  },
  // Vacío, nadie solicita en línea. En ventanilla no se revisa.
  "usuarios.solicitan_en_linea": {
    grupo: "prestamos",
    etiqueta: "Quiénes pueden solicitar en línea",
    defecto: ["alumno", "empleado", "profesor"],
    esquema: z.array(tipoUsuario),
  },
  "prestamo.max_sin_recoger_dia": {
    grupo: "prestamos",
    etiqueta:
      "Solicitudes en línea que una persona puede cancelar o no recoger al día",
    defecto: 3,
    esquema: entero(50),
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
  // Vacío mientras se usen los dos sistemas: no se puede deducir del primer préstamo.
  "prestamo.registro_completo_desde": {
    grupo: "prestamos",
    etiqueta: "Fecha desde la que todos los préstamos se registran aquí",
    defecto: "",
    esquema: z
      .literal("")
      .or(
        z.iso
          .date("Escribe una fecha válida.")
          .refine(
            (f) => f >= REGISTRO_INCOMPLETO_DESDE,
            "Debe ser de 2020 en adelante.",
          ),
      ),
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
    "usuarios.modalidades_por_tipo": () =>
      Object.fromEntries(
        TIPOS.map((t) => [t, f.getAll(`usuarios.modalidades_por_tipo.${t}`)]),
      ),
    "usuarios.solicitan_en_linea": () =>
      f.getAll("usuarios.solicitan_en_linea"),
    "formulario.campos_obligatorios": () => [
      ...FIJOS,
      ...f.getAll("formulario.campos_obligatorios"),
    ],
    "biblioteca.horario": () => {
      try {
        return JSON.parse(texto("biblioteca.horario"));
      } catch {
        return undefined;
      }
    },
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

/** La base o una transacción. */
type Con = Pick<typeof db, "select" | "execute">;

/**
 * Guardar la configuración lo toma exclusivo: dos personas a la vez podrían pisar el mismo parámetro.
 * Entregar un préstamo lo toma compartido: nadie cambia el calendario a la mitad, y dos entregas no se esperan.
 */
export const bloquearConfiguracion = (
  tx: Con,
  modo: "exclusivo" | "compartido",
) =>
  tx.execute(
    modo === "exclusivo"
      ? sql`select pg_advisory_xact_lock(hashtext('configuracion'))`
      : sql`select pg_advisory_xact_lock_shared(hashtext('configuracion'))`,
  );

// shortcut: sin caché; añadir una por clave si la lectura pesa.
export async function getParametro<K extends Clave>(
  clave: K,
  con: Con = db,
): Promise<Parametros[K]> {
  const [fila] = await con
    .select({ valor: schema.parametro.valor })
    .from(schema.parametro)
    .where(eq(schema.parametro.clave, clave));
  return valorDe(clave, fila?.valor);
}

export async function getParametros(con: Con = db): Promise<Parametros> {
  const filas = await con
    .select({ clave: schema.parametro.clave, valor: schema.parametro.valor })
    .from(schema.parametro);
  return Object.fromEntries(
    (Object.keys(PARAMETROS) as Clave[]).map((clave) => [
      clave,
      valorDe(clave, filas.find((f) => f.clave === clave)?.valor),
    ]),
  ) as Parametros;
}
