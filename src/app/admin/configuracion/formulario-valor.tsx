import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
} from "@/components/formulario-accion";
import { Entrada, Opcion } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";

/** Una fila de catálogo: con `valor` lo edita; sin él, agrega uno nuevo (activo). */
export function FormularioValor({
  accion,
  catalogo,
  valor,
  codigo,
  children,
}: {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  catalogo?: string;
  valor?: { id: string; etiqueta: string; orden: number; activo: boolean };
  /** Va antes del nombre. */
  codigo?: React.ReactNode;
  /** Campos propios del catálogo; van después del nombre. */
  children?: React.ReactNode;
}) {
  const nombre = {
    name: "etiqueta",
    required: true,
    maxLength: 120,
    defaultValue: valor?.etiqueta,
  };
  return (
    <FormularioAccion
      accion={accion}
      className="flex flex-col gap-x-4 p-4 sm:flex-row sm:flex-wrap sm:items-start"
    >
      {catalogo && <input type="hidden" name="catalogo" value={catalogo} />}
      {valor ? (
        <input type="hidden" name="id" value={valor.id} />
      ) : (
        <input type="hidden" name="activo" value="1" />
      )}
      {codigo}
      <div className="min-w-56 flex-1">
        <CampoAccion nombre="etiqueta" etiqueta="Nombre" obligatorio>
          {/* Sin catálogo es una categoría, que sí puede llevar números. */}
          {catalogo ? (
            <EntradaRestringida admite="nombre" {...nombre} />
          ) : (
            <Entrada {...nombre} />
          )}
        </CampoAccion>
      </div>
      {children}
      <CampoAccion nombre="orden" etiqueta="Orden">
        <EntradaRestringida
          admite="digitos"
          type="number"
          name="orden"
          min={0}
          max={9999}
          defaultValue={valor?.orden}
          className="w-full sm:w-20"
        />
      </CampoAccion>
      {valor && (
        <div className="flex h-10 items-center sm:mt-10">
          <Opcion
            tipo="checkbox"
            name="activo"
            value="1"
            etiqueta="Activo"
            defaultChecked={valor.activo}
          />
        </div>
      )}
      <div className="mt-2 sm:mt-10">
        {/* Ancho de «Guardando…»: que al guardar no se muevan los campos. */}
        <BotonEnviar
          variante={valor ? "contorno" : "solido"}
          className="sm:min-w-36"
        >
          {valor ? "Guardar" : "Agregar"}
        </BotonEnviar>
      </div>
    </FormularioAccion>
  );
}
