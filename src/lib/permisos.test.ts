import { describe, expect, it } from "vitest";
import { type Permiso, puede } from "./permisos";

const MATRIZ: Record<string, Permiso[]> = {
  usuario: [],
  bibliotecario: ["personal", "catalogo", "informes"],
  administrador_bibliotecario: ["personal", "catalogo", "gestion", "informes"],
  administrador: ["personal", "catalogo", "gestion", "roles", "informes"],
  consulta: ["informes"],
  otro: [],
};
const PERMISOS: Permiso[] = [
  "personal",
  "catalogo",
  "gestion",
  "roles",
  "informes",
];

describe("puede", () => {
  for (const [rol, permitidos] of Object.entries(MATRIZ)) {
    it(rol, () => {
      for (const p of PERMISOS)
        expect(puede(rol, p)).toBe(permitidos.includes(p));
    });
  }

  it("sin rol no puede nada", () => {
    for (const p of PERMISOS) expect(puede(undefined, p)).toBe(false);
  });
});
