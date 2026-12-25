import { useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Campo } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { Tarjeta } from "@/components/ui/tarjeta";
import { cita } from "@/lib/biblioteca";
import type { LibroEncontrado } from "@/lib/open-library";
import { buscarIsbn } from "../acciones";

/** Trae los datos de un libro por su ISBN (RF-10). Va fuera del formulario del título: Enter busca y el campo no cuenta como cambio sin guardar. */
export function BuscadorIsbn({
  alRellenar,
}: {
  alRellenar: (libro: LibroEncontrado) => void;
}) {
  const [resultado, setResultado] = useState<
    LibroEncontrado | { error: string } | "rellenado"
  >();
  const [buscando, setBuscando] = useState(false);

  return (
    <Tarjeta className="p-4">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={async (e) => {
          e.preventDefault();
          const isbn = String(new FormData(e.currentTarget).get("buscar"));
          setBuscando(true);
          setResultado(
            await buscarIsbn(isbn).catch(() => ({
              error:
                "No se pudo hacer la búsqueda. Captura los datos a mano o intenta más tarde.",
            })),
          );
          setBuscando(false);
        }}
      >
        <div className="min-w-48 flex-1">
          <Campo etiqueta="Buscar datos por ISBN">
            <EntradaRestringida admite="isbn" mono name="buscar" required />
          </Campo>
        </div>
        <Boton
          type="submit"
          variante="contorno"
          className="mb-1 min-w-34"
          ocupado={buscando ? "Buscando…" : undefined}
        >
          Buscar datos
        </Boton>
      </form>
      <p className="text-sm text-base-content/70">
        Opcional. Los datos vienen de Open Library; muchos libros mexicanos no
        están.
      </p>
      {resultado === "rellenado" ? (
        <Alerta tono="success" className="aparece mt-4">
          Datos del libro puestos; lo que escribiste a mano no cambió. Revísalos
          antes de registrar: el autor principal va como «Apellido, Nombre».
        </Alerta>
      ) : resultado && "error" in resultado ? (
        <Alerta tono="warning" className="aparece mt-4">
          {resultado.error}
        </Alerta>
      ) : (
        resultado && (
          <div aria-live="polite" className="aparece mt-4 wrap-anywhere">
            <p className="text-sm text-base-content/70">
              Encontrado en Open Library:
            </p>
            <p className="text-lg font-semibold leading-snug">
              {resultado.campos.titulo}
            </p>
            <p className="text-sm text-base-content/70">
              {cita({
                autorPrincipal:
                  resultado.campos.autorPrincipal ?? resultado.autores,
                editorial: resultado.campos.editorial ?? null,
                fechaPublicacion: resultado.campos.fechaPublicacion ?? null,
              })}
            </p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Boton
                onClick={() => {
                  alRellenar(resultado);
                  setResultado("rellenado");
                }}
              >
                Rellenar con estos datos
              </Boton>
              <Boton variante="texto" onClick={() => setResultado(undefined)}>
                No es este libro
              </Boton>
            </div>
          </div>
        )
      )}
    </Tarjeta>
  );
}
