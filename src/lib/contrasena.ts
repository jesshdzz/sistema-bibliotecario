export const CONTRASENA = { min: 8, max: 128 } as const;

export const REGLAS_CONTRASENA = [
  {
    texto: `Al menos ${CONTRASENA.min} caracteres`,
    cumple: (c: string) => c.length >= CONTRASENA.min,
  },
  {
    texto: "Una letra mayúscula",
    cumple: (c: string) => /\p{Lu}/u.test(c),
  },
  {
    texto: "Un carácter especial (por ejemplo ! # $ % & * ?)",
    cumple: (c: string) => /[^\p{L}\p{N}\s]/u.test(c),
  },
] as const;

export function errorContrasena(contrasena: string) {
  if (contrasena.length > CONTRASENA.max)
    return `La contraseña debe tener como máximo ${CONTRASENA.max} caracteres.`;
  const regla = REGLAS_CONTRASENA.find((r) => !r.cumple(contrasena));
  return regla && `La contraseña debe tener: ${regla.texto.toLowerCase()}.`;
}
