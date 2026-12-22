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
} from "react";
import type { EstadoAccion } from "@/app/admin/catalogo/acciones";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { Modal } from "@/components/ui/modal";

const Contexto = createContext<{
  errores: Record<string, string>;
  pending: boolean;
}>({ errores: {}, pending: false });

export const useEstadoFormulario = () => useContext(Contexto);

// TypeScript 5 aún no trae los tipos de la Navigation API.
type Navegacion = EventTarget & { traverseTo(clave: string): void };
type EventoNavegar = Event & {
  navigationType: string;
  destination: { key: string };
};

/** Va dentro de un formulario: pide confirmar la salida si ya no tiene lo mismo que al abrirse. */
function AvisoSinGuardar() {
  const modal = useRef<HTMLDialogElement>(null);
  const salir = useRef(() => {});

  useEffect(() => {
    const form = modal.current?.closest("form");
    if (!form) return;
    const valores = () => JSON.stringify([...new FormData(form)]);
    const iniciales = valores();
    let confirmada = false;
    const hayCambios = () => !confirmada && valores() !== iniciales;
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
        "a[href], [data-salida]",
      );
      if (!salida || !hayCambios()) return;
      e.preventDefault();
      e.stopPropagation();
      preguntar(() => salida.click());
    };
    // Atrás y adelante: Next no permite cancelarlos, la Navigation API sí.
    // shortcut: los navegadores sin Navigation API retroceden sin aviso, revisar si la biblioteca usa alguno.
    const { navigation } = window as { navigation?: Navegacion };
    const alRetroceder = (e: Event) => {
      const { navigationType, destination } = e as EventoNavegar;
      if (navigationType !== "traverse" || !e.cancelable || !hayCambios())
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
  }, []);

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
}: {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  id?: string;
  className?: string;
  children: React.ReactNode;
  textoConfirmar?: string;
  /** Pide confirmar antes de salir de la página con cambios sin guardar. */
  avisarSinGuardar?: boolean;
}) {
  const [estado, enviar, pending] = useActionState(accion, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const errores = estado?.errores ?? {};

  useEffect(() => {
    if (estado?.mensaje) ref.current?.reset();
    // El aviso general sale al final: se lleva a la persona al primer campo marcado, que puede quedar muy arriba.
    const campo = ref.current?.querySelector("[data-error]");
    if (campo instanceof HTMLLabelElement)
      campo.control?.focus({ preventScroll: true });
    campo?.scrollIntoView({ block: "nearest" });
  }, [estado]);

  return (
    <Contexto value={{ errores, pending }}>
      <form
        ref={ref}
        id={id}
        className={className}
        onSubmit={(e) => {
          e.preventDefault();
          const datos = new FormData(
            e.currentTarget,
            (e.nativeEvent as SubmitEvent).submitter,
          );
          startTransition(() => enviar(datos));
        }}
      >
        {children}
        {(errores.form ||
          Object.keys(errores).some((k) => k !== "form") ||
          estado?.avisos?.length ||
          estado?.mensaje) && (
          <div className="mt-4 flex flex-col gap-3 basis-full">
            {errores.form && <Alerta tono="error">{errores.form}</Alerta>}
            {Object.keys(errores).some((k) => k !== "form") && (
              <Alerta tono="error">Revisa los campos marcados.</Alerta>
            )}
            {estado?.avisos && estado.avisos.length > 0 && (
              <Alerta tono="warning">
                <ul className="list-disc pl-4">
                  {estado.avisos.map((a) => (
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
            {estado?.avisos && estado.avisos.length > 0 && (
              <div>
                <Boton
                  type="submit"
                  name="confirmar"
                  value={estado.confirmar ?? "1"}
                  disabled={pending}
                >
                  {textoConfirmar}
                </Boton>
              </div>
            )}
            {estado?.mensaje && (
              <Alerta tono="success">{estado.mensaje}</Alerta>
            )}
          </div>
        )}
        {avisarSinGuardar && <AvisoSinGuardar />}
      </form>
    </Contexto>
  );
}

/** `Campo` con el error de la acción para `nombre`. */
export function CampoAccion({
  nombre,
  ...props
}: { nombre: string } & ComponentProps<typeof Campo>) {
  return <Campo {...props} error={useEstadoFormulario().errores[nombre]} />;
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

/** Botón submit que se deshabilita mientras la acción corre. */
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
  return (
    <Boton {...estilo} type="submit" disabled={useEstadoFormulario().pending}>
      {children}
    </Boton>
  );
}
