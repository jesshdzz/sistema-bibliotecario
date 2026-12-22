"use client";

import { AvisoError, type PropsError } from "@/components/aviso-error";

// Dentro del layout: conserva el menú.
export default function ErrorUsuario(props: PropsError) {
  return (
    <main className="flex flex-1">
      <AvisoError {...props} />
    </main>
  );
}
