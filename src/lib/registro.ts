import { z } from "zod";
import { TIPOS_TRABAJADOR } from "./biblioteca";
import { admite } from "./formatos";

const texto = (mensaje: string) =>
  z.string({ error: mensaje }).trim().min(1, mensaje);

export const NOMBRE_MAX = 120;

const nombreSchema = texto("El nombre es obligatorio.")
  .max(NOMBRE_MAX, `El nombre admite hasta ${NOMBRE_MAX} caracteres.`)
  .regex(/\p{L}/u, "El nombre es obligatorio.")
  .refine(
    (n) => admite("nombre", n),
    "El nombre solo lleva letras, sin números ni símbolos.",
  );

export function nombreRegistro(nombre: unknown) {
  const r = nombreSchema.safeParse(nombre);
  return r.success ? { nombre: r.data } : { error: r.error.issues[0].message };
}

const registroSchema = z.discriminatedUnion("tipoSolicitado", [
  z.object({
    tipoSolicitado: z.literal("alumno"),
    matricula: texto("La matrícula es obligatoria.").regex(
      /^[0-9]{10}$/,
      "La matrícula debe tener 10 dígitos, sin letras ni espacios.",
    ),
    carrera: texto("La carrera es obligatoria."),
    semestre: z
      .number({ error: "El semestre es obligatorio." })
      .int("El semestre debe ser un número entero."),
  }),
  z.object({
    tipoSolicitado: z.enum(TIPOS_TRABAJADOR),
    numeroTrabajador: texto("El número de trabajador es obligatorio.").refine(
      (n) => admite("digitos", n),
      "El número de trabajador solo lleva dígitos.",
    ),
  }),
  z.object({ tipoSolicitado: z.literal("publico") }),
]);

const VACIO = {
  matricula: null,
  carrera: null,
  semestre: null,
  numeroTrabajador: null,
};

/** `trabajador` vale para empleados y profesores. */
export type Dominios = { alumno: string[]; trabajador: string[] };
/** Por código. Map y no objeto: con códigos numéricos, un objeto los reordena y pierde el orden del catálogo. */
export type Carreras = Map<string, { etiqueta: string; semestreMax: number }>;

// Valida lo declarado en el registro y descarta lo que no corresponde al tipo.
// `dominios: null` omite la regla del correo institucional (validación en ventanilla, con la credencial).
export function datosRegistro(
  entrada: Record<string, unknown>,
  { dominios, carreras }: { dominios: Dominios | null; carreras: Carreras },
) {
  const r = registroSchema.safeParse({
    ...entrada,
    tipoSolicitado: entrada.tipoSolicitado ?? "publico",
  });
  // `campo` dice dónde mostrar el error (la ventanilla lo pone junto al campo).
  if (!r.success) {
    const { message, path } = r.error.issues[0];
    return { error: message, campo: String(path[0] ?? "") || undefined };
  }
  if (r.data.tipoSolicitado === "alumno") {
    const carrera = carreras.get(r.data.carrera);
    if (!carrera)
      return { error: "Elige una carrera válida.", campo: "carrera" };
    if (r.data.semestre < 1 || r.data.semestre > carrera.semestreMax)
      return {
        error: `El semestre debe estar entre 1 y ${carrera.semestreMax}.`,
        campo: "semestre",
      };
  }
  const permitidos =
    !dominios || r.data.tipoSolicitado === "publico"
      ? null
      : dominios[r.data.tipoSolicitado === "alumno" ? "alumno" : "trabajador"];
  // Dominio exacto tras la última "@": endsWith sin "@" dejaría pasar x@evilgs.utm.mx.
  const dominio = String(entrada.email).split("@").pop()?.toLowerCase() ?? "";
  if (permitidos && !permitidos.includes(dominio))
    return {
      error: `Usa tu correo institucional (${permitidos.map((d) => `@${d}`).join(" o ")}).`,
      campo: "email",
    };
  return { datos: { ...VACIO, ...r.data } };
}
