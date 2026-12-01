import { describe, expect, it } from "vitest";
import { type Permiso, puede } from "./permisos";

const MATRIZ: Record<string, Permiso[]> = {
  usuario: [],
  bibliotecario: ["personal", "informes"],
  administrador_bibliotecario: ["personal", "gestion", "informes"],
  administrador: ["personal", "gestion", "informes"],
  consulta: ["informes"],
  otro: [],
};
const PERMISOS: Permiso[] = ["personal", "gestion", "informes"];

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
