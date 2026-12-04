"use client";

import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
} from "@/components/formulario-accion";
import { Boton } from "@/components/ui/boton";
import { Entrada, Selector } from "@/components/ui/campo";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import type { EstadoEjemplar } from "@/lib/biblioteca";
import {
  actualizarEjemplar,
  agregarEjemplar,
  darDeBajaEjemplar,
} from "../acciones";

type Obtenciones = { codigo: string; etiqueta: string }[];

type Datos = {
  id: string;
  numeroUtm: string;
  volumen: string | null;
  copia: string | null;
  obtencion: string | null;
  estado: EstadoEjemplar;
};

function Obtencion({
  obtenciones,
  actual,
}: {
  obtenciones: Obtenciones;
  actual?: string | null;
}) {
  return (
    <CampoAccion nombre="obtencion" etiqueta="Obtención">
      <Selector name="obtencion" defaultValue={actual ?? ""} className="w-44">
        <option value="">—</option>
        {actual && !obtenciones.some((o) => o.codigo === actual) && (
          <option value={actual}>{actual} (inactivo)</option>
        )}
        {obtenciones.map((o) => (
          <option key={o.codigo} value={o.codigo}>
            {o.etiqueta}
          </option>
        ))}
      </Selector>
    </CampoAccion>
  );
}

function CamposEjemplar({
  obtenciones,
  ejemplar,
}: {
  obtenciones: Obtenciones;
  ejemplar?: Datos;
}) {
  return (
    <>
      <CampoAccion nombre="numeroUtm" etiqueta="Número UTM">
        <Entrada
          mono
          required
          name="numeroUtm"
          defaultValue={ejemplar?.numeroUtm}
          className="w-44"
        />
      </CampoAccion>
      <CampoAccion nombre="volumen" etiqueta="Volumen">
        <Entrada
          name="volumen"
          defaultValue={ejemplar?.volumen ?? ""}
          className="w-32"
        />
      </CampoAccion>
      <CampoAccion nombre="copia" etiqueta="Copia">
        <Entrada
          name="copia"
          defaultValue={ejemplar?.copia ?? ""}
          className="w-32"
        />
      </CampoAccion>
      <Obtencion obtenciones={obtenciones} actual={ejemplar?.obtencion} />
    </>
  );
}

export function AltaEjemplar({
  tituloId,
  obtenciones,
}: {
  tituloId: string;
  obtenciones: Obtenciones;
}) {
  return (
    <FormularioAccion
      accion={agregarEjemplar}
      textoConfirmar="Agregar de todos modos"
      className="mt-4 flex flex-wrap items-start gap-3"
    >
      <input type="hidden" name="tituloId" value={tituloId} />
      <CamposEjemplar obtenciones={obtenciones} />
      <div className="mt-8">
        <BotonEnviar variante="contorno">Agregar ejemplar</BotonEnviar>
      </div>
    </FormularioAccion>
  );
}

export function EdicionEjemplar({
  tituloId,
  ejemplar,
  obtenciones,
}: {
  tituloId: string;
  ejemplar: Datos;
  obtenciones: Obtenciones;
}) {
  const editable =
    ejemplar.estado === "disponible" || ejemplar.estado === "no_disponible";
  return (
    <FormularioAccion
      accion={actualizarEjemplar}
      textoConfirmar="Guardar de todos modos"
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={ejemplar.id} />
      <input type="hidden" name="tituloId" value={tituloId} />
      <div className="flex flex-wrap items-start gap-3">
        <CamposEjemplar obtenciones={obtenciones} ejemplar={ejemplar} />
        {editable ? (
          <CampoAccion nombre="estado" etiqueta="Estado">
            <Selector
              name="estado"
              defaultValue={ejemplar.estado}
              className="w-44"
            >
              <option value="disponible">Disponible</option>
              <option value="no_disponible">No disponible</option>
            </Selector>
          </CampoAccion>
        ) : (
          <CampoAccion
            nombre="estado"
            etiqueta="Estado"
            ayuda="Lo cambia la circulación"
          >
            <span>
              <InsigniaEstado estado={ejemplar.estado} />
            </span>
          </CampoAccion>
        )}
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <Boton href={`/admin/catalogo/${tituloId}`} variante="texto">
          Cancelar
        </Boton>
        <BotonEnviar>Guardar cambios</BotonEnviar>
      </div>
    </FormularioAccion>
  );
}

export function BajaEjemplar({
  tituloId,
  id,
}: {
  tituloId: string;
  id: string;
}) {
  return (
    <FormularioAccion
      accion={darDeBajaEjemplar}
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="tituloId" value={tituloId} />
      <CampoAccion nombre="motivo" etiqueta="Motivo">
        <Entrada name="motivo" required />
      </CampoAccion>
      <div className="flex justify-end">
        <BotonEnviar color="error">Dar de baja</BotonEnviar>
      </div>
    </FormularioAccion>
  );
}
