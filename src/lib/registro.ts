import { z } from "zod";

const texto = (mensaje: string) =>
  z.string({ error: mensaje }).trim().min(1, mensaje);

export const NOMBRE_MAX = 120;

const nombreSchema = texto("El nombre es obligatorio.")
  .max(NOMBRE_MAX, `El nombre admite hasta ${NOMBRE_MAX} caracteres.`)
  .regex(/\p{L}/u, "El nombre es obligatorio.");

export function nombreRegistro(nombre: unknown) {
  const r = nombreSchema.safeParse(nombre);
  return r.success ? { nombre: r.data } : { error: r.error.issues[0].message };
}

const registroSchema = z.discriminatedUnion("tipoSolicitado", [
  z.object({
    tipoSolicitado: z.literal("alumno"),
    matricula: texto("La matrícula es obligatoria.").length(
      10,
      "Matrícula inválida.",
    ),
    carrera: texto("La carrera es obligatoria."),
    semestre: z
      .number({ error: "El semestre es obligatorio." })
      .int("El semestre debe ser un número entero."),
  }),
  z.object({
    tipoSolicitado: z.literal("trabajador"),
    numeroTrabajador: texto("El número de trabajador es obligatorio."),
  }),
  z.object({ tipoSolicitado: z.literal("publico") }),
]);

const VACIO = {
  matricula: null,
  carrera: null,
  semestre: null,
  numeroTrabajador: null,
};

export type Dominios = { alumno: string[]; trabajador: string[] };
export type Carreras = Record<
  string,
  { etiqueta: string; semestreMax: number }
>;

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
    const carrera = Object.hasOwn(carreras, r.data.carrera)
      ? carreras[r.data.carrera]
      : undefined;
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
      : dominios[r.data.tipoSolicitado];
  // Dominio exacto tras la última "@": endsWith sin "@" dejaría pasar x@evilgs.utm.mx.
  const dominio = String(entrada.email).split("@").pop()?.toLowerCase() ?? "";
  if (permitidos && !permitidos.includes(dominio))
    return {
      error: `Usa tu correo institucional (${permitidos.map((d) => `@${d}`).join(" o ")}).`,
      campo: "email",
    };
  return { datos: { ...VACIO, ...r.data } };
}
