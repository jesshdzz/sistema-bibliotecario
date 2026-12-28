import { and, eq, inArray } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { db, schema } from "@/db";
import { fueraDeHora, nombrarDia } from "./atencion";
import {
  cuandoVence,
  ESTADOS_VIVOS,
  type EstadoEjemplar,
  type Modalidad,
  nombreLibro,
  TIPOS_USUARIO,
  type Usuario,
} from "./biblioteca";
import { getParametros, type Parametros } from "./parametros";
import {
  type Calendario,
  fechaLocal,
  instante,
  proximaApertura,
  vencimiento,
} from "./plazos";
import {
  bloqueoCategoria,
  bloqueoSolicitud,
  calendario,
  claveLibro,
  contarSinRecoger,
  estadoVisible,
  type LibroPedido,
} from "./prestamos";
import type { TipoUsuario } from "./usuarios";

// ---------- La lista de libros por solicitar, en una cookie del dispositivo ----------

const COOKIE = "solicitud";
const UN_DIA = 86_400;
const LIBRO = z
  .tuple([z.uuid(), z.string().min(1).max(50).nullable()])
  .transform(([tituloId, volumen]): LibroPedido => ({ tituloId, volumen }));
// 50 es el tope de `prestamo.max_libros`: más no los juntó la pantalla.
const LISTA = z.object({ de: z.string(), libros: z.array(LIBRO).max(50) });

function json(texto: unknown): unknown {
  try {
    return JSON.parse(String(texto));
  } catch {
    return undefined;
  }
}

/** Un libro como lo manda la pantalla: su `claveLibro`. */
export const leerLibro = (texto: unknown) => LIBRO.safeParse(json(texto)).data;

export const escribirLista = (usuarioId: string, libros: LibroPedido[]) =>
  JSON.stringify({
    de: usuarioId,
    libros: libros.map((l) => [l.tituloId, l.volumen]),
  });

/** Vacía si la juntó otra cuenta en el mismo dispositivo. */
export function leerLista(
  valor: string | undefined,
  usuarioId: string,
): LibroPedido[] {
  const lista = LISTA.safeParse(json(valor)).data;
  return lista?.de === usuarioId
    ? [...new Map(lista.libros.map((l) => [claveLibro(l), l])).values()]
    : [];
}

export const listaSolicitud = async (usuarioId: string) =>
  leerLista((await cookies()).get(COOKIE)?.value, usuarioId);

export async function guardarLista(usuarioId: string, libros: LibroPedido[]) {
  const galletas = await cookies();
  if (libros.length)
    galletas.set(COOKIE, escribirLista(usuarioId, libros), {
      httpOnly: true,
      sameSite: "lax",
      maxAge: UN_DIA,
    });
  else galletas.delete(COOKIE);
}

// ---------- Qué puede pedir ----------

/** Los tomos de un título, en orden, y si queda algún ejemplar de cada uno. */
export function tomosDe(
  ejemplares: { volumen: string | null; estado: EstadoEjemplar }[],
) {
  const tomos = new Map<string | null, boolean>();
  for (const { volumen, estado } of ejemplares)
    if (estado !== "baja")
      tomos.set(volumen, tomos.get(volumen) || estado === "disponible");
  return [...tomos]
    .map(([volumen, libre]) => ({ volumen, libre }))
    .sort((a, b) =>
      a.volumen === null
        ? 1
        : b.volumen === null
          ? -1
          : a.volumen.localeCompare(b.volumen, "es", { numeric: true }),
    );
}

const { prestamo } = schema;

/**
 * Lo que la persona debe saber antes de elegir libros. `bloqueo`: no puede solicitar, haga lo que haga.
 * `fuera`: a esta hora no, pero puede ir juntándolos. `solicitar` lo vuelve a revisar todo.
 */
export async function situacion(
  u: Pick<Usuario, "id" | "tipoUsuario" | "tipoSolicitado">,
) {
  const ahora = new Date();
  const hoy = fechaLocal(ahora);
  const parametros = await getParametros();
  const cal = await calendario(db, parametros);
  const [[vivo], sinRecoger] = await Promise.all([
    db
      .select({ folio: prestamo.folio, estado: estadoVisible() })
      .from(prestamo)
      .where(
        and(
          eq(prestamo.usuarioId, u.id),
          inArray(estadoVisible(), ESTADOS_VIVOS),
        ),
      ),
    contarSinRecoger(db, u.id, hoy),
  ]);
  const abre = proximaApertura(ahora, cal, { saltaHoy: true });
  const cuando = abre && nombrarDia(abre.fecha, hoy);
  const modalidades =
    parametros["usuarios.modalidades_por_tipo"][u.tipoUsuario];
  return {
    ahora,
    parametros,
    calendario: cal,
    vivo: vivo as typeof vivo | undefined,
    sinRecoger,
    /** Cuándo podrá volver a solicitar si llega al tope. */
    cuando,
    bloqueo:
      bloqueoSolicitud({ ...u, vivo, sinRecoger, cuando }, parametros) ??
      (modalidades.length
        ? undefined
        : `Una cuenta de tipo ${TIPOS_USUARIO[u.tipoUsuario]} no puede pedir libros. Pregunta en ventanilla.`),
    fuera: modalidades.length
      ? fueraDeHora(
          ahora,
          modalidades,
          cal,
          parametros["prestamo.ventana_recogida_min"],
        )
      : undefined,
  };
}

type Libro = Parameters<typeof bloqueoCategoria>[1] & {
  titulo: string;
  volumen: string | null;
};

/** Las modalidades de ese tipo de usuario: cuándo se devuelven así esos libros, o por qué no se puede. */
export function opcionesDe(
  libros: Libro[],
  {
    ahora,
    tipoUsuario,
    parametros,
    calendario,
  }: {
    ahora: Date;
    tipoUsuario: TipoUsuario;
    parametros: Pick<
      Parametros,
      | "prestamo.dias_domicilio"
      | "prestamo.hora_vencimiento"
      | "prestamo.max_dias_profesor"
      | "prestamo.ventana_recogida_min"
      | "sala.horas"
      | "usuarios.modalidades_por_tipo"
    >;
    calendario: Calendario;
  },
): { modalidad: Modalidad; texto: string; bloqueo?: string }[] {
  const modalidades = parametros["usuarios.modalidades_por_tipo"][tipoUsuario];
  const ventana = parametros["prestamo.ventana_recogida_min"];
  const lo = libros.length === 1 ? "lo" : "los";
  const hoy = fechaLocal(ahora);
  const horas = parametros["sala.horas"];
  const todas = fueraDeHora(ahora, modalidades, calendario, ventana);

  function texto(modalidad: Modalidad) {
    if (modalidad !== "domicilio")
      return `Hasta ${horas} ${horas === 1 ? "hora" : "horas"} en la biblioteca, desde que ${lo} recoges.`;
    if (tipoUsuario === "profesor")
      return `La fecha para devolver${lo} se fija en ventanilla.`;
    const abre = fueraDeHora(ahora, [modalidad], calendario, ventana)?.abre;
    const entrega = abre ? instante(abre.fecha, abre.desde) : ahora;
    const plazo = vencimiento(
      { entrega, modalidad, tipoUsuario },
      calendario,
      parametros,
    );
    return "error" in plazo
      ? plazo.error
      : `Si ${lo} recoges ${nombrarDia(fechaLocal(entrega), hoy)}, ${lo} devuelves ${cuandoVence(plazo.fecha.toISOString(), ahora).frase}`;
  }

  return modalidades.map((modalidad) => ({
    modalidad,
    texto: texto(modalidad),
    bloqueo:
      libros
        .map((l) => bloqueoCategoria(`«${nombreLibro(l)}»`, l, modalidad))
        .find(Boolean) ??
      // Si ninguna se puede a esta hora, se dice una sola vez, arriba.
      (todas
        ? undefined
        : fueraDeHora(ahora, [modalidad], calendario, ventana)?.texto),
  }));
}
