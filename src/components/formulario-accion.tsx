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

const Contexto = createContext<{
  errores: Record<string, string>;
  pending: boolean;
}>({ errores: {}, pending: false });

export const useEstadoFormulario = () => useContext(Contexto);

/** Envía con `onSubmit` y no con `action` para que React no vacíe los campos cuando hay errores. */
export function FormularioAccion({
  accion,
  id,
  className,
  children,
  textoConfirmar = "Guardar de todos modos",
}: {
  accion: (estado: EstadoAccion, datos: FormData) => Promise<EstadoAccion>;
  id?: string;
  className?: string;
  children: React.ReactNode;
  textoConfirmar?: string;
}) {
  const [estado, enviar, pending] = useActionState(accion, undefined);
  const ref = useRef<HTMLFormElement>(null);
  const errores = estado?.errores ?? {};

  useEffect(() => {
    if (estado?.mensaje) ref.current?.reset();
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
                  value="1"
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
  return error && <p className="text-sm text-error">{error}</p>;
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
