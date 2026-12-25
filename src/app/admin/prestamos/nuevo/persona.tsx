"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Resaltado } from "@/components/resaltado";
import { Insignia } from "@/components/ui/insignia";
import { Mono } from "@/components/ui/tabla";
import { normalizar } from "@/lib/biblioteca";
import { crearPatron } from "@/lib/resaltado";
import type { PersonaSugerida, Personas } from "@/lib/sugerencias";
import { sugerirPersonas } from "../acciones";
import { Mostrador } from "../mostrador";
import {
  CampoBusqueda,
  Instruccion,
  Sugerencia,
  Sugerencias,
} from "./campo-busqueda";
import {
  Columnas,
  conPersona,
  PapeletaVacia,
  Paso,
  Pasos,
  Resultado,
} from "./piezas";
import { suena } from "./sonido";

type Aviso = { tono: "warning" | "error"; texto: string; detalle: string };

export function PasoPersona({ maximo }: { maximo: number }) {
  const router = useRouter();
  const [aviso, setAviso] = useState<Aviso>();

  function elegir(p: PersonaSugerida) {
    setAviso(undefined);
    suena(p.aviso?.tono === "error" ? "mal" : "bien");
    router.push(conPersona(p.id));
  }

  async function alEnviar(texto: string): Promise<Personas | undefined> {
    setAviso(undefined);
    const r = await sugerirPersonas(texto);
    const unica = r.personas.find((p) => p.id === r.unica);
    if (unica) {
      elegir(unica);
      return;
    }
    suena("mal");
    if (r.libro)
      setAviso({
        tono: "warning",
        texto: "Primero la persona",
        detalle: `${texto} es un libro: ${r.libro}.`,
      });
    else if (r.total) return r;
    else
      setAviso({
        tono: "error",
        texto: `No hay ninguna cuenta con «${texto}»`,
        detalle: "La persona debe registrarse antes de pedir un libro.",
      });
  }

  return (
    <Mostrador>
      <Columnas>
        <Pasos>
          <Paso numero={1} estado="abierto" titulo="¿A quién se le presta?">
            <CampoBusqueda
              etiqueta="Escanea el QR de su credencial, o escribe su matrícula o su nombre"
              icono="qr"
              sugerir={sugerirPersonas}
              alEnviar={alEnviar}
            >
              {(datos, texto, hayQueElegir) => (
                <ListaPersonas
                  datos={datos}
                  texto={texto}
                  hayQueElegir={hayQueElegir}
                  alElegir={elegir}
                />
              )}
            </CampoBusqueda>
            <div aria-live="polite">
              {aviso && <Resultado key={aviso.texto} {...aviso} />}
            </div>
          </Paso>
          <Paso numero={2} estado="pendiente" titulo="¿Qué se lleva?" />
          <Paso numero={3} estado="pendiente" titulo="¿Cómo se lo lleva?" />
        </Pasos>
        <PapeletaVacia maximo={maximo} porque="Falta la persona." />
      </Columnas>
    </Mostrador>
  );
}

function ListaPersonas({
  datos: { personas, total },
  texto,
  hayQueElegir,
  alElegir,
}: {
  datos: Personas;
  texto: string;
  hayQueElegir: boolean;
  alElegir: (p: PersonaSugerida) => void;
}) {
  if (!total)
    return <Instruccion>Nadie coincide con «{texto}» hasta ahora.</Instruccion>;
  const patron = crearPatron({ inicio: texto.split(/\s+/) });
  const nombres = personas.map((p) => normalizar(p.nombre));
  const seRepiten = new Set(nombres).size < nombres.length;
  return (
    <>
      <Instruccion atencion={seRepiten || hayQueElegir}>
        {seRepiten
          ? "Hay personas que se llaman igual: compara la matrícula con la credencial."
          : "Elige a la persona."}
      </Instruccion>
      <Sugerencias>
        {personas.map((p) => (
          <Sugerencia
            key={p.id}
            alElegir={() => alElegir(p)}
            className={(activa) =>
              `flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-base-300 px-4 py-2.5 text-left last:border-b-0 hover:bg-primary/5 ${activa ? "bg-primary/10 shadow-[inset_4px_0_0_var(--color-primary)]" : ""}`
            }
          >
            <span className="min-w-0">
              <span className="block font-semibold wrap-anywhere">
                <Resaltado texto={p.nombre} patron={patron} />
              </span>
              <span className="block text-sm text-base-content/70">
                {p.detalle}
              </span>
              <span className="block text-sm text-base-content/70 wrap-anywhere">
                <Resaltado texto={p.correo} patron={patron} />
              </span>
            </span>
            <span className="flex flex-wrap items-center gap-2">
              {p.aviso && (
                <Insignia color={p.aviso.tono}>{p.aviso.texto}</Insignia>
              )}
              <Mono>
                <Resaltado texto={p.numero} patron={patron} />
              </Mono>
            </span>
          </Sugerencia>
        ))}
      </Sugerencias>
      {total > personas.length && (
        <Instruccion>
          Hay {total} y se ven {personas.length}: escribe más del nombre o la
          matrícula completa.
        </Instruccion>
      )}
    </>
  );
}
