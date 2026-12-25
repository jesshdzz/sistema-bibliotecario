import { beforeEach, describe, expect, it, vi } from "vitest";

const exigir = vi.fn();
const servicio = {
  entregar: vi.fn(async (_: unknown): Promise<object> => ({ folio: 7 })),
  devolver: vi.fn(async (_: unknown): Promise<object> => ({ folio: 7 })),
  marcarCredencialEntregada: vi.fn(
    async (_: unknown): Promise<object> => ({ folio: 7 }),
  ),
};
vi.mock("@/lib/sesion", () => ({ exigir }));
vi.mock("@/lib/prestamos", () => servicio);
const sugerencias = {
  sugerirPersonas: vi.fn(async (_: string) => ({ personas: [], total: 0 })),
  sugerirLibros: vi.fn(async (_: string) => ({ titulos: [], hayMas: false })),
};
vi.mock("@/lib/sugerencias", () => sugerencias);
const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh, revalidatePath: vi.fn() }));
const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect }));

const acciones = await import("./acciones");

const [A, B] = [
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0001",
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0002",
];
function formulario(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos))
    for (const x of [v].flat()) f.append(k, x);
  return f;
}
const ENTREGA = { usuario: "u9", modalidad: "sala", ejemplar: [A, B] };
const DEVOLUCION = {
  prestamo: A,
  item: [A, B],
  [`items.${A}.condicion`]: "bueno",
  [`items.${B}.condicion`]: "danado",
  [`items.${B}.nota`]: "Sin pasta",
};
const CREDENCIAL = { prestamo: A, usuario: "u9" };

beforeEach(() => {
  vi.clearAllMocks();
  exigir.mockResolvedValue({ id: "yo" });
});

describe("acciones de ventanilla", () => {
  it.each([
    ["entregar", ENTREGA, "entregar"],
    ["devolver", DEVOLUCION, "devolver"],
    ["entregarCredencial", CREDENCIAL, "marcarCredencialEntregada"],
  ] as const)("%s exige personal antes de guardar", async (nombre, campos, funcion) => {
    exigir.mockRejectedValue(new Error("sin permiso"));
    await expect(
      acciones[nombre](undefined, formulario(campos)),
    ).rejects.toThrow("sin permiso");
    expect(exigir).toHaveBeenCalledWith("personal");
    expect(servicio[funcion]).not.toHaveBeenCalled();
  });

  it.each([
    "sugerirPersonas",
    "sugerirLibros",
  ] as const)("%s exige personal y recorta lo que se escribe", async (nombre) => {
    await acciones[nombre]("x".repeat(500));
    expect(sugerencias[nombre]).toHaveBeenCalledWith("x".repeat(200));
    vi.clearAllMocks();
    exigir.mockRejectedValue(new Error("sin permiso"));
    await expect(acciones[nombre]("ana")).rejects.toThrow("sin permiso");
    expect(exigir).toHaveBeenCalledWith("personal");
    expect(sugerencias[nombre]).not.toHaveBeenCalled();
  });

  it("entregar: manda lo que se vio en pantalla y vuelve con el folio", async () => {
    await acciones.entregar(undefined, formulario(ENTREGA));
    expect(servicio.entregar).toHaveBeenCalledWith({
      personaId: "u9",
      modalidad: "sala",
      ejemplares: [A, B],
      fechaSenalada: undefined,
      credencialRetenida: false,
      usuarioId: "yo",
    });
    expect(redirect).toHaveBeenCalledWith("/admin/prestamos/nuevo?entregado=7");
    await acciones.entregar(
      undefined,
      formulario({ ...ENTREGA, fecha: "2027-01-13", credencial: "1" }),
    );
    expect(servicio.entregar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fechaSenalada: "2027-01-13",
        credencialRetenida: true,
      }),
    );
  });

  it("devolver: cada libro con su condición y su nota", async () => {
    await acciones.devolver(undefined, formulario(DEVOLUCION));
    expect(servicio.devolver).toHaveBeenCalledWith({
      prestamoId: A,
      items: [
        { id: A, condicion: "bueno", nota: undefined },
        { id: B, condicion: "danado", nota: "Sin pasta" },
      ],
      credencialEntregada: false,
      usuarioId: "yo",
    });
    expect(redirect).toHaveBeenCalledWith("/admin/devoluciones?aviso=7");
  });

  it("la credencial entregada vuelve a la ficha de la persona", async () => {
    await acciones.entregarCredencial(undefined, formulario(CREDENCIAL));
    expect(servicio.marcarCredencialEntregada).toHaveBeenCalledWith({
      prestamoId: A,
      usuarioId: "yo",
    });
    expect(redirect).toHaveBeenCalledWith(
      "/admin/usuarios/u9?aviso=credencial_entregada",
    );
  });

  it("un rechazo se queda en la pantalla", async () => {
    const errores = { form: "La cuenta no existe." };
    for (const f of Object.values(servicio))
      f.mockResolvedValueOnce({ errores });
    expect(await acciones.entregar(undefined, formulario(ENTREGA))).toEqual({
      errores,
    });
    expect(await acciones.devolver(undefined, formulario(DEVOLUCION))).toEqual({
      errores,
    });
    expect(
      await acciones.entregarCredencial(undefined, formulario(CREDENCIAL)),
    ).toEqual({ errores });
    expect(redirect).not.toHaveBeenCalled();
    // Lo pudo cambiar otra ventanilla: entregar y devolver traen la pantalla al día.
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("lo que no pudo salir de la pantalla no llega al servicio", async () => {
    for (const cambios of [
      { modalidad: "regalo" },
      { modalidad: "" },
      { ejemplar: "x" },
    ])
      expect(
        await acciones.entregar(
          undefined,
          formulario({ ...ENTREGA, ...cambios }),
        ),
      ).toHaveProperty("errores.form");
    for (const cambios of [
      { prestamo: "x" },
      { item: "x" },
      { [`items.${A}.condicion`]: "perdido" },
    ])
      expect(
        await acciones.devolver(
          undefined,
          formulario({ ...DEVOLUCION, ...cambios }),
        ),
      ).toHaveProperty("errores.form");
    expect(
      await acciones.entregarCredencial(
        undefined,
        formulario({ ...CREDENCIAL, prestamo: "x" }),
      ),
    ).toHaveProperty("errores.form");
    for (const f of Object.values(servicio)) expect(f).not.toHaveBeenCalled();
  });
});
