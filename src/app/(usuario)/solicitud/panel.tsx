"use client";

import { useState, useTransition } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Opcion } from "@/components/ui/campo";
import { Tarjeta } from "@/components/ui/tarjeta";
import { MODALIDADES, type Modalidad } from "@/lib/biblioteca";
import { quitar, solicitar } from "./acciones";

const LISTA = new Intl.ListFormat("es");

/** Elegir cómo se los lleva y enviar. Mientras un libro de la lista esté agotado, lo que se ofrece es quitarlo. */
export function Confirmar({
  libros,
  opciones,
  maximo,
  ventana,
  fuera,
}: {
  libros: { clave: string; nombre: string; disponible: boolean }[];
  opciones: { modalidad: Modalidad; texto: string; bloqueo?: string }[];
  maximo: number;
  /** Minutos para recogerlos. */
  ventana: number;
  /** Por qué a esta hora no se puede solicitar. */
  fuera?: string;
}) {
  const [elegida, setElegida] = useState<Modalidad>();
  const [enviando, enviar] = useTransition();
  const [quitando, iniciar] = useTransition();
  const [rechazo, setRechazo] = useState<{ error: string; lista: string }>();
  const lista = libros.map((l) => l.clave).join();
  // Al cambiar la lista, lo que se dijo de la anterior ya no vale.
  const error = rechazo?.lista === lista ? rechazo.error : undefined;

  const uno = libros.length === 1;
  const agotados = libros.filter((l) => !l.disponible);
  const quedan = libros.length - agotados.length;
  const posibles = opciones.filter((o) => !o.bloqueo);
  const puesta =
    posibles.length === 1
      ? posibles[0]
      : posibles.find((o) => o.modalidad === elegida);
  const falta =
    libros.length > maximo
      ? `Puedes llevar ${maximo} como máximo: quita ${libros.length - maximo}.`
      : puesta
        ? undefined
        : posibles.length
          ? `Elige cómo ${uno ? "lo quieres" : "los quieres"}.`
          : "Estos libros no se pueden pedir juntos: quita uno.";

  return (
    <Tarjeta acento="primary" elemento="section" className="p-5">
      <h2 className="font-sans text-lg font-semibold">
        {uno ? "¿Cómo lo quieres?" : "¿Cómo los quieres?"}
      </h2>
      <fieldset className="mt-3 space-y-2">
        <legend className="sr-only">Modalidad</legend>
        {opciones.map((o) => (
          <Opcion
            key={o.modalidad}
            tipo="radio"
            tarjeta
            name="modalidad"
            value={o.modalidad}
            disabled={!!o.bloqueo || enviando}
            checked={o === puesta}
            onChange={() => setElegida(o.modalidad)}
            etiqueta={
              <span className="min-w-0">
                <span className="block font-semibold">
                  {MODALIDADES[o.modalidad]}
                </span>{" "}
                <span className="block text-sm">{o.bloqueo ?? o.texto}</span>
              </span>
            }
          />
        ))}
      </fieldset>
      <p className="mt-4">
        Tendrás <strong className="font-semibold">{ventana} minutos</strong>{" "}
        para {uno ? "recogerlo" : "recogerlos"} en el mostrador con tu
        credencial.
      </p>
      {agotados.length > 0 ? (
        <Alerta tono="error" className="aparece mt-4">
          {error && (
            <strong className="block font-semibold">
              No se apartó ningún libro.
            </strong>
          )}
          <span className="block">
            Alguien se llevó antes el último ejemplar de{" "}
            {LISTA.format(agotados.map((l) => `«${l.nombre}»`))}.
            {quedan === 1
              ? " El otro libro sigue en tu solicitud."
              : quedan > 1
                ? ` Los otros ${quedan} siguen en tu solicitud.`
                : ""}
          </span>
        </Alerta>
      ) : (
        error &&
        !fuera && (
          <Alerta tono="error" className="aparece mt-4">
            {error}
          </Alerta>
        )
      )}
      {agotados.length > 0 ? (
        <Boton
          anchoCompleto
          className="mt-3"
          ocupado={quitando ? "Quitando…" : undefined}
          onClick={() =>
            iniciar(async () => {
              await quitar(agotados.map((l) => l.clave));
            })
          }
        >
          {agotados.length === 1 ? "Quitar ese libro" : "Quitar esos libros"}
        </Boton>
      ) : (
        <>
          {!fuera && (
            <p
              aria-live="polite"
              className={`mt-4 font-semibold ${falta ? "text-warning" : "text-success"}`}
            >
              {falta ?? "Todo listo."}
            </p>
          )}
          <Boton
            anchoCompleto
            className="mt-3"
            bloqueo={fuera ?? falta}
            ocupado={enviando ? "Apartando…" : undefined}
            onClick={() =>
              enviar(async () => {
                const r = puesta && (await solicitar(puesta.modalidad));
                setRechazo(r && { ...r, lista });
              })
            }
          >
            Solicitar {libros.length} {uno ? "libro" : "libros"}
          </Boton>
        </>
      )}
    </Tarjeta>
  );
}
