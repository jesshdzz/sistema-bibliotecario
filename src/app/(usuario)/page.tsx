import Form from "next/form";
import Link from "next/link";
import { HorarioAtencion } from "@/components/horario-atencion";
import { Papeleta } from "@/components/papeleta";
import { TarjetaTitulo } from "@/components/tarjeta-titulo";
import { Boton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import { Seccion } from "@/components/ui/pagina";
import { Vacio } from "@/components/ui/tarjeta";
import { atencion } from "@/lib/atencion";
import { ESTADOS_VIVOS } from "@/lib/biblioteca";
import { buscarTitulos, opcionesFiltro } from "@/lib/busqueda";
import { sumarDias } from "@/lib/calendario";
import { listarNoHabiles } from "@/lib/configuracion";
import { getParametro } from "@/lib/parametros";
import { fechaLocal } from "@/lib/plazos";
import { listarPrestamos } from "@/lib/prestamos";
import { usuarioSesion } from "@/lib/sesion";

const PASOS = [
  [
    "Busca y solicita",
    "Encuentra el material en el catálogo y solicita el préstamo en línea.",
  ],
  [
    "Recoge en el mostrador",
    "Pasa por él al mostrador con tu credencial vigente antes de que termine el plazo de recogida.",
  ],
  [
    "Devuelve a tiempo",
    "Entrégalo en el mostrador antes de la fecha de vencimiento.",
  ],
];

export default async function Inicio() {
  const ahora = new Date();
  const [
    usuario,
    { filas: novedades },
    { categorias },
    horario,
    ventana,
    noHabiles,
  ] = await Promise.all([
    usuarioSesion(),
    buscarTitulos({ interno: true, pagina: 1, orden: "captura" }, 4),
    opcionesFiltro(),
    getParametro("biblioteca.horario"),
    getParametro("prestamo.ventana_recogida_min"),
    listarNoHabiles(sumarDias(fechaLocal(ahora), -6)),
  ]);
  const vivo =
    usuario &&
    (await listarPrestamos({ usuarioId: usuario.id, estados: ESTADOS_VIVOS }))
      .filas[0];
  const porRecoger = vivo?.estado === "pre_prestamo";

  return (
    <>
      <section className="bg-hero-background text-neutral-content">
        <div className="contenedor grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1fr_360px]">
          <div>
            <h1 className="max-w-[18ch] text-4xl font-bold leading-tight sm:text-5xl">
              Busca en el catálogo bibliográfico
            </h1>
            <p className="mt-4 max-w-[56ch] text-lg text-neutral-content/80">
              Libros, revistas y artículos de la universidad. Solicita tu
              préstamo en línea y recoge el material en el mostrador.
            </p>
            <Form
              action="/catalogo"
              className="mt-8 flex max-w-2xl flex-col gap-2 text-base-content sm:flex-row"
            >
              <Entrada
                type="search"
                name="q"
                tamano="lg"
                aria-label="Buscar en el catálogo"
                placeholder="Título, autor, tema, ISBN o signatura"
                className="w-full min-w-0 sm:flex-1"
              />
              <Boton type="submit" color="secondary" tamano="lg">
                Buscar
              </Boton>
            </Form>
            {categorias.length > 0 && (
              <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <span className="text-neutral-content/80">
                  Explorar por categoría:
                </span>
                {categorias.map((c) => (
                  <Link
                    key={c.id}
                    href={`/catalogo?categoria=${c.id}`}
                    className="link"
                  >
                    {c.nombre}
                  </Link>
                ))}
              </p>
            )}
          </div>

          <aside className="rounded-box border-t-4 border-secondary bg-base-100 p-6 text-base-content">
            {vivo ? (
              <>
                <p className="mb-3 text-lg font-semibold">
                  {porRecoger ? "Tu solicitud" : "Tu préstamo vigente"}
                </p>
                <Papeleta prestamo={vivo} ventana={ventana} />
                <Boton href="/perfil" anchoCompleto className="mt-5">
                  {porRecoger
                    ? "Ver o cancelar mi solicitud"
                    : "Ver mis préstamos"}
                </Boton>
              </>
            ) : (
              <>
                <HorarioAtencion
                  {...atencion(ahora, { horario, ventana, noHabiles })}
                />
                {!usuario && (
                  <Boton href="/iniciar-sesion" anchoCompleto className="mt-5">
                    Iniciar sesión para solicitar préstamos
                  </Boton>
                )}
              </>
            )}
          </aside>
        </div>
      </section>

      <main className="contenedor flex-1 space-y-14 py-12">
        <Seccion titulo="Novedades del acervo">
          {novedades.length === 0 ? (
            <Vacio>Aún no hay títulos en el acervo.</Vacio>
          ) : (
            <div className="estante escalonado grid gap-4 lg:grid-cols-2">
              {novedades.map((t) => (
                <TarjetaTitulo key={t.id} titulo={t} volver="/" />
              ))}
            </div>
          )}
          <Boton href="/catalogo" variante="contorno" className="mt-6">
            Ver todo el catálogo
          </Boton>
        </Seccion>

        <Seccion titulo="Cómo funciona el préstamo">
          <ol className="asoma escalonado grid gap-4 md:grid-cols-3">
            {PASOS.map(([titulo, texto], i) => (
              <li key={titulo} className="tarjeta flex gap-4 p-5">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary font-semibold text-primary-content">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-lg font-semibold">{titulo}</h3>
                  <p className="mt-1 text-sm text-base-content/70">{texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </Seccion>
      </main>
    </>
  );
}
