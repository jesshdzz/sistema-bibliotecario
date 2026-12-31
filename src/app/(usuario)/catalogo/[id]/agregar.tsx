"use client";

import { useState, useTransition } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Grupo, Opcion } from "@/components/ui/campo";
import { agregar } from "../../solicitud/acciones";
import { QuitarLibro } from "../../solicitud/quitar";

type Tomo = {
  /** La de `claveLibro`. */
  clave: string;
  volumen: string | null;
  libre: boolean;
  enLista: boolean;
};

const nombreTomo = (volumen: string | null) =>
  volumen === null ? "Sin número de tomo" : `Tomo ${volumen}`;

/** Junta el libro en «Mi solicitud». Si el título tiene varios tomos, primero se elige cuál. */
export function Agregar({
  titulo,
  tomos,
  lleva,
  maximo,
}: {
  titulo: string;
  tomos: Tomo[];
  lleva: number;
  maximo: number;
}) {
  const [elegido, setElegido] = useState<string>();
  const [error, setError] = useState<string>();
  const [agregando, iniciar] = useTransition();
  const libres = tomos.filter((t) => t.libre || t.enLista);
  const porElegir = libres.filter((t) => !t.enLista);
  const unico = tomos.length === 1;
  const tomo =
    porElegir.length === 1
      ? porElegir[0]
      : porElegir.find((t) => t.clave === elegido);
  const llena =
    lleva >= maximo
      ? `Ya llevas ${maximo} ${maximo === 1 ? "libro" : "libros"}, el máximo. Quita uno si prefieres este.`
      : undefined;
  const faltan = tomos.filter((t) => !libres.includes(t));

  if (!libres.length)
    return (
      <p className="text-base-content/70">
        Todos los ejemplares están en uso. Vuelve a revisar más tarde.
      </p>
    );
  return (
    <div className="space-y-4">
      {!unico && (
        <Grupo etiqueta="¿Qué tomo?">
          <div className="space-y-1">
            {libres.map((t) =>
              t.enLista ? (
                <EnLista
                  key={t.clave}
                  clave={t.clave}
                  nombre={`${titulo}, ${nombreTomo(t.volumen).toLowerCase()}`}
                >
                  {nombreTomo(t.volumen)}: ya está en tu solicitud
                </EnLista>
              ) : (
                <Opcion
                  key={t.clave}
                  tipo="radio"
                  name="tomo"
                  etiqueta={nombreTomo(t.volumen)}
                  checked={t === tomo}
                  onChange={() => setElegido(t.clave)}
                />
              ),
            )}
          </div>
          {faltan.length > 0 && (
            <p className="text-sm text-base-content/70">
              {faltan.length > 1
                ? "Los demás tomos no están disponibles ahora."
                : faltan[0].volumen === null
                  ? "El que no tiene número de tomo no está disponible ahora."
                  : `El tomo ${faltan[0].volumen} no está disponible ahora.`}
            </p>
          )}
        </Grupo>
      )}
      {unico && tomos[0].enLista && (
        <EnLista clave={tomos[0].clave} nombre={titulo}>
          Ya está en tu solicitud.
        </EnLista>
      )}
      {error && <Alerta tono="error">{error}</Alerta>}
      {porElegir.length > 0 && (
        <>
          <Boton
            anchoCompleto
            bloqueo={llena ?? (tomo ? undefined : "Elige el tomo.")}
            ocupado={agregando ? "Agregando…" : undefined}
            onClick={() =>
              iniciar(async () => {
                const r = tomo && (await agregar(tomo.clave));
                setError(r?.error);
              })
            }
          >
            Agregar a mi solicitud
          </Boton>
          {llena && <p className="text-sm">{llena}</p>}
        </>
      )}
    </div>
  );
}

const EnLista = ({
  clave,
  nombre,
  children,
}: {
  clave: string;
  nombre: string;
  children: React.ReactNode;
}) => (
  <p className="aparece flex flex-wrap items-center gap-x-2">
    <span className="font-semibold text-success">{children}</span>
    <QuitarLibro clave={clave} nombre={nombre} />
  </p>
);
