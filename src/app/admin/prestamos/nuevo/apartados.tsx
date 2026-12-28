"use client";

import { EtiquetaLomo } from "@/components/etiqueta-lomo";
import { Boton } from "@/components/ui/boton";
import { Opcion } from "@/components/ui/campo";
import { Mono } from "@/components/ui/tabla";
import { volverAlEscaneo } from "../mostrador";
import { Icono, type LibroPapeleta } from "./piezas";

export type Salida = "no_lleva" | "no_encontrado";
export type LibroApartado = LibroPapeleta & {
  id: string;
  entregado?: string;
};

export function ListaApartados({
  libros,
  salidas,
  alSalir,
  alQuitar,
}: {
  libros: LibroApartado[];
  salidas: Record<string, Salida | undefined>;
  alSalir: (id: string, salida?: Salida) => void;
  alQuitar: (utm: string) => void;
}) {
  return (
    <section className="tarjeta mt-4 p-4">
      <h3 id="apartados" className="mb-3 font-semibold">
        Lo que apartó
      </h3>
      <ul aria-labelledby="apartados" className="space-y-4">
        {libros.map((l) => (
          <Apartado
            key={l.id}
            libro={l}
            salida={salidas[l.id]}
            alSalir={(s) => alSalir(l.id, s)}
            alQuitar={alQuitar}
          />
        ))}
      </ul>
    </section>
  );
}

function Apartado({
  libro: l,
  salida,
  alSalir,
  alQuitar,
}: {
  libro: LibroApartado;
  salida?: Salida;
  alSalir: (salida?: Salida) => void;
  alQuitar: (utm: string) => void;
}) {
  const { entregado } = l;
  const otro = entregado !== undefined && entregado !== l.numeroUtm;
  const fuera = !entregado && salida;
  const decir = (s?: Salida) => () => {
    volverAlEscaneo();
    alSalir(s);
  };
  return (
    <li className="flex gap-3">
      {l.signatura && <EtiquetaLomo signatura={l.signatura} />}
      <div className="min-w-0 flex-1">
        <p
          className={`font-semibold leading-snug wrap-anywhere ${fuera ? "text-base-content/70 line-through" : ""}`}
        >
          {l.titulo}
        </p>
        <p className="text-sm text-base-content/70 wrap-anywhere">
          {l.autor && `${l.autor}, `}
          {otro && "se apartó el "}
          <Mono>{l.numeroUtm}</Mono>
        </p>
        {entregado ? (
          <div className="aparece">
            <p className="flex flex-wrap items-center gap-x-1.5 font-semibold text-success">
              <Icono nombre="success" className="size-4" />
              {otro ? (
                <span>
                  Se lleva el <Mono>{entregado}</Mono>
                </span>
              ) : (
                "Escaneado"
              )}
              <Boton
                variante="texto"
                color="error"
                tamano="xs"
                aria-label={`Quitar el ${entregado}`}
                onClick={() => alQuitar(entregado)}
              >
                Quitar
              </Boton>
            </p>
            {otro && (
              <Opcion
                tipo="checkbox"
                checked={salida === "no_encontrado"}
                onChange={(e) =>
                  alSalir(e.target.checked ? "no_encontrado" : undefined)
                }
                etiqueta={`El ${l.numeroUtm} no se encontró`}
              />
            )}
          </div>
        ) : salida ? (
          <p className="aparece flex flex-wrap items-center gap-x-1">
            <span
              className={
                salida === "no_encontrado" ? "font-semibold text-warning" : ""
              }
            >
              {salida === "no_encontrado"
                ? "No se encontró: queda por revisar."
                : "No lo lleva: queda libre."}
            </span>
            <Boton variante="texto" tamano="xs" onClick={decir()}>
              Deshacer
            </Boton>
          </p>
        ) : (
          <div className="mt-2 flex flex-wrap gap-2">
            <Boton
              variante="contorno"
              color="neutral"
              tamano="xs"
              onClick={decir("no_lleva")}
            >
              No lo lleva
            </Boton>
            <Boton
              variante="contorno"
              color="neutral"
              tamano="xs"
              onClick={decir("no_encontrado")}
            >
              No se encontró
            </Boton>
          </div>
        )}
      </div>
    </li>
  );
}
