"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import { escribirNumero } from "@/components/entrada-numero";
import { BotonEnviar, FormularioAccion } from "@/components/formulario-accion";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Modal } from "@/components/ui/modal";
import { Seccion } from "@/components/ui/pagina";
import { Tabla } from "@/components/ui/tabla";
import { Tarjeta, Vacio } from "@/components/ui/tarjeta";
import { dias, type TipoNoHabil } from "@/lib/biblioteca";
import { sumarMeses, textoRango } from "@/lib/calendario";
import type { GrupoNoHabil } from "@/lib/configuracion";
import {
  agregarNoHabiles,
  editarNoHabiles,
  quitarNoHabiles,
} from "../acciones";
import { Calendario } from "./calendario";
import { CamposNoHabil, EtiquetaTipo } from "./campos";

const VACIO = { del: "", al: "", tipo: "otro" as TipoNoHabil };
const enfocar = (b: HTMLButtonElement | null) => b?.focus();

export function PanelNoHabiles({
  grupos,
  hoy,
}: {
  grupos: GrupoNoHabil[];
  hoy: string;
}) {
  const campos = useRef<HTMLDivElement>(null);
  const modal = useRef<HTMLDialogElement>(null);
  const alerta = useRef<HTMLDivElement>(null);
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [rango, setRango] = useState(VACIO);
  const [altas, setAltas] = useState(0);
  const [apertura, setApertura] = useState(0);
  const [elegido, setElegido] = useState<GrupoNoHabil>();
  const [confirmando, setConfirmando] = useState(false);
  const [quitando, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{
    texto: string;
    tono: "success" | "error";
    foco?: boolean;
  }>();

  useEffect(() => {
    if (apertura) modal.current?.showModal();
  }, [apertura]);
  useEffect(() => {
    if (aviso?.foco) alerta.current?.focus();
  }, [aviso]);

  const abrir = (grupo: GrupoNoHabil) => {
    setElegido(grupo);
    setConfirmando(false);
    setApertura((n) => n + 1);
  };
  const cerrar = (r: EstadoAccion) => {
    modal.current?.close();
    const error = r?.errores?.form;
    setAviso({
      texto: error ?? r?.mensaje ?? "",
      tono: error ? "error" : "success",
      foco: true,
    });
  };

  const agregar = async (estado: EstadoAccion, f: FormData) => {
    const r = await agregarNoHabiles(estado, f);
    if (r?.mensaje) {
      setAltas((n) => n + 1);
      setRango(VACIO);
      setAviso({ texto: r.mensaje, tono: "success" });
    }
    return r;
  };
  const editar = async (estado: EstadoAccion, f: FormData) => {
    const r = await editarNoHabiles(estado, f);
    if (r?.mensaje) cerrar(r);
    return r;
  };
  const quitar = () =>
    iniciar(async () => {
      const f = new FormData();
      f.set("del", elegido?.del ?? "");
      f.set("al", elegido?.al ?? "");
      cerrar(await quitarNoHabiles(undefined, f));
    });

  const alCambiar = (campo: HTMLInputElement) => {
    const f = new FormData(campo.form ?? undefined);
    setRango({
      del: String(f.get("del")),
      al: String(f.get("al")),
      tipo: f.get("tipo") as TipoNoHabil,
    });
    setAviso(undefined);
    const escrito = campo.value.slice(0, 7);
    if (campo.type !== "date" || escrito < "2000" || escrito > "2100-12")
      return;
    const dosMeses = window.matchMedia("(min-width: 48rem)").matches;
    if (escrito !== mes && !(dosMeses && escrito === sumarMeses(mes, 1)))
      setMes(escrito);
  };
  const alMarcar = (del: string, al: string) => {
    for (const [nombre, valor] of Object.entries({ del, al })) {
      const campo = campos.current?.querySelector<HTMLInputElement>(
        `[name="${nombre}"]`,
      );
      if (campo) escribirNumero(campo, valor);
    }
    setMes(mes);
  };

  const tabla = (lista: GrupoNoHabil[]) => (
    <Tabla columnas={["Fechas", "Tipo", "Motivo", "Acciones"]}>
      {lista.map((g) => (
        <tr key={g.del}>
          <td>{textoRango(g.del, g.al)}</td>
          <td className="whitespace-nowrap">
            <EtiquetaTipo tipo={g.tipo} />
          </td>
          <td className="wrap-break-word">{g.motivo}</td>
          <td>
            <Boton
              variante="contorno"
              tamano="xs"
              aria-label={`Editar ${g.motivo}: ${textoRango(g.del, g.al)}`}
              onClick={() => abrir(g)}
            >
              Editar
            </Boton>
          </td>
        </tr>
      ))}
    </Tabla>
  );
  const proximos = grupos.filter((g) => g.al >= hoy);
  const anteriores = grupos.filter((g) => g.al < hoy).reverse();
  const cuantos = dias(elegido?.dias ?? 0);

  return (
    <>
      <Seccion titulo="Calendario">
        <Tarjeta className="p-4 sm:p-6">
          <p className="text-sm text-base-content/70">
            <span className="pointer-coarse:hidden">
              Mantén pulsado el mouse del primer día al último, o haz clic en
              cada uno. Para editar o quitar, haz clic en un día marcado.
            </span>
            <span className="hidden pointer-coarse:inline">
              Toca el primer día y luego el último. Para editar o quitar, toca
              un día marcado.
            </span>{" "}
            Para un solo día, deja «Al» vacío.
          </p>
          <FormularioAccion accion={agregar} ocultarMensaje>
            <div ref={campos}>
              <CamposNoHabil
                key={altas}
                hoy={hoy}
                alCambiar={alCambiar}
                // Ancho de «Guardando…»: que al guardar no se muevan los campos.
                accion={<BotonEnviar className="min-w-36">Agregar</BotonEnviar>}
              >
                <Calendario
                  grupos={grupos}
                  rango={rango}
                  mes={mes}
                  hoy={hoy}
                  alPasarMes={(pasos) => setMes((m) => sumarMeses(m, pasos))}
                  alMarcar={alMarcar}
                  alElegir={abrir}
                />
              </CamposNoHabil>
            </div>
          </FormularioAccion>
        </Tarjeta>
        {aviso && (
          <div ref={alerta} tabIndex={-1} className="aparece mt-4">
            <Alerta tono={aviso.tono}>{aviso.texto}</Alerta>
          </div>
        )}
      </Seccion>
      <Seccion titulo="Próximos">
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
        titulo={confirmando ? `¿Quitar ${cuantos}?` : "Editar días no hábiles"}
        acciones={
          confirmando && (
            <>
              <Boton
                ref={enfocar}
                variante="texto"
                onClick={() => setConfirmando(false)}
              >
                Volver
              </Boton>
              <Boton
                color="error"
                ocupado={quitando ? "Quitando…" : undefined}
                onClick={quitar}
              >
                Quitar {cuantos}
              </Boton>
            </>
          )
        }
      >
        {elegido && (
          <>
            {confirmando && (
              <p>
                {textoRango(elegido.del, elegido.al)}: {elegido.motivo}.
              </p>
            )}
            {/* Se oculta, no se desmonta: al volver sigue lo escrito. */}
            <div hidden={confirmando}>
              <FormularioAccion key={apertura} accion={editar} ocultarMensaje>
                <input type="hidden" name="originalDel" value={elegido.del} />
                <input type="hidden" name="originalAl" value={elegido.al} />
                <CamposNoHabil inicial={elegido} hoy={hoy} />
                <div className="mt-6 flex flex-wrap justify-end gap-2">
                  <Boton
                    variante="texto"
                    color="error"
                    className="mr-auto"
                    onClick={() => setConfirmando(true)}
                  >
                    Quitar
                  </Boton>
                  <Boton
                    variante="texto"
                    onClick={() => modal.current?.close()}
                  >
                    Cancelar
                  </Boton>
                  <BotonEnviar>Guardar cambios</BotonEnviar>
                </div>
              </FormularioAccion>
            </div>
          </>
        )}
      </Modal>
    </>
  );
}
