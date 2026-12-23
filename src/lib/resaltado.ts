/** Minúsculas y sin acentos, un carácter por cada uno del original para que las posiciones coincidan. */
export const plegar = (texto: string) =>
  texto.replace(/[\u00C0-\u024F]/g, (c) => c.normalize("NFD")[0]).toLowerCase();

const INICIO = "(?<![\\p{L}\\p{N}_])";
const FIN = "(?![\\p{L}\\p{N}_])";

const literal = (t: string) =>
  plegar(t).replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&");
/** Solo letras y cifras: «pq2226 c65» encuentra «PQ2226 .C65», y «968-38», «96838». */
const codigo = (t: string) =>
  (plegar(t).match(/[\p{L}\p{N}]/gu) ?? []).join("[^\\p{L}\\p{N}]*");

/** Expresión para textos ya plegados; nulo si no hay nada que buscar. */
export function crearPatron({
  dentro = [],
  codigos = [],
  inicio = [],
  enteras = [],
}: {
  /** Códigos en cualquier parte (ISBN). */
  dentro?: string[];
  /** Códigos al inicio de una palabra (clasificación). */
  codigos?: string[];
  /** Palabras o su inicio. */
  inicio?: string[];
  /** Palabras completas. */
  enteras?: string[];
}): RegExp | null {
  const opciones = [
    ...dentro.map(codigo).filter(Boolean),
    ...codigos
      .map(codigo)
      .filter(Boolean)
      .map((c) => INICIO + c),
    ...inicio.map((t) => INICIO + literal(t)),
    ...enteras.map((t) => INICIO + literal(t) + FIN),
  ];
  return opciones.length ? new RegExp(opciones.join("|"), "gu") : null;
}

const buscar = (texto: string, patron: RegExp | null) =>
  patron ? [...plegar(texto).matchAll(patron)] : [];

/** El texto en trozos, marcados los que coinciden. */
export function trozos(texto: string, patron: RegExp | null) {
  const salida: { inicio: number; texto: string; marcado: boolean }[] = [];
  let fin = 0;
  const agregar = (hasta: number, marcado: boolean) => {
    if (hasta > fin)
      salida.push({ inicio: fin, texto: texto.slice(fin, hasta), marcado });
    fin = hasta;
  };
  for (const m of buscar(texto, patron)) {
    agregar(m.index, false);
    agregar(m.index + m[0].length, true);
  }
  agregar(texto.length, false);
  return salida;
}

/** Datos que coinciden y no están a la vista; solo los que agregan algo que no se ve ya resaltado. */
export function otrasCoincidencias(
  visibles: (string | null)[],
  otros: [etiqueta: string, texto: string | null][],
  patron: RegExp | null,
) {
  const vistas = new Set(
    visibles.flatMap((v) => buscar(v ?? "", patron).map((m) => m[0])),
  );
  return otros.flatMap(([etiqueta, valor]) => {
    const texto = valor ?? "";
    const nueva = buscar(texto, patron).find((m) => !vistas.has(m[0]));
    if (!nueva) return [];
    for (const m of buscar(texto, patron)) vistas.add(m[0]);
    if (texto.length <= 160) return [{ etiqueta, texto }];
    // El índice de un libro es muy largo: basta el fragmento.
    const desde = texto.lastIndexOf(" ", Math.max(0, nueva.index - 40)) + 1;
    const hasta = desde + 150;
    return [
      {
        etiqueta,
        texto: `${desde ? "…" : ""}${texto.slice(desde, hasta)}${hasta < texto.length ? "…" : ""}`,
      },
    ];
  });
}
