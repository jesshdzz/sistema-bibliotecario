"use client";

import Link from "next/link";
import {
  type ComponentProps,
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo, Obligatorio, requeridosLlenos } from "@/components/ui/campo";
import { Modal } from "@/components/ui/modal";
import { erroresVigentes } from "@/lib/biblioteca";

const Contexto = createContext<{
  /** Última respuesta del servidor. */
  estado: EstadoAccion;
  errores: Record<string, string>;
  pending: boolean;
  /** Por qué no se puede enviar todavía. */
  bloqueo?: string;
  obligatorios: string[];
  /** Quita el error de un campo, o los de un grupo de campos. */
  corregir: (campo: string) => void;
  /** Vuelve a mirar si hay cambios. Para quien agrega o quita campos sin que el formulario se vuelva a renderizar. */
  revisar: () => void;
}>({
  estado: undefined,
  errores: {},
  pending: false,
  obligatorios: [],
  corregir: () => {},
  revisar: () => {},
});

export const useEstadoFormulario = () => useContext(Contexto);

/** Lleva a la persona a un campo (`Campo`) o a un mensaje de error. */
export function irAlCampo(campo?: Element | null) {
  if (campo instanceof HTMLLabelElement)
    campo.control?.focus({ preventScroll: true });
  campo?.scrollIntoView({ block: "nearest" });
}

// TypeScript 5 aún no trae los tipos de la Navigation API.
type Navegacion = EventTarget & { traverseTo(clave: string): void };
type EventoNavegar = Event & {
  navigationType: string;
  destination: { key: string };
};

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const controlesDe = (form: HTMLFormElement) => [
  ...form.querySelectorAll<Control>(
    "input[name], select[name], textarea[name]",
  ),
];

const valorActual = (c: Control) =>
  c.type === "checkbox" || c.type === "radio"
    ? String((c as HTMLInputElement).checked)
    : c.value.trim();

/** El que mandó el servidor, aunque el navegador haya restaurado otro; `undefined` si no se sabe (`<select>` controlado). */
function valorOriginal(c: Control) {
  if (c instanceof HTMLSelectElement)
    return [...c.options].find((o) => o.defaultSelected)?.value;
  return c.type === "checkbox" || c.type === "radio"
    ? String((c as HTMLInputElement).defaultChecked)
    : c.defaultValue.trim();
}

/** Pide confirmar la salida si hay cambios sin guardar. */
function AvisoSinGuardar({ cambio }: { cambio: boolean }) {
  const modal = useRef<HTMLDialogElement>(null);
  const salir = useRef(() => {});

  useEffect(() => {
    let confirmada = false;
    const hayCambios = () => cambio && !confirmada;
    // El modal no detiene la salida como lo haría confirm(): se cancela y, si se confirma, se repite.
    const preguntar = (repetir: () => void) => {
      salir.current = () => {
        confirmada = true;
        repetir();
      };
      modal.current?.showModal();
    };

    // Cerrar, recargar o ir a otro sitio: ahí el navegador solo permite su propio aviso.
    const alDescargar = (e: BeforeUnloadEvent) => {
      if (hayCambios()) e.preventDefault();
    };
    // En fase de captura, antes que Link: así cubre todos los enlaces de la página sin envolver cada uno.
    const alHacerClic = (e: MouseEvent) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const salida = (e.target as Element).closest<HTMLElement>(
        "a[href]:not([href^='#']), [data-salida]",
      );
      // Con varios formularios en la página, pregunta uno a la vez.
      if (!salida || e.defaultPrevented || !hayCambios()) return;
      e.preventDefault();
      e.stopPropagation();
      preguntar(() => salida.click());
    };
    // Atrás y adelante: Next no permite cancelarlos, la Navigation API sí.
    // shortcut: los navegadores sin Navigation API retroceden sin aviso, revisar si la biblioteca usa alguno.
    const { navigation } = window as { navigation?: Navegacion };
    const alRetroceder = (e: Event) => {
      const { navigationType, destination } = e as EventoNavegar;
      if (
        navigationType !== "traverse" ||
        !e.cancelable ||
        e.defaultPrevented ||
        !hayCambios()
      )
        return;
      e.preventDefault();
      preguntar(() => navigation?.traverseTo(destination.key));
    };

    window.addEventListener("beforeunload", alDescargar);
    document.addEventListener("click", alHacerClic, true);
    navigation?.addEventListener("navigate", alRetroceder);
    return () => {
      window.removeEventListener("beforeunload", alDescargar);
      document.removeEventListener("click", alHacerClic, true);
      navigation?.removeEventListener("navigate", alRetroceder);
    };
  }, [cambio]);

  return (
    <Modal
      ref={modal}
      titulo="Cambios sin guardar"
      acciones={
        <>
          <Boton variante="texto" onClick={() => modal.current?.close()}>
            Seguir editando
          </Boton>
          <Boton
            color="error"
            onClick={() => {
              modal.current?.close();
              salir.current();
            }}
          >
            Salir sin guardar
          </Boton>
        </>
      }
    >
      Tienes cambios sin guardar. Si sales, se perderán.
    </Modal>
  );
}

/** Envía con `onSubmit` y no con `action` para que React no vacíe los campos cuando hay errores. */
export function FormularioAccion({
  accion,
  id,
  className,
  children,
  textoConfirmar = "Guardar de todos modos",
  avisarSinGuardar = false,
  obligatorios = [],
  exigirCambios = true,
  ocultarMensaje = false,
}: {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  id?: string;
  className?: string;
  children: React.ReactNode;
  textoConfirmar?: string;
  /** Pide confirmar antes de salir de la página con cambios sin guardar. */
  avisarSinGuardar?: boolean;
  /** `name` de los campos que se exigen aunque no lleven `required`; `CampoAccion` los marca con asterisco. */
  obligatorios?: string[];
  /** `false` si enviar sin cambiar nada también sirve, como al confirmar un borrado. */
  exigirCambios?: boolean;
  /** Quita el mensaje de éxito cuando otra acción de la página ya dio uno más reciente. */
  ocultarMensaje?: boolean;
}) {
  const [estado, enviar, pending] = useActionState(accion, undefined);
  const ref = useRef<HTMLFormElement>(null);
  // Junto con su estado: la respuesta de otro envío los descarta sin un render intermedio.
  const [cambios, setCambios] = useState({ estado, campos: [] as string[] });
  const corregidos = cambios.estado === estado ? cambios.campos : [];
  const corregir = (campo: string) => {
    if (estado && !corregidos.includes(campo))
      setCambios({ estado, campos: [...corregidos, campo] });
  };
  const errores = erroresVigentes(estado?.errores ?? {}, corregidos);
  // El mensaje de éxito y los avisos son de lo que ya se envió: se quitan al capturar algo más.
  const vigente = corregidos.length === 0;
  const mensaje = vigente && !ocultarMensaje ? estado?.mensaje : undefined;
  const avisos = (vigente && estado?.avisos) || [];

  const [cambio, setCambio] = useState(false);
  // Lleno mientras no se revise: así el aviso de que falta algo no parpadea al abrir.
  const [lleno, setLleno] = useState(true);
  const porEnviar = cambio || !exigirCambios;
  const bloqueo = !lleno
    ? "Faltan campos obligatorios."
    : porEnviar
      ? undefined
      : "No hay cambios que guardar.";
  const inicio = useRef<{ controles: Control[]; valores: string }>(null);
  const revisar = () => {
    const form = ref.current;
    if (!form) return;
    const controles = controlesDe(form);
    const foto = (valor: (c: Control) => string | undefined) =>
      JSON.stringify(controles.map((c) => [c.name, valor(c) ?? c.value]));
    const previo = inicio.current;
    // Mismos controles y sin tocar: si algo es distinto, lo trajo el servidor (al guardar, o porque otra persona lo cambió).
    const sinTocar =
      controles.length === previo?.controles.length &&
      controles.every(
        (c, i) =>
          c === previo.controles[i] && valorActual(c) === valorOriginal(c),
      );
    if (!previo || sinTocar)
      inicio.current = { controles, valores: foto(valorOriginal) };
    setCambio(foto(valorActual) !== inicio.current?.valores);
    setLleno(
      requeridosLlenos(form) &&
        obligatorios.every((n) =>
          controles.some((c) => c.name === n && c.value.trim() !== ""),
        ),
    );
  };

  useEffect(() => {
    if (estado?.mensaje) {
      ref.current?.reset();
      // Lo guardado es el nuevo punto de partida, aunque ahora haya más o menos filas que al abrir.
      inicio.current = null;
    }
    irAlCampo(ref.current?.querySelector("[data-error], [data-avisos]"));
  }, [estado]);

  // En cada render y no solo en onChange: agregar o quitar una fila también es un cambio.
  useEffect(revisar);

  return (
    <Contexto
      value={{
        estado,
        errores,
        pending,
        // Volver a enviar lo mismo solo repetiría el aviso: queda un botón, el de confirmar.
        bloqueo: avisos.length
          ? "Corrige lo que dice el aviso o confírmalo."
          : bloqueo,
        obligatorios,
        corregir,
        revisar,
      }}
    >
      <form
        ref={ref}
        id={id}
        className={className}
        // onInput y no onChange: si el navegador restauró un campo, React no avisa cuando se deja como estaba.
        onInput={revisar}
        onChange={(e) => {
          const control = e.target as HTMLElement & { name?: string };
          corregir(
            control.closest<HTMLElement>("[data-campo]")?.dataset.campo ??
              control.name ??
              "",
          );
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(
            e.currentTarget,
            (e.nativeEvent as SubmitEvent).submitter,
          );
          // Se confirman solo los avisos mostrados: si aparece otro, el servidor vuelve a preguntar.
          if (datos.has("confirmar"))
            for (const a of avisos)
              datos.append("confirmar", a.clave ?? a.texto);
          startTransition(() => enviar(datos));
        }}
      >
        {children}
        {porEnviar && !lleno && (
          <p className="aparece mt-2 basis-full text-sm text-base-content/70">
            Llena los campos marcados con <Obligatorio />.
          </p>
        )}
        {(errores.form ||
          Object.keys(errores).some((k) => k !== "form") ||
          avisos.length > 0 ||
          mensaje) && (
          <div
            data-avisos={avisos.length > 0 || undefined}
            className="aparece mt-4 flex flex-col gap-3 basis-full"
          >
            {errores.form && <Alerta tono="error">{errores.form}</Alerta>}
            {Object.keys(errores).some((k) => k !== "form") && (
              <Alerta tono="error">Revisa los campos marcados.</Alerta>
            )}
            {avisos.length > 0 && (
              <Alerta tono="warning">
                <ul className="list-disc pl-4">
                  {avisos.map((a) => (
                    <li key={a.texto}>
                      {a.href ? (
                        <Link href={a.href} className="link">
                          {a.texto}
                        </Link>
                      ) : (
                        a.texto
                      )}
                    </li>
                  ))}
                </ul>
              </Alerta>
            )}
            {avisos.length > 0 && (
              <div>
                <Boton
                  type="submit"
                  name="confirmar"
                  disabled={pending}
                  bloqueo={bloqueo}
                >
                  {textoConfirmar}
                </Boton>
              </div>
            )}
            {mensaje && <Alerta tono="success">{mensaje}</Alerta>}
          </div>
        )}
        {avisarSinGuardar && <AvisoSinGuardar cambio={cambio} />}
      </form>
    </Contexto>
  );
}

/** `Campo` con el error de la acción para `nombre` y la marca de obligatorio si le toca. */
export function CampoAccion(
  props: ComponentProps<typeof Campo> & { nombre: string },
) {
  const { errores, obligatorios } = useEstadoFormulario();
  return (
    <Campo
      obligatorio={obligatorios.includes(props.nombre)}
      {...props}
      error={errores[props.nombre]}
    />
  );
}

/** Error de un grupo de campos, que no cabe en un solo `CampoAccion`. */
export function ErrorCampo({ nombre }: { nombre: string }) {
  const error = useEstadoFormulario().errores[nombre];
  return (
    error && (
      <p data-error className="text-sm text-error">
        {error}
      </p>
    )
  );
}

/** Botón submit: se deshabilita mientras la acción corre, y se bloquea, diciendo por qué, si falta un campo obligatorio o no hay cambios. */
export function BotonEnviar({
  children,
  ...estilo
}: {
  children: React.ReactNode;
  variante?: "solido" | "contorno" | "texto";
  color?: "primary" | "error";
  tamano?: "xs" | "sm" | "md";
  className?: string;
}) {
  const { pending, bloqueo } = useEstadoFormulario();
  return (
    <Boton {...estilo} type="submit" disabled={pending} bloqueo={bloqueo}>
      {children}
    </Boton>
  );
}
