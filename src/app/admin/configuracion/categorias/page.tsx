import type { Metadata } from "next";
import { Boton } from "@/components/ui/boton";
import { Opcion } from "@/components/ui/campo";
import { Encabezado, Seccion } from "@/components/ui/pagina";
import { Tarjeta } from "@/components/ui/tarjeta";
import { listarCategorias } from "@/lib/configuracion";
import { exigir } from "@/lib/sesion";
import { guardarCategoria } from "../acciones";
import { FormularioValor } from "../formulario-valor";

export const metadata: Metadata = { title: "Categorías" };

const Permisos = ({
  domicilio,
  fotocopia,
}: {
  domicilio: boolean;
  fotocopia: boolean;
}) => (
  <div className="flex flex-wrap items-center gap-x-4 sm:mt-10 sm:h-10">
    <Opcion
      tipo="checkbox"
      name="permiteDomicilio"
      value="1"
      etiqueta="A domicilio"
      defaultChecked={domicilio}
    />
    <Opcion
      tipo="checkbox"
      name="permiteFotocopia"
      value="1"
      etiqueta="Fotocopia"
      defaultChecked={fotocopia}
    />
  </div>
);

export default async function Categorias() {
  await exigir("gestion");
  const categorias = await listarCategorias();
  return (
    <>
      <Encabezado
        titulo="Categorías"
        descripcion="Grupos del acervo. Sin «A domicilio», sus libros solo se usan en la biblioteca."
        accion={
          <Boton href="/admin/configuracion" variante="texto">
            Volver
          </Boton>
        }
      />
      <Seccion titulo="Agregar">
        <Tarjeta>
          <FormularioValor accion={guardarCategoria}>
            <Permisos domicilio fotocopia />
          </FormularioValor>
        </Tarjeta>
      </Seccion>
      <Seccion titulo="Valores">
        <p className="mb-3 text-sm text-base-content/70">
          Al desactivar una categoría deja de ofrecerse, pero los títulos que ya
          la tienen la conservan.
        </p>
        <div className="tarjeta divide-y divide-base-300">
          {categorias.map((c) => (
            <FormularioValor
              key={c.id}
              accion={guardarCategoria}
              valor={{ ...c, etiqueta: c.nombre, activo: c.activa }}
            >
              <Permisos
                domicilio={c.permiteDomicilio}
                fotocopia={c.permiteFotocopia}
              />
            </FormularioValor>
          ))}
        </div>
      </Seccion>
    </>
  );
}
