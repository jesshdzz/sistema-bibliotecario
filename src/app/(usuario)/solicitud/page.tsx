import type { Metadata } from "next";
import { ActualizarSolo } from "@/components/actualizar-solo";
import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Encabezado } from "@/components/ui/pagina";
import { Vacio } from "@/components/ui/tarjeta";
import { nombreLibro } from "@/lib/biblioteca";
import { claveLibro, librosPedidos } from "@/lib/prestamos";
import { pedirSesion, usuarioSesion } from "@/lib/sesion";
import { listaSolicitud, opcionesDe, situacion } from "@/lib/solicitudes";
import { NoPuede } from "./no-puede";
import { Confirmar } from "./panel";
import { QuitarLibro } from "./quitar";

export const metadata: Metadata = { title: "Mi solicitud" };

/** Los libros que se van juntando (RF-18). Nada queda apartado hasta confirmar. */
export default async function MiSolicitud() {
  const u = await usuarioSesion();
  if (!u) return pedirSesion();
  const lista = await listaSolicitud(u.id);
  const [s, pedidos] = await Promise.all([situacion(u), librosPedidos(lista)]);
  const libros = pedidos.map((l) => ({
    ...l,
    clave: claveLibro(l),
    nombre: nombreLibro(l),
  }));
  const maximo = s.parametros["prestamo.max_libros"];
  const puede = !s.bloqueo && libros.length > 0;

  return (
    <main className="contenedor flex-1 space-y-6 py-8">
      <ActualizarSolo />
      <Encabezado
        titulo="Mi solicitud"
        descripcion={
          puede ? "Nada queda apartado hasta que confirmes." : undefined
        }
      />
      {s.bloqueo ? (
        <NoPuede {...s} />
      ) : (
        s.fuera && (
          <Alerta tono="warning" className="max-w-xl">
            {s.fuera.texto}
            {puede &&
              " Tu lista se conserva en este dispositivo durante un día."}
          </Alerta>
        )
      )}
      {libros.length < lista.length && (
        <Alerta tono="info" className="max-w-xl">
          {lista.length - libros.length === 1
            ? "Quitamos un libro que ya no está en el catálogo."
            : `Quitamos ${lista.length - libros.length} libros que ya no están en el catálogo.`}
        </Alerta>
      )}
      <div
        className={
          puede
            ? "grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]"
            : "space-y-6"
        }
      >
        {libros.length > 0 && (
          <section>
            <h2 className="mb-3 font-sans text-xl font-semibold">
              Llevas {libros.length} de {maximo}
            </h2>
            <ul className="space-y-3">
              {libros.map((l) => (
                <li
                  key={l.clave}
                  className={`tarjeta flex gap-4 p-4 ${l.disponible ? "" : "border-l-6 border-l-error"}`}
                >
                  {l.signatura && <EtiquetaLomo signatura={l.signatura} />}
                  <div className="min-w-0 flex-1">
                    <p className="text-lg font-semibold leading-snug wrap-anywhere">
                      {l.nombre}
                    </p>
                    {l.autor && (
                      <p className="text-sm text-base-content/70 wrap-anywhere">
                        {l.autor}
                      </p>
                    )}
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 text-sm">
                      {l.disponible ? (
                        <span className="text-accent">Disponible</span>
                      ) : (
                        <span className="font-semibold text-error">
                          Ya no hay
                        </span>
                      )}
                      <QuitarLibro clave={l.clave} nombre={l.nombre} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {puede && libros.length < maximo && (
              <Boton
                href="/catalogo"
                variante="contorno"
                className="mt-4 max-sm:w-full"
              >
                Agregar otro libro
              </Boton>
            )}
          </section>
        )}
        {puede && (
          <Confirmar
            libros={libros.map(({ clave, nombre, disponible }) => ({
              clave,
              nombre,
              disponible,
            }))}
            opciones={opcionesDe(libros, { ...s, tipoUsuario: u.tipoUsuario })}
            maximo={maximo}
            ventana={s.parametros["prestamo.ventana_recogida_min"]}
            fuera={s.fuera?.texto}
          />
        )}
      </div>
      {!s.bloqueo && !libros.length && (
        <Vacio>
          Todavía no has agregado libros. Búscalos en el catálogo y agrega hasta{" "}
          {maximo}.
        </Vacio>
      )}
      {!puede && !s.vivo && <Boton href="/catalogo">Ir al catálogo</Boton>}
    </main>
  );
}
