import Image from "next/image";
import Link from "next/link";
import { Boton, clasesBoton } from "@/components/ui/boton";
import { Desplegable } from "@/components/ui/desplegable";
import { puede } from "@/lib/permisos";
import { usuarioSesion } from "@/lib/sesion";
import { listaSolicitud } from "@/lib/solicitudes";
import { BotonCerrarSesion } from "./boton-cerrar-sesion";
import { EnlaceNav } from "./enlace-nav";

export const ACTIVO_MENU =
  "aria-[current=page]:bg-primary aria-[current=page]:text-primary-content focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base-content focus-visible:outline-solid";

export async function Navbar() {
  const usuario = await usuarioSesion();
  const libros = usuario ? (await listaSolicitud(usuario.id)).length : 0;
  const enlaces = [
    ["/catalogo", "Catálogo"],
    ...(usuario ? [["/perfil", "Mi cuenta"]] : []),
    ...(puede(usuario?.rol, "informes")
      ? [
          [
            puede(usuario?.rol, "personal") ? "/admin" : "/admin/estadisticas",
            "Administración",
          ],
        ]
      : []),
  ];

  return (
    <header className="border-b-2 border-secondary bg-primary text-primary-content">
      <a
        href="#contenido"
        className={clasesBoton({
          color: "secondary",
          className:
            "absolute top-4 left-4 z-30 -translate-y-24 focus:translate-y-0",
        })}
      >
        Saltar al contenido
      </a>
      <div className="contenedor flex min-h-18 items-center gap-3">
        <Link href="/" className="flex items-center gap-3">
          {/*<svg
            viewBox="0 0 48 48"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-12 shrink-0"
            aria-hidden="true"
          >
            <g className="stroke-secondary" strokeWidth="2.5">
              <path d="M5 24a19 17 0 0 1 38 0" />
              <path d="M11.5 24a12.5 11 0 0 1 25 0" />
            </g>
            <path
              d="M24 18.5l2.5 3.5-2.5 3.5-2.5-3.5z"
              className="fill-secondary"
            />
            <path
              d="M24 30c-4.5-2.5-10-3.2-16-3v12c6-.2 11.5.5 16 3 4.5-2.5 10-3.2 16-3V27c-6-.2-11.5.5-16 3zm0 0v12"
              stroke="currentColor"
              strokeWidth="2.5"
            />
          </svg> */}
          <Image src="/master-1024.png" alt="" width={40} height={40} />
          {/* En el celular no cabe junto a «Mi solicitud». */}
          <span className={`leading-tight ${libros ? "max-sm:sr-only" : ""}`}>
            <span className="block text-xl font-semibold ">
              Biblioteca<span className="sm:hidden"> UTM</span>
            </span>
            <span className="hidden text-xs text-primary-content/80 sm:block">
              Universidad Tecnológica de la Mixteca
            </span>
          </span>
        </Link>

        <nav aria-label="Principal" className="ml-auto hidden gap-1 md:flex">
          {enlaces.map(([href, texto]) => (
            <EnlaceNav
              key={href}
              href={href}
              className="relative border-b-2 border-transparent px-3 py-2 text-sm font-medium transition-colors hover:border-primary-content/50"
              indicador={{
                nombre: "nav-activo",
                className: "inset-x-0 -bottom-0.5 h-0.5 bg-secondary",
              }}
            >
              {texto}
            </EnlaceNav>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2 md:ml-2">
          {libros > 0 && (
            <EnlaceNav
              href="/solicitud"
              className="aparece flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-medium transition-colors hover:border-primary-content/50 aria-[current=page]:border-secondary"
            >
              Mi solicitud{" "}
              <span className="grid size-5 place-items-center rounded-full bg-secondary font-semibold text-secondary-content">
                {libros}
              </span>
              <span className="sr-only">
                {libros === 1 ? "libro" : "libros"}
              </span>
            </EnlaceNav>
          )}
          {usuario ? (
            <div className="hidden md:block">
              <BotonCerrarSesion className="h-10 cursor-pointer rounded-field border border-primary-content/40 px-3 text-sm font-medium hover:bg-primary-content/15" />
            </div>
          ) : (
            <Boton
              href="/iniciar-sesion"
              color="secondary"
              className="hidden md:inline-flex"
            >
              Iniciar sesión
            </Boton>
          )}

          <Desplegable etiqueta="Menú" className="md:hidden">
            <ul className="menu w-full p-0">
              {enlaces.map(([href, texto]) => (
                <li key={href}>
                  <EnlaceNav href={href} className={ACTIVO_MENU}>
                    {texto}
                  </EnlaceNav>
                </li>
              ))}
              <li className="mt-1 border-t border-base-300 pt-1">
                {usuario ? (
                  <div className="grid">
                    <BotonCerrarSesion className="cursor-pointer text-left" />
                  </div>
                ) : (
                  <Link href="/iniciar-sesion">Iniciar sesión</Link>
                )}
              </li>
            </ul>
          </Desplegable>
        </div>
      </div>
    </header>
  );
}
