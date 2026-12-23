import { redirect } from "next/navigation";
import { Boton } from "./boton";
import { Mono } from "./tabla";

/** Anterior / Siguiente; no se muestra si todo cabe en una página. Una página de más lleva a la última. */
export function Paginacion({
  pagina,
  total,
  porPagina,
  enlace,
}: {
  pagina: number;
  total: number;
  porPagina: number;
  enlace: (pagina: number) => string;
}) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (pagina > paginas) redirect(enlace(paginas));
  if (paginas === 1) return null;
  const paso = (texto: string, destino: number) => (
    <Boton
      variante="contorno"
      {...(destino >= 1 && destino <= paginas
        ? { href: enlace(destino) }
        : { disabled: true })}
    >
      {texto}
    </Boton>
  );
  return (
    <nav
      aria-label="Paginación"
      className="mt-4 flex items-center justify-between gap-2"
    >
      {paso("Anterior", pagina - 1)}
      <Mono>
        <span className="max-sm:sr-only">Página </span>
        {pagina} de {paginas}
      </Mono>
      {paso("Siguiente", pagina + 1)}
    </nav>
  );
}
