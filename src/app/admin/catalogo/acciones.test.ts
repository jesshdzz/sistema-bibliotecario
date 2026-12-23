import { describe, expect, it, vi } from "vitest";

// exigir corta la acción antes de tocar la base: basta con saber qué permiso pidió.
vi.mock("@/lib/sesion", () => ({
  exigir: vi.fn(async (permiso: string) => {
    throw new Error(`exigir:${permiso}`);
  }),
}));
vi.mock("@/lib/catalogo", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const acciones = await import("./acciones");

const TABLA = [
  ["crearTitulo", "catalogo"],
  ["agregarEjemplar", "catalogo"],
  ["eliminarTitulo", "catalogo"],
  ["darDeBajaEjemplar", "catalogo"],
  ["actualizarTitulo", "gestion"],
  ["actualizarEjemplar", "gestion"],
] as const;

describe("acciones del catálogo", () => {
  it.each(TABLA)("%s exige %s", async (nombre, permiso) => {
    await expect(acciones[nombre](undefined, new FormData())).rejects.toThrow(
      `exigir:${permiso}`,
    );
  });

  it("buscarIsbn exige catalogo", async () => {
    await expect(acciones.buscarIsbn("9681610628")).rejects.toThrow(
      "exigir:catalogo",
    );
  });

  it("revisarNumeros exige catalogo", async () => {
    await expect(acciones.revisarNumeros("utm", ["1"])).rejects.toThrow(
      "exigir:catalogo",
    );
  });
});
