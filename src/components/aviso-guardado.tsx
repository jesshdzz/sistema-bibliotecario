"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alerta } from "@/components/ui/alerta";

/** Éxito de una acción que redirigió con `?aviso=`. Lo quita de la URL: así no reaparece al recargar ni sigue ahí tras la siguiente acción. */
export function AvisoGuardado({ children }: { children: React.ReactNode }) {
  const parametros = useSearchParams();
  const llego = parametros.has("aviso");
  // Sin el parámetro al montarse, es una página guardada que se reabre con «Atrás»: el mensaje ya se vio.
  const [visible, setVisible] = useState(llego);
  if (llego && !visible) setVisible(true);

  useEffect(() => {
    if (!llego) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("aviso");
    window.history.replaceState(null, "", url);
  }, [llego]);

  if (!visible) return null;
  return (
    <Alerta
      tono="success"
      className="aparece [main:has([role=alert])_&]:hidden"
    >
      {children}
    </Alerta>
  );
}
