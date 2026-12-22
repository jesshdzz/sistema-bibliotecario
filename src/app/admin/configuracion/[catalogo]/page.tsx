import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CampoAccion } from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta, Vacio } from "@/components/ui/tarjeta";
import { NO_ENCONTRADA } from "@/lib/biblioteca";
import { CATALOGOS, listarValores } from "@/lib/configuracion";
import { getParametro } from "@/lib/parametros";
import { exigir } from "@/lib/sesion";
import { guardarValor } from "../acciones";
import { FormularioValor } from "../formulario-valor";

export async function generateMetadata({
  params,
}: PageProps<"/admin/configuracion/[catalogo]">): Promise<Metadata> {
  const { catalogo } = await params;
  return {
    title: Object.hasOwn(CATALOGOS, catalogo)
      ? CATALOGOS[catalogo as keyof typeof CATALOGOS].titulo
      : NO_ENCONTRADA,
  };
}

export default async function ValoresCatalogo({
  params,
}: PageProps<"/admin/configuracion/[catalogo]">) {
  await exigir("gestion");
  const { catalogo: ruta } = await params;
  if (!Object.hasOwn(CATALOGOS, ruta)) notFound();
  const { catalogo, titulo, descripcion } =
    CATALOGOS[ruta as keyof typeof CATALOGOS];
  const esCarrera = catalogo === "carrera";
  const [valores, semestres] = await Promise.all([
    listarValores(catalogo),
    getParametro("registro.semestre_max"),
  ]);

  const semestre = (actual?: number) =>
    esCarrera && (
      <CampoAccion nombre="semestreMax" etiqueta="Semestres">
        <Entrada
          type="number"
          name="semestreMax"
          min={1}
          max={20}
          defaultValue={actual}
          placeholder={String(semestres.por_defecto)}
          className="w-full sm:w-24"
        />
      </CampoAccion>
    );

  return (
    <>
      <Encabezado
        titulo={titulo}
        descripcion={descripcion}
        accion={
          <Boton href="/admin/configuracion" variante="texto">
            Volver
          </Boton>
        }
      />
      <Seccion titulo="Agregar">
        <Tarjeta>
          <FormularioValor
            accion={guardarValor}
            catalogo={catalogo}
            codigo={
              esCarrera && (
                <CampoAccion nombre="codigo" etiqueta="Código">
                  <Entrada
                    mono
                    name="codigo"
                    required
                    maxLength={10}
                    className="w-full uppercase sm:w-28"
                  />
                </CampoAccion>
              )
            }
          >
            {semestre()}
          </FormularioValor>
        </Tarjeta>
        {esCarrera && (
          <p className="mt-3 text-sm text-base-content/70">
            El código ya no se puede cambiar. Sin semestres, se usa el máximo
            general ({semestres.por_defecto}).
          </p>
        )}
      </Seccion>
      <Seccion titulo="Valores">
        <p className="mb-3 text-sm text-base-content/70">
          Al desactivar un valor deja de ofrecerse, pero los registros que ya lo
          tienen lo conservan.
        </p>
        {valores.length === 0 ? (
          <Vacio>Aún no hay valores en esta lista.</Vacio>
        ) : (
          <div className="tarjeta divide-y divide-base-300">
            {valores.map((v) => (
              <FormularioValor
                key={v.id}
                accion={guardarValor}
                catalogo={catalogo}
                valor={v}
                codigo={
                  esCarrera && (
                    <CampoAccion nombre="codigo" etiqueta="Código">
                      <Entrada
                        mono
                        disabled
                        defaultValue={v.codigo}
                        className="w-full sm:w-28"
                      />
                    </CampoAccion>
                  )
                }
              >
                {semestre(semestres.por_carrera[v.codigo])}
              </FormularioValor>
            ))}
          </div>
        )}
      </Seccion>
    </>
  );
}
