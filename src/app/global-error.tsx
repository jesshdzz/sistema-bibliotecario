"use client";

import type { PropsError } from "@/components/aviso-error";
import ErrorGeneral from "./error";
import "./globals.css";

export default function ErrorGlobal(props: PropsError) {
  return (
    <html lang="es">
      <body className="min-h-screen flex flex-col bg-base-200 text-base-content font-sans antialiased">
        <title>Error | Biblioteca UTM</title>
        <ErrorGeneral {...props} />
      </body>
    </html>
  );
}
