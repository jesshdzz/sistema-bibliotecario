"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Resaltado } from "@/components/resaltado";
import { Insignia } from "@/components/ui/insignia";
import { Mono } from "@/components/ui/tabla";
import { laHora, normalizar } from "@/lib/biblioteca";
import { crearPatron } from "@/lib/resaltado";
import type { Personas } from "@/lib/sugerencias";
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
  type Tono,
} from "./piezas";
import { suena } from "./sonido";

type Aviso = { tono: Tono; texto: string; detalle: string };

export function PasoPersona({
  maximo,
  porRecoger,
  hecho,
}: {
  maximo: number;
  porRecoger: { folio: number; usuarioId: string; nombre: string }[];
  /** Lo que acaba de pasar: una solicitud cancelada. */
  hecho?: Aviso;
}) {
  const router = useRouter();
  const [ultimo, setAviso] = useState<Aviso | null>();
  const aviso = ultimo === undefined ? hecho : ultimo;

  function elegir(id: string, tono?: "error" | "warning" | "info") {
    setAviso(null);
    suena(tono === "error" ? "mal" : "bien");
    router.push(conPersona(id));
  }

  async function alEnviar(texto: string): Promise<Personas | undefined> {
    setAviso(null);
    const r = await sugerirPersonas(texto);
    if (r.unica) {
      elegir(r.unica, r.personas.find((p) => p.id === r.unica)?.aviso?.tono);
      return;
    }
    suena("mal");
    if (r.cancelada)
      setAviso({
        tono: "warning",
        texto: `La solicitud ${texto} ya no está por recoger`,
        detalle: "Busca a la persona para hacerle un préstamo directo.",
      });
    else if (r.libro)
      setAviso({
        tono: "warning",
        texto: "Primero la persona",
        detalle: `${texto} es un libro: ${r.libro}.`,
      });
    else if (r.total) return r;
    else
      setAviso({
        tono: "error",
        texto: `No hay ninguna cuenta ni solicitud con «${texto}»`,
        detalle: "La persona debe registrarse antes de pedir un libro.",
      });
  }

  return (
    <Mostrador>
      <Columnas>
        <Pasos>
          <Paso numero={1} estado="abierto" titulo="¿A quién se le presta?">
            <CampoBusqueda
              etiqueta="Escanea el QR de su credencial, o escribe su matrícula, su nombre o el folio de su solicitud"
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
            {porRecoger.length > 0 && (
              <p className="mt-3 text-sm text-base-content/70">
                Por recoger:{" "}
                {porRecoger.map((s, i) => (
                  <span key={s.folio}>
                    {i > 0 && "; "}
                    <Link href={conPersona(s.usuarioId)} className="link">
                      {s.folio}, {s.nombre}
                    </Link>
                  </span>
                ))}
              </p>
            )}
          </Paso>
          <Paso numero={2} estado="pendiente" titulo="¿Qué se lleva?" />
          <Paso numero={3} estado="pendiente" titulo="¿Cómo se lo lleva?" />
        </Pasos>
        <PapeletaVacia maximo={maximo} porque="Falta la persona." />
      </Columnas>
    </Mostrador>
  );
}

const claseRenglon = (activa: boolean) =>
  `flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-base-300 px-4 py-2.5 text-left last:border-b-0 hover:bg-primary/5 ${activa ? "bg-primary/10 shadow-[inset_4px_0_0_var(--color-primary)]" : ""}`;

function ListaPersonas({
  datos: { personas, solicitudes, total },
  texto,
  hayQueElegir,
  alElegir,
}: {
  datos: Personas;
  texto: string;
  hayQueElegir: boolean;
  alElegir: (id: string, tono?: "error" | "warning" | "info") => void;
}) {
  if (!total)
    return <Instruccion>Nadie coincide con «{texto}» hasta ahora.</Instruccion>;
  const patron = crearPatron({ inicio: texto.split(/\s+/) });
  const nombres = personas.map((p) => normalizar(p.nombre));
  const seRepiten = new Set(nombres).size < nombres.length;
  return (
    <>
      <Instruccion atencion={seRepiten || hayQueElegir}>
        {solicitudes.length && personas.length
          ? `«${texto}» es un folio y también está en los datos de una persona: elige cuál.`
          : solicitudes.length
            ? "Elige la solicitud."
            : seRepiten
              ? "Hay personas que se llaman igual: compara la matrícula con la credencial."
              : "Elige a la persona."}
      </Instruccion>
      <Sugerencias>
        {solicitudes.map((s) => (
          <Sugerencia
            key={s.folio}
            alElegir={() => alElegir(s.usuarioId)}
            className={claseRenglon}
          >
            <span className="min-w-0">
              <span className="block font-semibold wrap-anywhere">
                Solicitud {s.folio}, de {s.nombre}
              </span>
              <span className="block text-sm text-base-content/70">
                {s.libros === 1 ? "1 libro" : `${s.libros} libros`}, se recoge
                hasta {laHora(s.limiteRecogida)}
              </span>
            </span>
            <Insignia color="info">Por recoger</Insignia>
          </Sugerencia>
        ))}
        {personas.map((p) => (
          <Sugerencia
            key={p.id}
            alElegir={() => alElegir(p.id, p.aviso?.tono)}
            className={claseRenglon}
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
      {total > personas.length + solicitudes.length && (
        <Instruccion>
          Hay {total} y se ven {personas.length + solicitudes.length}: escribe
          más del nombre o la matrícula completa.
        </Instruccion>
      )}
    </>
  );
}
