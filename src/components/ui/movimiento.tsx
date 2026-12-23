import { ViewTransition } from "react";

/** Contenido que cambia en su sitio con un fundido cada vez que cambia `clave` (resultados, pestañas). */
export function Fundido({
  clave,
  children,
}: {
  clave: string;
  children: React.ReactNode;
}) {
  return (
    <ViewTransition key={clave} enter="fundido" exit="fundido" default="none">
      {children}
    </ViewTransition>
  );
}

/** Raya de la pestaña o el enlace activo, que se desliza al elegir otro. Va dentro de él, que debe ser `relative`. */
export function Indicador({
  nombre,
  className,
}: {
  /** No se repite en una página. */
  nombre: string;
  className: string;
}) {
  return (
    <ViewTransition name={nombre} share="mueve" default="none">
      <span aria-hidden="true" className={`absolute ${className}`} />
    </ViewTransition>
  );
}
