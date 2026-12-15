import { beforeEach, describe, expect, it, vi } from "vitest";

const exigir = vi.fn();
const servicio = {
  guardarParametros: vi.fn(async () => ({})),
  guardarValor: vi.fn(async () => ({})),
  guardarCategoria: vi.fn(async () => ({})),
};
vi.mock("@/db", () => ({ db: {}, schema: {} }));
vi.mock("@/lib/sesion", () => ({ exigir }));
vi.mock("@/lib/configuracion", async (original) => ({
  ...(await original<object>()),
  ...servicio,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const acciones = await import("./acciones");

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.append(k, v);
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  exigir.mockResolvedValue({ id: "u1" });
});

describe("acciones de configuración", () => {
  it.each([
    "guardarParametros",
    "guardarValor",
    "guardarCategoria",
  ] as const)("%s exige gestion antes de guardar", async (nombre) => {
    exigir.mockRejectedValue(new Error("sin permiso"));
    await expect(acciones[nombre](undefined, new FormData())).rejects.toThrow(
      "sin permiso",
    );
    expect(exigir).toHaveBeenCalledWith("gestion");
    expect(servicio[nombre]).not.toHaveBeenCalled();
  });

  it("rechaza secciones, catálogos e identificadores inventados", async () => {
    for (const grupo of ["otra", "toString"])
      expect(
        await acciones.guardarParametros(undefined, formulario({ grupo })),
      ).toHaveProperty("errores.form");
    expect(
      await acciones.guardarValor(undefined, formulario({ catalogo: "rol" })),
    ).toHaveProperty("errores.form");
    expect(
      await acciones.guardarValor(
        undefined,
        formulario({ catalogo: "idioma", id: "x" }),
      ),
    ).toHaveProperty("errores.form");
    expect(
      await acciones.guardarCategoria(undefined, formulario({ id: "x" })),
    ).toHaveProperty("errores.form");
    for (const f of Object.values(servicio)) expect(f).not.toHaveBeenCalled();
  });

  it("sin id agrega", async () => {
    expect(
      await acciones.guardarValor(
        undefined,
        formulario({ catalogo: "idioma", etiqueta: "Latín" }),
      ),
    ).toEqual({ mensaje: "Agregado." });
    expect(servicio.guardarValor).toHaveBeenCalledWith(
      expect.objectContaining({
        catalogo: "idioma",
        id: undefined,
        usuarioId: "u1",
      }),
    );
  });
});
