"use client";

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Campo, Entrada } from "@/components/ui/campo";
import { Cargando } from "@/components/ui/cargando";
import { volverAlEscaneo } from "../mostrador";
import { Icono } from "./piezas";

const Lista = createContext<{
  id?: string;
  activa?: string;
  cerrar: () => void;
}>({
  cerrar: () => {},
});

export const Sugerencias = ({ children }: { children: React.ReactNode }) => (
  <div role="listbox" id={useContext(Lista).id} aria-label="Sugerencias">
    {children}
  </div>
);

export function Sugerencia({
  className,
  bloqueada = false,
  alElegir,
  children,
}: {
  className: (activa: boolean) => string;
  bloqueada?: boolean;
  alElegir: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  const { activa, cerrar } = useContext(Lista);
  return (
    <button
      type="button"
      role="option"
      id={id}
      tabIndex={-1}
      aria-selected={activa === id}
      aria-disabled={bloqueada || undefined}
      // El cursor no sale del campo.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        if (bloqueada) return;
        cerrar();
        alElegir();
      }}
      className={className(activa === id)}
    >
      {children}
    </button>
  );
}

/**
 * Campo para el lector y para escribir. Lo que termina en Enter va a `alEnviar`, y el campo se vacía al
 * momento para el siguiente escaneo; lo que se escribe despacio muestra sugerencias, que se recorren con las
 * flechas. Va dentro de un `Mostrador`.
 */
export function CampoBusqueda<T>({
  etiqueta,
  icono,
  sugerir,
  alEnviar,
  children,
}: {
  etiqueta: string;
  icono: "qr" | "barras";
  sugerir: (texto: string) => Promise<T>;
  alEnviar: (texto: string) => Promise<T | undefined>;
  children: (datos: T, texto: string, hayQueElegir: boolean) => React.ReactNode;
}) {
  const lista = useId();
  const campo = useRef<HTMLInputElement>(null);
  const opciones = useRef<HTMLDivElement>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pedido = useRef(0);
  const [visto, setVisto] = useState<{
    texto: string;
    datos: T;
    hayQueElegir: boolean;
  }>();
  const [activa, setActiva] = useState<string>();
  const [estado, setEstado] = useState<"buscando" | "fallo">();

  useEffect(() => () => clearTimeout(espera.current), []);

  function nuevoPedido() {
    clearTimeout(espera.current);
    setActiva(undefined);
    setEstado(undefined);
    return ++pedido.current;
  }

  function cerrar() {
    nuevoPedido();
    setVisto(undefined);
    if (campo.current) campo.current.value = "";
    volverAlEscaneo();
  }

  function alEscribir(texto: string) {
    const este = nuevoPedido();
    if (texto.length < 2) return setVisto(undefined);
    // Un lector termina antes: sus códigos no llegan a pedir sugerencias.
    espera.current = setTimeout(async () => {
      const datos = await sugerir(texto).catch(() => undefined);
      if (este === pedido.current)
        setVisto(datos && { texto, datos, hayQueElegir: false });
    }, 200);
  }

  async function enviar(texto: string) {
    cerrar();
    if (!texto) return;
    const este = pedido.current;
    setEstado("buscando");
    const vigente = () => este === pedido.current;
    try {
      const datos = await alEnviar(texto);
      if (!vigente()) return;
      setEstado(undefined);
      if (!datos) return;
      setVisto({ texto, datos, hayQueElegir: true });
    } catch {
      if (!vigente()) return;
      setEstado("fallo");
    }
    if (campo.current) campo.current.value = texto;
  }

  function mover(paso: 1 | -1) {
    const ids = [
      ...(opciones.current?.querySelectorAll(
        "[role=option]:not([aria-disabled])",
      ) ?? []),
    ].map((o) => o.id);
    if (!ids.length) return;
    const actual = activa ? ids.indexOf(activa) : paso === 1 ? -1 : 0;
    const siguiente = ids[(actual + paso + ids.length) % ids.length];
    setActiva(siguiente);
    document.getElementById(siguiente)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div>
      <Campo etiqueta={etiqueta}>
        <span className="relative block">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 z-1 grid place-items-center text-base-content/70">
            <Icono nombre={icono} />
          </span>
          <Entrada
            ref={campo}
            form=""
            tamano="lg"
            className="w-full pl-12"
            data-escaneo
            autoFocus
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={!!visto}
            aria-controls={lista}
            aria-activedescendant={activa}
            onChange={(e) => alEscribir(e.target.value.trim())}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                mover(e.key === "ArrowDown" ? 1 : -1);
              } else if (e.key === "Escape" && visto) {
                e.preventDefault();
                cerrar();
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (activa) document.getElementById(activa)?.click();
                else enviar(e.currentTarget.value.trim());
              }
            }}
          />
        </span>
      </Campo>
      <p aria-live="polite" className="text-sm">
        {estado === "buscando" ? (
          <span className="text-base-content/70">
            <Cargando /> Buscando…
          </span>
        ) : (
          estado === "fallo" && (
            <span className="text-error">
              No se pudo buscar. Vuelve a intentarlo.
            </span>
          )
        )}
      </p>
      <Lista value={{ id: lista, activa, cerrar }}>
        <div
          ref={opciones}
          className={visto ? "aparece tarjeta mt-2 overflow-hidden" : "hidden"}
        >
          {visto && children(visto.datos, visto.texto, visto.hayQueElegir)}
        </div>
      </Lista>
    </div>
  );
}

export const Instruccion = ({
  atencion = false,
  children,
}: {
  atencion?: boolean;
  children: React.ReactNode;
}) => (
  <p
    aria-live="polite"
    className={`border-b border-base-300 px-4 py-2 text-sm last:border-b-0 ${atencion ? "bg-warning/10 font-semibold" : "bg-base-200"}`}
  >
    {children}
  </p>
);
