"use client";

import Link from "next/link";
import { AvisoError, type PropsError } from "@/components/aviso-error";
import { Footer } from "@/components/footer";

export default function ErrorGeneral(props: PropsError) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b-2 border-secondary bg-primary text-primary-content">
        <nav
          aria-label="Principal"
          className="contenedor flex min-h-18 items-center justify-between gap-3"
        >
          <Link href="/" className="text-xl font-semibold">
            Biblioteca UTM
          </Link>
          <Link href="/catalogo" className="px-3 py-2 text-sm font-medium">
            Catálogo
          </Link>
        </nav>
      </header>
      <main className="flex flex-1">
        <AvisoError {...props} />
      </main>
      <Footer />
    </div>
  );
}
