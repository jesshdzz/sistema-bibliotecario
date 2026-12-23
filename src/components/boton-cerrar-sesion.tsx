"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export function BotonCerrarSesion({ className }: { className: string }) {
  const router = useRouter();
  async function salir() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }
  return (
    <button type="button" data-salida className={className} onClick={salir}>
      Cerrar sesión
    </button>
  );
}
