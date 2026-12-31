import { beforeEach, describe, expect, it, vi } from "vitest";

const ANA = { id: "ana", tipoUsuario: "alumno", tipoSolicitado: "alumno" };
const usuarioSesion = vi.fn();
const pedirSesion = vi.fn(async () => {
  throw new Error("sin sesión");
});
vi.mock("@/lib/sesion", () => ({ usuarioSesion, pedirSesion }));

const [A, B, SOLICITUD] = [
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0001",
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0002",
  "3f0c2f0e-6c0f-4a53-9a57-0f6f1f1f0003",
];
const par = (tituloId: string) => ({ tituloId, volumen: null });
const clave = (tituloId: string) => JSON.stringify([tituloId, null]);

const servicio = {
  librosPedidos: vi.fn(async (l: object[]): Promise<object[]> => l),
  solicitar: vi.fn(async (_: unknown): Promise<object> => ({ folio: 7 })),
  cancelar: vi.fn(async (_: unknown): Promise<object> => ({ folio: 7 })),
};
vi.mock("@/lib/prestamos", async () => ({
  ...servicio,
  deMas: (maximo: number) => `Máximo ${maximo}`,
  claveLibro: (l: { tituloId: string; volumen: null }) =>
    JSON.stringify([l.tituloId, l.volumen]),
}));
const solicitudes = {
  listaSolicitud: vi.fn(async (_: string): Promise<object[]> => []),
  guardarLista: vi.fn(async (_id: string, _: object[]) => {}),
  situacion: vi.fn(
    async (_: unknown): Promise<object> => ({
      parametros: { "prestamo.max_libros": 2 },
    }),
  ),
  leerLibro: (texto: string) =>
    texto.startsWith("[") ? par(JSON.parse(texto)[0]) : undefined,
};
vi.mock("@/lib/solicitudes", () => solicitudes);
const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh, revalidatePath: vi.fn() }));
const redirect = vi.fn((ruta: string) => {
  throw new Error(`a ${ruta}`);
});
vi.mock("next/navigation", () => ({ redirect }));

const acciones = await import("./acciones");

beforeEach(() => {
  vi.clearAllMocks();
  usuarioSesion.mockResolvedValue(ANA);
});

describe("acciones de la persona", () => {
  it.each([
    ["agregar", clave(A)],
    ["quitar", [clave(A)]],
    ["solicitar", "sala"],
    ["cancelar", SOLICITUD],
  ] as const)("%s pide sesión antes de nada", async (nombre, dato) => {
    usuarioSesion.mockResolvedValue(undefined);
    await expect(acciones[nombre](dato as never)).rejects.toThrow("sin sesión");
    for (const f of Object.values(servicio)) expect(f).not.toHaveBeenCalled();
    expect(solicitudes.guardarLista).not.toHaveBeenCalled();
  });

  it("agregar: una vez cada libro, hasta el máximo", async () => {
    await acciones.agregar(clave(A));
    expect(solicitudes.guardarLista).toHaveBeenLastCalledWith("ana", [par(A)]);
    solicitudes.guardarLista.mockClear();

    solicitudes.listaSolicitud.mockResolvedValueOnce([par(A)]);
    expect(await acciones.agregar(clave(A))).toBeUndefined();
    solicitudes.listaSolicitud.mockResolvedValueOnce([par(A), par(SOLICITUD)]);
    expect(await acciones.agregar(clave(B))).toEqual({
      error: "Máximo 2",
    });
    expect(solicitudes.guardarLista).not.toHaveBeenCalled();
  });

  it("agregar: quien no puede solicitar, o un libro que no existe, se rechaza", async () => {
    solicitudes.situacion.mockResolvedValueOnce({
      bloqueo: "Primero devuelve los libros del préstamo 3.",
    });
    expect(await acciones.agregar(clave(A))).toEqual({
      error: "Primero devuelve los libros del préstamo 3.",
    });
    servicio.librosPedidos.mockResolvedValueOnce([]);
    expect(await acciones.agregar(clave(A))).toHaveProperty("error");
    expect(await acciones.agregar("x")).toHaveProperty("error");
    expect(solicitudes.guardarLista).not.toHaveBeenCalled();
  });

  it("quitar: uno o varios, y los demás se quedan", async () => {
    solicitudes.listaSolicitud.mockResolvedValueOnce([par(A), par(B)]);
    await acciones.quitar([clave(A), "x"]);
    expect(solicitudes.guardarLista).toHaveBeenCalledWith("ana", [par(B)]);
  });

  it("solicitar: manda la lista, la vacía y va a «Mi cuenta»", async () => {
    solicitudes.listaSolicitud.mockResolvedValueOnce([par(A), par(B)]);
    await expect(acciones.solicitar("sala")).rejects.toThrow(
      "a /perfil?nueva=1",
    );
    expect(servicio.solicitar).toHaveBeenCalledWith({
      personaId: "ana",
      modalidad: "sala",
      libros: [par(A), par(B)],
    });
    expect(solicitudes.guardarLista).toHaveBeenCalledWith("ana", []);
  });

  it("solicitar: un rechazo conserva la lista y trae la pantalla al día", async () => {
    solicitudes.listaSolicitud.mockResolvedValueOnce([par(A)]);
    servicio.solicitar.mockResolvedValueOnce({ errores: { form: "Ya no" } });
    expect(await acciones.solicitar("sala")).toEqual({ error: "Ya no" });
    expect(solicitudes.guardarLista).not.toHaveBeenCalled();
    expect(refresh).toHaveBeenCalledOnce();
    expect(await acciones.solicitar("regalo")).toHaveProperty("error");
    expect(servicio.solicitar).toHaveBeenCalledOnce();
  });

  it("solicitar con la lista ya vacía: si acaba de solicitar, va a verla", async () => {
    solicitudes.situacion.mockResolvedValueOnce({
      vivo: { folio: 7, estado: "pre_prestamo" },
    });
    await expect(acciones.solicitar("sala")).rejects.toThrow(
      "a /perfil?nueva=1",
    );
    expect(await acciones.solicitar("sala")).toHaveProperty("error");
    expect(servicio.solicitar).not.toHaveBeenCalled();
  });

  it("cancelar: solo la suya", async () => {
    await expect(acciones.cancelar(SOLICITUD)).rejects.toThrow("a /perfil");
    expect(servicio.cancelar).toHaveBeenCalledWith({
      prestamoId: SOLICITUD,
      usuarioId: "ana",
      propia: true,
    });
    servicio.cancelar.mockResolvedValueOnce({ errores: { form: "Venció" } });
    expect(await acciones.cancelar(SOLICITUD)).toEqual({ error: "Venció" });
    expect(refresh).toHaveBeenCalledOnce();
    expect(await acciones.cancelar("x")).toHaveProperty("error");
    expect(servicio.cancelar).toHaveBeenCalledTimes(2);
  });
});
