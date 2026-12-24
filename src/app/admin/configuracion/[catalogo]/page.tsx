import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CampoAccion } from "@/components/formulario-accion";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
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

  const codigo = (actual?: string) =>
    esCarrera && (
      <CampoAccion nombre="codigo" etiqueta="Código" obligatorio>
        <EntradaRestringida
          admite="digitos"
          mono
          name="codigo"
          required
          maxLength={10}
          // Un código anterior con letras se acepta mientras no se cambie.
          pattern={["[0-9]+", actual].filter(Boolean).join("|")}
          title="Solo números"
          defaultValue={actual}
          className="w-full sm:w-28"
        />
      </CampoAccion>
    );
  const semestre = (actual?: number) =>
    esCarrera && (
      <CampoAccion nombre="semestreMax" etiqueta="Semestres">
        <EntradaRestringida
          admite="digitos"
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
        volver="/admin/configuracion?seccion=listas"
      />
      <Seccion titulo="Agregar">
        <Tarjeta>
          <FormularioValor
            accion={guardarValor}
            catalogo={catalogo}
            codigo={codigo()}
          >
            {semestre()}
          </FormularioValor>
        </Tarjeta>
        {esCarrera && (
          <p className="mt-3 text-sm text-base-content/70">
            El código lleva solo números; si lo cambias, se actualiza en las
            tesis y las cuentas que lo tienen. Sin semestres, se usa el máximo
            general ({semestres.por_defecto}).
          </p>
        )}
      </Seccion>
      <Seccion titulo="Valores">
        <p className="mb-3 text-sm text-base-content/70">
          Se ofrecen de menor a mayor «Orden». Al desactivar un valor deja de
          ofrecerse, pero los registros que ya lo tienen lo conservan.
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
                codigo={codigo(v.codigo)}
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
