"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MODALIDADES, type Modalidad } from "@/lib/biblioteca";
import * as prestamos from "@/lib/prestamos";
import { pedirSesion, usuarioSesion } from "@/lib/sesion";
import {
  guardarLista,
  leerLibro,
  listaSolicitud,
  situacion,
} from "@/lib/solicitudes";

type Respuesta = Promise<{ error: string } | undefined>;

const MODALIDAD = z.enum(Object.keys(MODALIDADES) as Modalidad[]);
const NO_VALIDO = {
  error: "Datos no válidos. Recarga la página y vuelve a intentarlo.",
};

const persona = async () => (await usuarioSesion()) ?? (await pedirSesion());

function listo(ruta: string): never {
  revalidatePath("/", "layout");
  redirect(ruta);
}

/** Rechaza y trae la pantalla al día: lo que cambió puede ser de otra persona. */
function rechazo(error: string) {
  refresh();
  return { error };
}

/** `clave`: la de `claveLibro`. */
export async function agregar(clave: string): Respuesta {
  const u = await persona();
  const libro = leerLibro(clave);
  if (!libro) return NO_VALIDO;
  const [{ bloqueo, parametros }, lista, [existe]] = await Promise.all([
    situacion(u),
    listaSolicitud(u.id),
    prestamos.librosPedidos([libro]),
  ]);
  if (bloqueo) return rechazo(bloqueo);
  if (!existe) return rechazo("Ese libro ya no está en el catálogo.");
  if (lista.some((l) => prestamos.claveLibro(l) === clave)) return;
  const maximo = parametros["prestamo.max_libros"];
  if (lista.length >= maximo) return rechazo(prestamos.deMas(maximo, "Puedes"));
  await guardarLista(u.id, [...lista, libro]);
  revalidatePath("/", "layout");
}

export async function quitar(claves: string[]): Respuesta {
  const u = await persona();
  const fuera = z.array(z.string()).safeParse(claves);
  if (!fuera.success) return NO_VALIDO;
  const lista = await listaSolicitud(u.id);
  await guardarLista(
    u.id,
    lista.filter((l) => !fuera.data.includes(prestamos.claveLibro(l))),
  );
  revalidatePath("/", "layout");
}

export async function solicitar(modalidad: string): Respuesta {
  const u = await persona();
  const elegida = MODALIDAD.safeParse(modalidad);
  if (!elegida.success) return NO_VALIDO;
  // Sin los que ya no existen: la pantalla tampoco los muestra.
  const libros = (
    await prestamos.librosPedidos(await listaSolicitud(u.id))
  ).map(({ tituloId, volumen }) => ({ tituloId, volumen }));
  if (!libros.length) {
    // Un segundo toque que llega cuando la primera ya vació la lista.
    const { vivo } = await situacion(u);
    if (vivo?.estado === "pre_prestamo") listo("/perfil?nueva=1");
    return rechazo("Agrega al menos un libro.");
  }
  const r = await prestamos.solicitar({
    personaId: u.id,
    modalidad: elegida.data,
    libros,
  });
  if ("errores" in r) return rechazo(r.errores.form);
  await guardarLista(u.id, []);
  listo("/perfil?nueva=1");
}

export async function cancelar(prestamoId: string): Respuesta {
  const u = await persona();
  const id = z.uuid().safeParse(prestamoId);
  if (!id.success) return NO_VALIDO;
  const r = await prestamos.cancelar({
    prestamoId: id.data,
    usuarioId: u.id,
    propia: true,
  });
  if ("errores" in r) return rechazo(r.errores.form);
  listo("/perfil");
}
