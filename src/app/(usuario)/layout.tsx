import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";

export default function UsuarioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <Navbar />
      <div id="contenido" className="flex flex-1 flex-col">
        {children}
      </div>
      <Footer />
    </div>
  );
}
