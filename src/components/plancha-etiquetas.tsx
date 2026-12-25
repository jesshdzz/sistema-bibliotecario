"use client";

import {
  createContext,
  type KeyboardEvent,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import { enTiras, losQueSiguen } from "@/lib/biblioteca";
import type { Disponibles } from "@/lib/numeracion";
import { escribirNumero } from "./entrada-numero";
import { RevisionNumero, useRevision } from "./revision-numero";

/** Etiqueta de la plancha: ancho fijo, para que al tomar una no se muevan las demás. */
const ETIQUETA =
  "relative h-7.5 w-14 cursor-pointer font-mono text-[13px] font-medium not-first:border-s not-first:border-dashed not-first:border-base-content/35";

/** La etiqueta más cercana en la fila de arriba o de abajo. */
function vecina(botones: HTMLElement[], actual: Element, abajo: boolean) {
  const a = actual.getBoundingClientRect();
  const distancia = (b: HTMLElement) => {
    const r = b.getBoundingClientRect();
    const alto = abajo ? r.top - a.top : a.top - r.top;
    return alto < 8
      ? Number.POSITIVE_INFINITY
      : alto * 100 + Math.abs(r.left - a.left);
  };
  const mejor = botones.reduce((x, y) => (distancia(y) < distancia(x) ? y : x));
  return Number.isFinite(distancia(mejor)) ? mejor : undefined;
}

const Revisiones = createContext<ReturnType<typeof useRevision>>([]);

export function RevisionUtm({
  nombre,
  fila = 0,
}: {
  nombre: string;
  fila?: number;
}) {
  return (
    <span className="min-h-5">
      <RevisionNumero nombre={nombre} revision={useContext(Revisiones)[fila]} />
    </span>
  );
}

/**
 * Envuelve los campos `numeroUtm` de uno o varios ejemplares. Al entrar en uno, debajo aparece la plancha: la etiqueta
 * nueva y los números libres. Al elegir, la etiqueta pasa al campo y sigue el próximo vacío.
 */
export function ConPlancha({
  disponibles: { siguiente, libres },
  nombres = [],
  ejemplarId,
  children,
}: {
  disponibles: Disponibles;
  /** El que se edita: su propio número no cuenta como ocupado. */
  ejemplarId?: string;
  /** Cómo se llama cada ejemplar: «la copia 2» y, donde no cabe, «copia 2». */
  nombres?: { largo: string; corto: string }[];
  children: React.ReactNode;
}) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const [valores, setValores] = useState<string[]>([]);
  /** El ejemplar que se está numerando; -1, cerrada. */
  const [activo, setActivo] = useState(-1);
  // Lo que se teclea atenúa las que no coinciden; el número que ya traía el campo, no.
  const [tecleado, setTecleado] = useState("");
  const revisiones = useRevision("utm", valores, ejemplarId);

  const campos = () => [
    ...(caja.current?.querySelectorAll<HTMLInputElement>(
      "input[name=numeroUtm]",
    ) ?? []),
  ];
  const leer = () => {
    const v = campos().map((c) => c.value.trim());
    // Con el largo: [] y [""] se unen igual, y un solo ejemplar no abriría la plancha.
    setValores((antes) =>
      antes.length === v.length && antes.join() === v.join() ? antes : v,
    );
  };
  // Los valores viven en los campos: también cambian al agregar o quitar filas, y al reiniciar el formulario.
  useEffect(leer);
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo lee los campos
  useEffect(() => {
    const form = caja.current?.closest("form");
    const alReiniciar = () => {
      setActivo(-1);
      // El evento llega antes de que se vacíen los campos.
      setTimeout(leer);
    };
    form?.addEventListener("reset", alReiniciar);
    return () => form?.removeEventListener("reset", alReiniciar);
  }, []);

  const abierta = activo >= 0 && activo < valores.length;
  useEffect(() => {
    if (abierta)
      document.getElementById(id)?.scrollIntoView({ block: "nearest" });
  }, [abierta, id]);
  // Con muchas filas la plancha queda fija abajo y taparía la que se numera, con su mensaje.
  const muchos = valores.length > 4;
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo lee los campos
  useEffect(() => {
    if (abierta && muchos)
      campos()[activo].closest("label")?.scrollIntoView({ block: "nearest" });
  }, [abierta, muchos, activo]);

  /** Al próximo vacío; si ya no hay, cierra y deja el foco en `i`. */
  const seguir = (i: number) => {
    const c = campos();
    const vacio = c.findIndex((x) => !x.value);
    c[vacio < 0 ? i : vacio]?.focus({ preventScroll: vacio < 0 });
    if (vacio < 0) setActivo(-1);
  };
  const elegir = (numero: string, desde: Element) => {
    escribirNumero(campos()[activo], numero, desde);
    seguir(activo);
  };
  const ponerTodas = (desde: Element) => {
    const vacios = campos().filter((c) => !c.value);
    const numeros = losQueSiguen(siguiente, vacios.length, valores);
    for (const [i, c] of vacios.entries()) escribirNumero(c, numeros[i], desde);
    seguir(valores.length - 1);
  };

  const alPresionar = (e: KeyboardEvent) => {
    const campo = campos().indexOf(e.target as HTMLInputElement);
    const plancha = document.getElementById(id);
    if (e.key === "Escape" && abierta) {
      e.preventDefault();
      if (campo < 0) campos()[activo]?.focus();
      setActivo(-1);
    } else if (campo >= 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        flushSync(() => setActivo(campo));
        document
          .querySelector<HTMLElement>(`[id="${id}"] [data-numero]`)
          ?.focus();
      } else if (e.key === "Enter" && abierta && valores[campo]) {
        // También es la tecla que manda un lector de códigos: pasa al siguiente ejemplar en vez de enviar.
        e.preventDefault();
        seguir(campo);
      }
    } else if (
      e.key.startsWith("Arrow") &&
      plancha?.contains(e.target as Node)
    ) {
      e.preventDefault();
      const botones = [
        ...plancha.querySelectorAll<HTMLElement>("[data-numero]"),
      ];
      const i = botones.indexOf(e.target as HTMLElement);
      const destino =
        e.key === "ArrowRight"
          ? botones[i + 1]
          : e.key === "ArrowLeft"
            ? botones[i - 1]
            : vecina(botones, e.target as Element, e.key === "ArrowDown");
      destino?.focus();
    }
  };

  const [nueva, ...detras] = losQueSiguen(siguiente, 3, valores);
  const vacios = valores.filter((v) => !v).length;
  const porPoner = losQueSiguen(siguiente, vacios, valores);
  const nombre = nombres[activo]?.largo;
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: atiende los eventos de los campos que envuelve
    <div
      ref={caja}
      className="basis-full [&_label]:scroll-mb-[calc(45vh+6rem)]"
      onInput={(e) => {
        leer();
        // Lo que pone la plancha no es tecleado.
        if (
          e.nativeEvent.isTrusted &&
          campos().includes(e.target as HTMLInputElement)
        )
          setTecleado((e.target as HTMLInputElement).value);
      }}
      onFocus={(e) => {
        const i = campos().indexOf(e.target as HTMLInputElement);
        if (i >= 0) {
          setActivo(i);
          setTecleado("");
        } else if (e.target.matches("input, select")) setActivo(-1);
      }}
      onKeyDown={alPresionar}
    >
      <Revisiones value={revisiones}>{children}</Revisiones>
      {abierta && (
        <section
          id={id}
          aria-label="Etiquetas disponibles"
          className={`aparece mt-4 grid rounded-box border border-base-300 bg-base-200 text-sm sm:grid-cols-[10.5rem_1fr] ${
            // Con muchas filas quedaría lejos de la que se numera.
            muchos
              ? "sticky bottom-3 z-10 max-h-[45vh] overflow-y-auto shadow-lg"
              : ""
          }`}
        >
          <div className="border-base-300 p-4 max-sm:border-b sm:border-e">
            <h3 className="mb-3 text-[15px] font-semibold">Etiqueta nueva</h3>
            <button
              type="button"
              data-numero
              onClick={(e) => elegir(nueva, e.currentTarget)}
              className="relative block w-full cursor-pointer rounded-selector border border-t-[6px] border-base-content/25 border-t-primary bg-base-100 py-3.5 text-center font-mono text-2xl leading-none font-bold hover:bg-base-300"
            >
              {nueva}
            </button>
            <div aria-hidden="true" className="font-mono text-[13px]">
              {detras.map((n, i) => (
                <p
                  key={n}
                  className={`grid h-6 place-items-center rounded-b-selector border border-t-0 border-base-content/20 bg-base-100 ${i ? "mx-4 text-base-content/60" : "mx-2 text-base-content/70"}`}
                >
                  {n}
                </p>
              ))}
            </div>
            {vacios > 1 && (
              <button
                type="button"
                className="link mt-4 text-start leading-snug font-semibold text-primary"
                onClick={(e) => ponerTodas(e.currentTarget)}
              >
                Poner {porPoner[0]} a {porPoner.at(-1)} en los {vacios}{" "}
                {vacios < valores.length ? "que faltan" : "ejemplares"}
              </button>
            )}
            <p className="mt-4 text-base-content/70">
              Si el libro ya tiene etiqueta, escribe su número en el campo.
            </p>
          </div>
          <div className="p-4">
            <h3 className="mb-3 text-[15px] font-semibold">
              {libres.length === 0
                ? "No hay números libres"
                : `Números libres${nombre ? ` para ${nombre}` : ""}`}
            </h3>
            <div className="flex flex-wrap gap-1.5 max-sm:max-h-72 max-sm:overflow-y-auto">
              {enTiras(libres).map((tira) => (
                <div
                  key={tira[0].numero}
                  className={`flex flex-wrap rounded-selector border border-t-[3px] border-base-content/25 bg-base-100 ${tira.length > 1 ? "border-t-secondary" : "border-t-base-content/40"}`}
                >
                  {tira.map(({ numero, deBaja }) => {
                    const n = String(numero);
                    const de = valores.indexOf(n);
                    if (de >= 0)
                      return (
                        <button
                          key={n}
                          type="button"
                          tabIndex={-1}
                          aria-label={`Devolver ${n}, puesta en ${nombres[de]?.largo ?? "el ejemplar"}`}
                          className={`${ETIQUETA} bg-base-200 font-sans text-xs font-normal text-base-content/70`}
                          onClick={() => {
                            const campo = campos()[de];
                            escribirNumero(campo, "");
                            campo.focus();
                          }}
                        >
                          {nombres[de]?.corto ?? "puesta"}
                        </button>
                      );
                    return (
                      <button
                        key={n}
                        type="button"
                        data-numero
                        tabIndex={-1}
                        aria-label={deBaja ? `${n}, de una baja` : undefined}
                        className={`${ETIQUETA} hover:bg-neutral hover:text-neutral-content ${n.startsWith(tecleado) ? "" : "text-base-content/45"}`}
                        onClick={(e) => elegir(n, e.currentTarget)}
                      >
                        {n}
                        {deBaja && (
                          <span className="absolute inset-e-1 top-1 size-1.5 rounded-full bg-warning" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
            {libres.some((x) => x.deBaja) && (
              <p className="mt-3 flex items-center gap-2 text-base-content/70">
                <span className="size-1.5 rounded-full bg-warning" />
                Fue de un ejemplar dado de baja.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
