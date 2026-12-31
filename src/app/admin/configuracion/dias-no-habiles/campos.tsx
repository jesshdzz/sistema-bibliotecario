"use client";

import { useEffect, useState } from "react";
import {
  CampoAccion,
  useEstadoFormulario,
} from "@/components/formulario-accion";
import { Entrada, Grupo, Opcion } from "@/components/ui/campo";
import { TIPOS_NO_HABIL, type TipoNoHabil } from "@/lib/biblioteca";
import type { GrupoNoHabil } from "@/lib/configuracion";

export const MARCAS: Record<
  TipoNoHabil,
  { letra: string; color: string; previa: string }
> = {
  vacaciones: {
    letra: "V",
    color: "bg-info text-info-content",
    previa: "bg-info/20 outline-info",
  },
  festivo: {
    letra: "F",
    color: "bg-secondary text-secondary-content",
    previa: "bg-secondary/25 outline-secondary",
  },
  suspension: {
    letra: "S",
    color: "bg-neutral text-neutral-content",
    previa: "bg-neutral/20 outline-neutral",
  },
  otro: {
    letra: "O",
    color: "bg-base-300 text-base-content",
    previa: "bg-base-300/50 outline-base-content/50",
  },
};
const TIPOS = Object.keys(TIPOS_NO_HABIL) as TipoNoHabil[];

export const EtiquetaTipo = ({ tipo }: { tipo: TipoNoHabil }) => (
  <span className="inline-flex items-center gap-2">
    <span
      aria-hidden
      className={`inline-flex size-5 items-center justify-center rounded-selector text-[11px] font-semibold ${MARCAS[tipo].color}`}
    >
      {MARCAS[tipo].letra}
    </span>
    {TIPOS_NO_HABIL[tipo]}
  </span>
);

/** Tipo, fechas y motivo, para agregar y para editar. */
export function CamposNoHabil({
  inicial,
  hoy,
  alCambiar,
  accion,
  children,
}: {
  inicial?: GrupoNoHabil;
  hoy: string;
  alCambiar?: (campo: HTMLInputElement) => void;
  /** Botón al final del renglón de los campos. */
  accion?: React.ReactNode;
  /** Va entre el tipo y las fechas. */
  children?: React.ReactNode;
}) {
  const { errores, revisar } = useEstadoFormulario();
  const tipoInicial = inicial?.tipo ?? "otro";
  const [tipo, setTipo] = useState(tipoInicial);
  const esOtro = tipo === "otro";
  const [rango, setRango] = useState({
    del: inicial?.del ?? "",
    al: inicial?.al ?? "",
  });
  const cierraHoy = ({ del, al }: { del: string; al: string }) =>
    del !== "" && del <= hoy && hoy <= (al || del);
  // El motivo pasa a ser obligatorio, o deja de serlo, sin que se renderice el formulario.
  useEffect(revisar);
  return (
    <div
      onInput={(e) => {
        const campo = e.target as HTMLInputElement;
        if (campo.name === "tipo") setTipo(campo.value as TipoNoHabil);
        if (campo.name === "del" || campo.name === "al")
          setRango((r) => ({ ...r, [campo.name]: campo.value }));
        alCambiar?.(campo);
      }}
    >
      <Grupo etiqueta="Tipo" nombre="tipo" error={errores.tipo}>
        <div className="flex flex-wrap gap-x-6">
          {TIPOS.map((t) => (
            <Opcion
              key={t}
              tipo="radio"
              name="tipo"
              value={t}
              etiqueta={<EtiquetaTipo tipo={t} />}
              defaultChecked={t === tipoInicial}
            />
          ))}
        </div>
      </Grupo>
      {children}
      <div className="flex flex-col gap-x-4 sm:flex-row sm:flex-wrap sm:items-start">
        <CampoAccion nombre="del" etiqueta="Del" obligatorio>
          <Entrada
            type="date"
            name="del"
            required
            defaultValue={inicial?.del}
            className="w-full sm:w-44"
          />
        </CampoAccion>
        <CampoAccion nombre="al" etiqueta="Al">
          <Entrada
            type="date"
            name="al"
            defaultValue={inicial?.al}
            className="w-full sm:w-44"
          />
        </CampoAccion>
        <div className="min-w-56 flex-1">
          <CampoAccion nombre="motivo" etiqueta="Motivo" obligatorio={esOtro}>
            <Entrada
              name="motivo"
              required={esOtro}
              maxLength={120}
              defaultValue={inicial?.motivo}
              placeholder={esOtro ? undefined : TIPOS_NO_HABIL[tipo]}
            />
          </CampoAccion>
        </div>
        {accion && <div className="mt-2 sm:mt-10">{accion}</div>}
      </div>
      <div aria-live="polite">
        {cierraHoy(rango) && !(inicial && cierraHoy(inicial)) && (
          <p className="aparece mt-2 font-semibold text-warning">
            Incluye hoy. Se cancelarán las solicitudes por recoger.
          </p>
        )}
      </div>
    </div>
  );
}
