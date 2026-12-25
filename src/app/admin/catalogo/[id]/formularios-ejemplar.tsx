"use client";

import { EntradaNumero } from "@/components/entrada-numero";
import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
} from "@/components/formulario-accion";
import { OpcionesCatalogo } from "@/components/opciones-catalogo";
import { ConPlancha, RevisionUtm } from "@/components/plancha-etiquetas";
import { Boton } from "@/components/ui/boton";
import { Entrada, Selector } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import type { EstadoEjemplar } from "@/lib/biblioteca";
import type { Disponibles } from "@/lib/numeracion";
import {
  actualizarEjemplar,
  agregarEjemplar,
  darDeBajaEjemplar,
} from "../acciones";

type Obtenciones = { codigo: string; etiqueta: string; activo: boolean }[];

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
        <OpcionesCatalogo lista={obtenciones} actual={actual} />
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
      <CampoAccion nombre="numeroUtm" etiqueta="Número UTM" obligatorio>
        <EntradaNumero
          required
          name="numeroUtm"
          aria-label="Número UTM"
          defaultValue={ejemplar?.numeroUtm}
          className="w-44"
        />
        <RevisionUtm nombre="numeroUtm" />
      </CampoAccion>
      <CampoAccion nombre="volumen" etiqueta="Tomo o volumen">
        <EntradaRestringida
          admite="digitos"
          name="volumen"
          pattern="[0-9]{1,4}"
          title="Solo dígitos, 4 como máximo"
          defaultValue={ejemplar?.volumen ?? ""}
          className="w-32"
        />
      </CampoAccion>
      <CampoAccion nombre="copia" etiqueta="Copia">
        <EntradaRestringida
          admite="digitos"
          name="copia"
          pattern="[0-9]{1,4}"
          title="Solo dígitos, 4 como máximo"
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
  utms,
}: {
  tituloId: string;
  obtenciones: Obtenciones;
  utms: Disponibles;
}) {
  return (
    <FormularioAccion
      accion={agregarEjemplar}
      textoConfirmar="Agregar de todos modos"
      className="mt-4 flex flex-wrap items-start gap-3"
    >
      <input type="hidden" name="tituloId" value={tituloId} />
      <ConPlancha disponibles={utms}>
        <div className="flex flex-wrap items-start gap-3">
          <CamposEjemplar obtenciones={obtenciones} />
          <div className="mt-10">
            <BotonEnviar variante="contorno">Agregar ejemplar</BotonEnviar>
          </div>
        </div>
      </ConPlancha>
    </FormularioAccion>
  );
}

export function EdicionEjemplar({
  tituloId,
  ejemplar,
  obtenciones,
  utms,
}: {
  tituloId: string;
  ejemplar: Datos;
  obtenciones: Obtenciones;
  utms: Disponibles;
}) {
  const editable =
    ejemplar.estado === "disponible" || ejemplar.estado === "no_disponible";
  return (
    <FormularioAccion
      accion={actualizarEjemplar}
      avisarSinGuardar
      textoConfirmar="Guardar de todos modos"
      className="flex flex-col gap-3"
    >
      <input type="hidden" name="id" value={ejemplar.id} />
      <input type="hidden" name="tituloId" value={tituloId} />
      <ConPlancha disponibles={utms} ejemplarId={ejemplar.id}>
        <div className="flex flex-wrap items-start gap-3">
          <CamposEjemplar obtenciones={obtenciones} ejemplar={ejemplar} />
          {editable ? (
            <CampoAccion
              nombre="estado"
              etiqueta="Estado"
              ayuda="«No disponible»: en reparación o revisión"
            >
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
      </ConPlancha>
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
      <CampoAccion nombre="motivo" etiqueta="Motivo" obligatorio>
        <Entrada name="motivo" required />
      </CampoAccion>
      <div className="flex justify-end">
        <BotonEnviar color="error" ocupado="Dando de baja…">
          Dar de baja
        </BotonEnviar>
      </div>
    </FormularioAccion>
  );
}
