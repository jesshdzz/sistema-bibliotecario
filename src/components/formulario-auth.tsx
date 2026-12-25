"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { requeridosLlenos } from "@/components/ui/campo";
import { authClient, mensajeError } from "@/lib/auth-client";
import type { TipoUsuario } from "@/lib/usuarios";

export function FormularioAuth({
  modo,
  boton,
  destino = "/",
  children,
}: {
  modo: "entrar" | "registro";
  boton: string;
  /** Página a la que se va después; ya validada con `rutaPropia`. */
  destino?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const [revision, setRevision] = useState(0);
  // Al entrar siempre está activo: Chrome no deja leer lo que autocompleta hasta que la persona toca la página.
  const [completo, setCompleto] = useState(modo === "entrar");

  // Después del render: elegir el tipo de cuenta cambia los campos que se piden.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `revision` avisa que algo cambió
  useEffect(() => {
    if (modo === "registro" && form.current)
      setCompleto(requeridosLlenos(form.current));
  }, [modo, revision]);

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setError(undefined);
    const d = new FormData(e.currentTarget);
    const email = String(d.get("email"));
    const password = String(d.get("password"));
    if (modo === "registro" && password !== d.get("confirmar")) {
      setError("Las contraseñas no coinciden.");
      setEnviando(false);
      return;
    }
    const tipo = String(d.get("tipoSolicitado")) as TipoUsuario;
    const texto = (campo: string) =>
      d.has(campo) ? String(d.get(campo)) : undefined;
    const { error } = await (modo === "entrar"
      ? authClient.signIn.email({ email, password })
      : authClient.signUp.email({
          name: String(d.get("name")),
          email,
          password,
          tipoSolicitado: tipo,
          matricula: texto("matricula"),
          carrera: texto("carrera"),
          semestre: d.has("semestre") ? Number(d.get("semestre")) : undefined,
          numeroTrabajador: texto("numeroTrabajador"),
        })
    ).catch(() => ({ error: { status: 0 } }));
    if (error) {
      setError(mensajeError(error));
      setEnviando(false);
      return;
    }
    router.push(destino);
    router.refresh();
  }

  return (
    <form
      ref={form}
      onSubmit={enviar}
      onInput={() => {
        setError(undefined);
        setRevision((n) => n + 1);
      }}
    >
      {children}
      {error && (
        <Alerta tono="error" className="aparece mt-4">
          {error}
        </Alerta>
      )}
      {!completo && (
        <p className="mt-4 text-sm text-base-content/70">
          Llena todos los campos para crear tu cuenta.
        </p>
      )}
      <Boton
        type="submit"
        ocupado={
          enviando
            ? modo === "entrar"
              ? "Entrando…"
              : "Creando cuenta…"
            : undefined
        }
        disabled={!completo}
        anchoCompleto
        className="mt-4"
      >
        {boton}
      </Boton>
    </form>
  );
}
