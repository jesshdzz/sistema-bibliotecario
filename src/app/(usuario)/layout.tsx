import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { TransicionPagina } from "@/components/transicion-pagina";

export default function UsuarioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <Navbar />
      <TransicionPagina>
        <div id="contenido" className="flex flex-1 flex-col">
          {children}
        </div>
      </TransicionPagina>
      <Footer />
    </div>
  );
}
