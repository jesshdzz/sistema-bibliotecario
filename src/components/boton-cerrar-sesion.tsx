"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Cargando } from "@/components/ui/cargando";
import { authClient } from "@/lib/auth-client";

export function BotonCerrarSesion({ className }: { className: string }) {
  const router = useRouter();
  const [saliendo, iniciar] = useTransition();
  const salir = () =>
    iniciar(async () => {
      if (!(await authClient.signOut().catch(() => undefined))) return;
      router.push("/");
      router.refresh();
    });
  return (
    <button
      type="button"
      data-salida
      className={className}
      disabled={saliendo}
      onClick={salir}
    >
      {saliendo ? (
        <>
          <Cargando /> Cerrando sesión…
        </>
      ) : (
        "Cerrar sesión"
      )}
    </button>
  );
}
