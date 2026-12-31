"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Boton } from "@/components/ui/boton";
import { Modal } from "@/components/ui/modal";
import type { Modalidad } from "@/lib/biblioteca";
import { Mostrador, volverAlEscaneo } from "../mostrador";
import { Icono, Libro, type LibroPapeleta } from "./piezas";
import { suena } from "./sonido";

const COMO: Record<Modalidad, [uno: string, varios: string]> = {
  domicilio: ["a domicilio", "a domicilio"],
  sala: ["para usarlo en sala", "para usarlos en sala"],
  fotocopia: ["para fotocopiarlo", "para fotocopiarlos"],
};

const LISTA = new Intl.ListFormat("es");

export function ResumenEntrega({
  folio,
  nombre,
  numero,
  modalidad,
  libros,
  vence,
  credencial,
  perdidos,
}: {
  folio: number;
  nombre: string;
  numero: string;
  modalidad: Modalidad;
  libros: LibroPapeleta[];
  vence: string;
  credencial: boolean;
  /** Números de los apartados que no se encontraron. */
  perdidos: string[];
}) {
  const router = useRouter();
  const modal = useRef<HTMLDialogElement>(null);
  const otro = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (modal.current?.open) return;
    modal.current?.showModal();
    otro.current?.focus();
    suena("bien");
  }, []);
  const varios = libros.length > 1;

  return (
    <Mostrador>
      <Modal
        ref={modal}
        titulo={`Entregado, folio ${folio}`}
        exito
        onClose={() => {
          volverAlEscaneo();
          router.replace("/admin/prestamos/nuevo", { scroll: false });
        }}
        encabezado={
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success text-success-content">
              <Icono nombre="success" />
            </span>
            <h2 className="text-2xl font-bold sm:text-3xl">Entregado</h2>
            <p className="ml-auto text-right text-sm text-base-content/70">
              Folio
              <span className="block font-mono text-lg leading-tight font-medium text-base-content">
                {folio}
              </span>
            </p>
          </div>
        }
        acciones={
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
            <span className="sm:mr-auto">
              <Boton
                variante="contorno"
                bloqueo="Todavía no se puede imprimir el ticket."
                className="max-sm:w-full"
              >
                Imprimir ticket
              </Boton>
            </span>
            <Boton href="/admin/prestamos" variante="contorno">
              Salir
            </Boton>
            <Boton ref={otro} onClick={() => modal.current?.close()}>
              Hacer otro préstamo
            </Boton>
          </div>
        }
      >
        <p className="mt-4 text-lg wrap-anywhere">
          {nombre}{" "}
          {numero && <span className="text-base-content/70">({numero}) </span>}
          se lleva{" "}
          <strong className="font-semibold">
            {libros.length} {varios ? "libros" : "libro"}
          </strong>{" "}
          {COMO[modalidad][varios ? 1 : 0]}. {varios ? "Los" : "Lo"} devuelve{" "}
          <strong className="font-semibold">{vence}</strong>
        </p>
        <ul className="mt-4 space-y-3 border-y border-base-300 py-4">
          {libros.map((l) => (
            <li key={l.numeroUtm}>
              <Libro libro={l} />
            </li>
          ))}
        </ul>
        {perdidos.length > 0 && (
          <p className="mt-4">
            Por revisar, porque no se{" "}
            {perdidos.length === 1 ? "encontró" : "encontraron"}:{" "}
            {LISTA.format(perdidos.map((utm) => `el ${utm}`))}.
          </p>
        )}
        <p className="mt-4 font-semibold">
          {credencial
            ? "Guarda su credencial: se queda en la biblioteca."
            : "Devuélvele su credencial."}
        </p>
      </Modal>
    </Mostrador>
  );
}
