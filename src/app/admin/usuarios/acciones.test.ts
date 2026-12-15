import { describe, expect, it, vi } from "vitest";

// exigir corta la acción antes de tocar la base: basta con saber qué permiso pidió.
vi.mock("@/lib/sesion", () => ({
  exigir: vi.fn(async (permiso: string) => {
    throw new Error(`exigir:${permiso}`);
  }),
}));
vi.mock("@/lib/usuarios", () => ({
  validarTipo: vi.fn(async ({ id }: { id: string }) => ({ id })),
  cambiarRol: vi.fn(async ({ id }: { id: string }) => ({ id })),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const acciones = await import("./acciones");
const { exigir } = await import("@/lib/sesion");
const { redirect } = await import("next/navigation");

const TABLA = [
  ["validarTipo", "personal"],
  ["cambiarRol", "roles"],
] as const;

describe("acciones de usuarios", () => {
  it.each(TABLA)("%s exige %s", async (nombre, permiso) => {
    await expect(acciones[nombre](undefined, new FormData())).rejects.toThrow(
      `exigir:${permiso}`,
    );
  });
});

// Devolver `mensaje` hace que FormularioAccion reinicie el formulario a los valores de la carga
// y un segundo envío deshaga el cambio: tras guardar se redirige, como en el catálogo.
describe("después de guardar", () => {
  it.each([
    ["validarTipo", "/admin/usuarios/u1?aviso=tipo_validado"],
    ["cambiarRol", "/admin/usuarios/u1?aviso=rol_actualizado"],
  ] as const)("%s redirige a %s", async (nombre, url) => {
    vi.mocked(exigir).mockResolvedValueOnce({ id: "yo" } as never);
    const f = new FormData();
    f.set("id", "u1");
    const r = await acciones[nombre](undefined, f);
    expect(redirect).toHaveBeenCalledWith(url);
    expect(r).toBeUndefined();
  });
});
