import { Mono } from "@/components/ui/tabla";
import type { FilaTitulo } from "@/lib/busqueda";
import { trozos } from "@/lib/resaltado";

/** Texto con las coincidencias de la búsqueda marcadas, como al buscar en una página con Ctrl+F. */
export function Resaltado({
  texto,
  patron = null,
}: {
  texto: string;
  patron?: RegExp | null;
}) {
  return trozos(texto, patron).map((t) =>
    t.marcado ? (
      <mark
        key={t.inicio}
        className="rounded-selector bg-secondary/40 text-base-content"
      >
        {t.texto}
      </mark>
    ) : (
      t.texto
    ),
  );
}

/** Datos del título que coinciden con la búsqueda y no aparecen en el resultado: ISBN, tema, coautor… */
export function Coincidencias({
  titulo,
  patron,
}: {
  titulo: Pick<FilaTitulo, "coincidencias">;
  patron?: RegExp | null;
}) {
  return titulo.coincidencias.map(({ etiqueta, texto }) => {
    const valor = <Resaltado texto={texto} patron={patron} />;
    return (
      <p
        key={etiqueta + texto}
        className="text-sm text-base-content/70 wrap-anywhere"
      >
        {etiqueta}: {etiqueta === "ISBN" ? <Mono>{valor}</Mono> : valor}
      </p>
    );
  });
}
