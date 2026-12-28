import { beforeEach, describe, expect, it, vi } from "vitest";

const exigir = vi.fn();
const servicio = {
  guardarParametros: vi.fn(async (..._: unknown[]): Promise<object> => ({})),
  guardarValor: vi.fn(async () => ({})),
  guardarCategoria: vi.fn(async () => ({})),
  agregarNoHabiles: vi.fn(async (): Promise<object> => ({})),
  quitarNoHabiles: vi.fn(async (): Promise<object> => ({})),
  editarNoHabiles: vi.fn(async (): Promise<object> => ({})),
};
vi.mock("@/db", () => ({ db: {}, schema: {} }));
vi.mock("@/lib/sesion", () => ({ exigir }));
vi.mock("@/lib/configuracion", async (original) => ({
  ...(await original<object>()),
  ...servicio,
}));
const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh, revalidatePath: vi.fn() }));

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
    "agregarNoHabiles",
    "quitarNoHabiles",
    "editarNoHabiles",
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

  it.each([
    [{ agregados: 8, repetidos: 0 }, { mensaje: "Días agregados: 8." }],
    [
      { agregados: 3, repetidos: 2 },
      { mensaje: "Días agregados: 3. Ya estaban: 2." },
    ],
    [
      { agregados: 1, repetidos: 0, movidos: 1 },
      { mensaje: "Días agregados: 1. 1 préstamo cambió de fecha." },
    ],
    [
      { agregados: 1, repetidos: 0, movidos: 2, canceladas: 1 },
      {
        mensaje:
          "Días agregados: 1. 2 préstamos cambiaron de fecha. Se canceló 1 solicitud por recoger.",
      },
    ],
    [{ errores: { al: "No" } }, { errores: { al: "No" } }],
  ])("agregar días no hábiles: %j", async (respuesta, esperado) => {
    servicio.agregarNoHabiles.mockResolvedValueOnce(respuesta);
    const campos = { del: "2027-01-04", al: "2027-01-08", motivo: "Paro" };
    expect(
      await acciones.agregarNoHabiles(undefined, formulario(campos)),
    ).toEqual(esperado);
    expect(servicio.agregarNoHabiles).toHaveBeenCalledWith({
      entrada: campos,
      usuarioId: "u1",
    });
  });

  it("si otra persona ya quitó los días, trae la lista al día", async () => {
    const errores = { form: "Esos días ya no están en la lista." };
    servicio.quitarNoHabiles.mockResolvedValueOnce({ errores });
    expect(
      await acciones.quitarNoHabiles(
        undefined,
        formulario({ del: "2027-01-04", al: "2027-01-08" }),
      ),
    ).toEqual({ errores });
    expect(refresh).toHaveBeenCalled();
  });

  it("quitar días no hábiles exige dos fechas", async () => {
    for (const campos of [
      {},
      { del: "2027-01-04" },
      { del: "2027-01-04", al: "2027-02-30" },
    ] as Record<string, string>[])
      expect(
        await acciones.quitarNoHabiles(undefined, formulario(campos)),
      ).toHaveProperty("errores.form");
    expect(servicio.quitarNoHabiles).not.toHaveBeenCalled();

    const rango = { del: "2027-01-04", al: "2027-01-08" };
    servicio.quitarNoHabiles.mockResolvedValueOnce({ quitados: 5 });
    expect(
      await acciones.quitarNoHabiles(undefined, formulario(rango)),
    ).toEqual({ mensaje: "Días quitados: 5." });
    expect(servicio.quitarNoHabiles).toHaveBeenCalledWith({
      ...rango,
      usuarioId: "u1",
    });
  });

  it("editar días no hábiles separa el rango original del nuevo", async () => {
    const original = { del: "2027-01-04", al: "2027-01-08" };
    const entrada = { del: "2027-01-04", al: "2027-01-06", tipo: "festivo" };
    const enviar = (al = original.al) =>
      acciones.editarNoHabiles(
        undefined,
        formulario({ ...entrada, originalDel: original.del, originalAl: al }),
      );
    expect(await enviar("2027-02-30")).toHaveProperty("errores.form");
    expect(servicio.editarNoHabiles).not.toHaveBeenCalled();

    servicio.editarNoHabiles.mockResolvedValueOnce({ repetidos: 0 });
    expect(await enviar()).toEqual({ mensaje: "Cambios guardados." });
    expect(servicio.editarNoHabiles).toHaveBeenCalledWith({
      original,
      entrada: expect.objectContaining(entrada),
      usuarioId: "u1",
    });
    servicio.editarNoHabiles.mockResolvedValueOnce({ repetidos: 1 });
    expect(await enviar()).toEqual({
      mensaje: "Cambios guardados. Ya estaban: 1.",
    });
  });

  it("al guardar el horario dice cuántos préstamos y solicitudes cambiaron", async () => {
    const guardar = () =>
      acciones.guardarParametros(
        undefined,
        formulario({ grupo: "biblioteca" }),
      );
    servicio.guardarParametros.mockResolvedValueOnce({ movidos: 4 });
    expect(await guardar()).toEqual({
      mensaje: "Cambios guardados. 4 préstamos cambiaron de fecha.",
    });
    servicio.guardarParametros.mockResolvedValueOnce({
      movidos: 0,
      canceladas: 3,
    });
    expect(await guardar()).toEqual({
      mensaje: "Cambios guardados. Se cancelaron 3 solicitudes por recoger.",
    });
    servicio.guardarParametros.mockResolvedValueOnce({
      movidos: 0,
      canceladas: 0,
    });
    expect(await guardar()).toEqual({ mensaje: "Cambios guardados." });
  });

  it("si alguien más cambió los días, la edición trae la lista al día", async () => {
    const f = () =>
      formulario({ originalDel: "2027-01-04", originalAl: "2027-01-08" });
    servicio.editarNoHabiles.mockResolvedValueOnce({ errores: { al: "No" } });
    await acciones.editarNoHabiles(undefined, f());
    expect(refresh).not.toHaveBeenCalled();
    servicio.editarNoHabiles.mockResolvedValueOnce({ errores: { form: "No" } });
    await acciones.editarNoHabiles(undefined, f());
    expect(refresh).toHaveBeenCalled();
  });
});
