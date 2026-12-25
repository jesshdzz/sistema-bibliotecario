import type { Errores } from "./catalogo";

/** Deshace la transacción en curso; quien la abrió devuelve los errores al formulario. */
export class Rechazo extends Error {
  constructor(readonly errores: Errores) {
    super(Object.values(errores).join(" "));
  }
}
