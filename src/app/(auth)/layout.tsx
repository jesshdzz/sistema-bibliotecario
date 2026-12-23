import Image from "next/image";
import Link from "next/link";
import { TransicionPagina } from "@/components/transicion-pagina";
import { Tarjeta } from "@/components/ui/tarjeta";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid flex-1 grid-rows-[auto_1fr] lg:grid-cols-[2fr_3fr] lg:grid-rows-1">
      <header className="relative isolate flex flex-col justify-between gap-6 overflow-hidden border-b-2 border-secondary bg-primary p-6 text-primary-content lg:border-r-2 lg:border-b-0 lg:p-12">
        <Image
          src="/biblioteca.jpeg"
          alt=""
          fill
          preload
          sizes="(min-width: 1024px) 40vw, 100vw"
          className="-z-10 object-cover"
        />
        <span className="absolute inset-0 -z-10 bg-primary/85" />
        <Link href="/" className="flex items-center gap-3 self-start">
          <Image src="/master-1024.png" alt="" width={40} height={40} />
          <span className="leading-tight">
            <span className="block text-xl font-semibold">Biblioteca</span>
            <span className="block text-xs text-primary-content/80">
              Universidad Tecnológica de la Mixteca
            </span>
          </span>
        </Link>
        <p className="hidden max-w-[16ch] font-serif text-4xl font-bold leading-tight lg:block">
          Consulta el acervo y gestiona tus préstamos
        </p>
        <p className="hidden text-sm text-primary-content/80 lg:block">
          Usa tu cuenta para solicitar préstamos y darles seguimiento.
        </p>
      </header>
      <main className="grid place-items-center px-4 py-10">
        <TransicionPagina>
          <Tarjeta className="w-full max-w-md p-6 sm:p-8">{children}</Tarjeta>
        </TransicionPagina>
      </main>
    </div>
  );
}
