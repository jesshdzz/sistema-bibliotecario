"use client";

import { useRef, useState, useTransition } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Modal } from "@/components/ui/modal";
import { cancelar } from "../solicitud/acciones";

/** Antes de cancelar se dice qué pasa con los libros y que cuenta en el tope del día. */
export function CancelarSolicitud({
  prestamoId,
  folio,
  uno,
  llevas,
  tope,
  cuando,
}: {
  prestamoId: string;
  folio: number;
  /** Es un solo libro. */
  uno: boolean;
  /** Las que hoy ya canceló o no recogió. */
  llevas: number;
  tope: number;
  /** Cuándo podrá volver a solicitar si llega al tope. */
  cuando?: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [cancelando, iniciar] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <Boton
        variante="contorno"
        color="error"
        className="mt-5 max-sm:w-full"
        onClick={() => modal.current?.showModal()}
      >
        Cancelar solicitud
      </Boton>
      <Modal
        ref={modal}
        titulo={`¿Cancelar la solicitud ${folio}?`}
        acciones={
          <>
            <Boton variante="texto" onClick={() => modal.current?.close()}>
              Conservarla
            </Boton>
            <Boton
              color="error"
              ocupado={cancelando ? "Cancelando…" : undefined}
              onClick={() =>
                iniciar(async () => {
                  const r = await cancelar(prestamoId);
                  setError(r?.error);
                })
              }
            >
              Cancelar solicitud
            </Boton>
          </>
        }
      >
        <p>
          {uno ? "El libro quedará libre" : "Los libros quedarán libres"} para
          otras personas.
        </p>
        <p className="mt-2">
          {tope === 1
            ? "Solo puedes cancelar o no recoger una solicitud al día."
            : `Contará como una de las ${tope} solicitudes que puedes cancelar o no recoger en un día. ${llevas === 0 ? "Hoy no llevas ninguna." : `Hoy llevas ${llevas}.`}`}
          {llevas + 1 >= tope && (
            <strong className="font-semibold">
              {" "}
              Con esta, ya no podrás solicitar en línea{" "}
              {cuando ? `hasta ${cuando}` : "hoy"}.
            </strong>
          )}
        </p>
        {error && (
          <Alerta tono="error" className="aparece mt-3">
            {error}
          </Alerta>
        )}
      </Modal>
    </>
  );
}
