"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
} from "@/components/formulario-accion";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Entrada } from "@/components/ui/campo";
import { Modal } from "@/components/ui/modal";
import { Seccion } from "@/components/ui/pagina";
import { Tabla } from "@/components/ui/tabla";
import { Tarjeta, Vacio } from "@/components/ui/tarjeta";
import { dias } from "@/lib/biblioteca";
import type { GrupoNoHabil } from "@/lib/configuracion";
import { agregarNoHabiles, quitarNoHabiles } from "../acciones";

/** `texto`: el rango ya escrito; la función que lo arma vive en el servidor. */
type Grupo = GrupoNoHabil & { texto: string };

export function PanelNoHabiles({
  proximos,
  anteriores,
}: {
  proximos: Grupo[];
  anteriores: Grupo[];
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const aviso = useRef<HTMLDivElement>(null);
  const [elegido, setElegido] = useState<Grupo>();
  // Solo se ve el mensaje de lo último que se hizo: agregar o quitar.
  const [ultima, setUltima] = useState<"agregar" | "quitar">();
  const [quitado, quitar, quitando] = useActionState(
    async (estado: EstadoAccion, f: FormData) => {
      const r = await quitarNoHabiles(estado, f);
      modal.current?.close();
      setUltima("quitar");
      return r;
    },
    undefined,
  );
  const error = quitado?.errores?.form;

  useEffect(() => {
    if (quitado) aviso.current?.focus();
  }, [quitado]);

  const tabla = (grupos: Grupo[]) => (
    <Tabla columnas={["Fechas", "Motivo", "Acciones"]}>
      {grupos.map((g) => (
        <tr key={g.del}>
          <td>{g.texto}</td>
          <td className="wrap-break-word">{g.motivo}</td>
          <td>
            <Boton
              variante="texto"
              color="error"
              tamano="xs"
              className="-ml-2"
              onClick={() => {
                setElegido(g);
                modal.current?.showModal();
              }}
            >
              Quitar
              <span className="sr-only">
                {g.motivo}: {g.texto}
              </span>
            </Boton>
          </td>
        </tr>
      ))}
    </Tabla>
  );

  return (
    <>
      <Seccion titulo="Agregar">
        <Tarjeta>
          <FormularioAccion
            accion={async (estado, f) => {
              const r = await agregarNoHabiles(estado, f);
              setUltima("agregar");
              return r;
            }}
            ocultarMensaje={ultima === "quitar"}
            className="flex flex-col gap-x-4 p-4 sm:flex-row sm:flex-wrap sm:items-start"
          >
            <CampoAccion nombre="del" etiqueta="Del" obligatorio>
              <Entrada
                type="date"
                name="del"
                required
                className="w-full sm:w-44"
              />
            </CampoAccion>
            <CampoAccion nombre="al" etiqueta="Al">
              <Entrada type="date" name="al" className="w-full sm:w-44" />
            </CampoAccion>
            <div className="min-w-56 flex-1">
              <CampoAccion nombre="motivo" etiqueta="Motivo" obligatorio>
                <Entrada name="motivo" required maxLength={120} />
              </CampoAccion>
            </div>
            <div className="mt-2 sm:mt-10">
              <BotonEnviar>Agregar</BotonEnviar>
            </div>
          </FormularioAccion>
        </Tarjeta>
        <p className="mt-3 text-sm text-base-content/70">
          Para un solo día, deja «Al» vacío. Para corregir un rango, quítalo y
          vuelve a capturarlo.
        </p>
      </Seccion>
      <Seccion titulo="Próximos">
        {ultima === "quitar" && quitado && (
          <div ref={aviso} tabIndex={-1} className="aparece mb-4">
            <Alerta tono={error ? "error" : "success"}>
              {error ?? quitado.mensaje}
            </Alerta>
          </div>
        )}
        {proximos.length === 0 ? (
          <Vacio>No hay días no hábiles próximos.</Vacio>
        ) : (
          tabla(proximos)
        )}
      </Seccion>
      {anteriores.length > 0 && (
        <details className="despliega">
          <summary className="w-fit cursor-pointer py-3 text-sm font-semibold">
            Anteriores
          </summary>
          {tabla(anteriores)}
        </details>
      )}
      <Modal
        ref={modal}
        titulo={`¿Quitar ${dias(elegido?.dias ?? 0)}?`}
        acciones={
          <>
            <Boton variante="texto" onClick={() => modal.current?.close()}>
              Cancelar
            </Boton>
            <form action={quitar}>
              <input type="hidden" name="del" value={elegido?.del ?? ""} />
              <input type="hidden" name="al" value={elegido?.al ?? ""} />
              <Boton type="submit" color="error" disabled={quitando}>
                Quitar {dias(elegido?.dias ?? 0)}
              </Boton>
            </form>
          </>
        }
      >
        {elegido?.texto}: {elegido?.motivo}.
      </Modal>
    </>
  );
}
