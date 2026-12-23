// Conversión de texto del sistema heredado (todo en MAYÚSCULAS) a texto legible.

const SIGLAS = new Set([
  "UNAM",
  "INEGI",
  "UTM",
  "IPN",
  "SEP",
  "ONU",
  "OCDE",
  "CEPAL",
  "IMSS",
  "UNESCO",
  "OEA",
  "PEMEX",
  "CFE",
  "CONACYT",
  "UAM",
  "ANUIES",
  "FCE",
  "IEEE",
  "ISBN",
  "ISO",
  "USA",
  "EUA",
]);
const PARTICULAS = new Set([
  "de",
  "del",
  "la",
  "las",
  "los",
  "el",
  "y",
  "e",
  "o",
  "u",
  "en",
  "a",
  "por",
  "para",
  "con",
  "van",
  "von",
  "da",
  "di",
  "du",
  "le",
]);
const ROMANO =
  /^(?=[IVXLCDM]{2,}$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const NO_ROMANO = new Set(["MI", "DI", "LI"]);
const PALABRA = /[\p{L}\p{N}]+/gu;

/**
 * Palabra (en mayúsculas) que debe quedar en mayúsculas: siglas, romanos o sin vocales.
 * Seguida de punto es abreviatura (TR., ED., V.), salvo siglas y romanos de 2+ letras.
 */
function conservar(p: string, abreviatura: boolean): boolean {
  if (/\d/.test(p)) return false;
  if (SIGLAS.has(p)) return true;
  if (ROMANO.test(p) && !NO_ROMANO.has(p)) return true;
  if (abreviatura) return false;
  // I, V y X sueltas también (p. ej. «Tomo I»).
  if (/^[IVX]$/.test(p)) return true;
  return p.length >= 2 && !/[AEIOUÁÉÍÓÚÜ]/.test(p);
}

const esAbreviatura = (s: string, i: number, p: string) =>
  s[i + p.length] === ".";

/** Minúsculas con mayúscula inicial de oración. */
export function aOracion(s: string): string {
  return s
    .replace(PALABRA, (p, i: number) =>
      conservar(p.toUpperCase(), esAbreviatura(s, i, p))
        ? p.toUpperCase()
        : p.toLowerCase(),
    )
    .replace(
      /(^|[.?!]\s+|--\s+)([¿¡"'([]*)(\p{L})/gu,
      (_, antes: string, signos: string, letra: string) =>
        antes + signos + letra.toUpperCase(),
    );
}

/** Tipo título para nombres de persona, autores corporativos, editoriales y lugares. */
export function aNombre(s: string): string {
  return s.replace(PALABRA, (p, i: number) => {
    const mayus = p.toUpperCase();
    const bajo = p.toLowerCase();
    if (conservar(mayus, esAbreviatura(s, i, p))) return mayus;
    if (/\d/.test(p)) return bajo;
    // Partícula solo si va como palabra suelta (no «O'Brien» ni la inicial «A.»).
    const suelta =
      i > 0 && /\s/.test(s[i - 1]) && !/^[.']/.test(s.slice(i + p.length));
    if (suelta && PARTICULAS.has(bajo)) return bajo;
    return bajo[0].toUpperCase() + bajo.slice(1);
  });
}

/** `1. A. 2. B - C.` → `["A", "B - C"]` */
export function separarMaterias(temas: string): string[] {
  const materias = temas
    .split(/(?:^|\s)\d+\.\s+/)
    .map((parte) =>
      parte
        .trim()
        .replace(/\.$/, "")
        .split(" - ")
        .map((sub) => aOracion(sub.trim()))
        .filter(Boolean)
        .join(" - "),
    )
    .filter(Boolean);
  return [...new Set(materias)];
}

const ROMANOS = "I II III IV V VI VII VIII IX X XI XII XIII XIV XV".split(" ");

/**
 * `II. A, B. III. C, D.` → `A, B; C, D`. Un romano solo separa si continúa la numeración: «FOMIN, S. V.» es una inicial.
 * Los nombres separados solo por comas quedan juntos: no se sabe dónde termina cada uno.
 */
export function separarPersonas(texto: string): string | null {
  let ultimo = 0;
  return (
    texto
      .replace(
        /,\s*(?:COAUT|COLAB|COMP|COORD|ED|TR|IL|PROL)\.|[\s,]*\bASESOR\b\.?/gi,
        ";",
      )
      // Una sola letra también puede ser inicial: no separa al final («KANN, V.») ni repetida («MARIA V. V. GUERRA»).
      .replace(
        /(?<=^|[\s.,;)])(?:[IVX]{2,}(?=\.)|([IVX])(?=\.\s*\p{L})(?!\.\s*\1\.))/gu,
        (romano, _letra, i) => {
          const n = ROMANOS.indexOf(romano) + 1;
          const sigue = ultimo
            ? n === ultimo + 1
            : i === 0 || romano.length > 1;
          if (!n || !sigue) return romano;
          ultimo = n;
          return ";";
        },
      )
      .split(/[;/\\]/)
      .map((p) =>
        p
          .replace(/\s+/g, " ")
          .replace(/^[\s.,]+|[\s,]+$/g, "")
          // El punto final se queda en las iniciales («JOSEPH S.»)
          .replace(/(?<=\p{L}{3}|\))\.+$/u, ""),
      )
      .filter(Boolean)
      .join("; ") || null
  );
}

const ISBN =
  /(?<![\dX])(?:97[89][- ]?)?\d{1,5}[- ]?\d{1,7}[- ]?\d{1,7}[- ]?[\dX](?![\dX])/g;

/** Un ISBN por token válido (10 o 13 caracteres) con su nota; si no hay ninguno, el texto tal cual. */
export function separarIsbn(
  texto: string,
): { isbn: string; nota: string | null }[] {
  const t = texto.trim();
  const may = t.toUpperCase();
  const tokens = [...may.matchAll(ISBN)]
    .map((m) => ({
      isbn: m[0].replace(/[- ]/g, ""),
      ini: m.index,
      fin: m.index + m[0].length,
    }))
    .filter((x) => x.isbn.length === 10 || x.isbn.length === 13);
  if (tokens.length === 0) return [{ isbn: t, nota: null }];
  return tokens.map((tk, i) => {
    const nota = may
      .slice(tk.fin, tokens[i + 1]?.ini)
      .replace(/[()/,]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return { isbn: tk.isbn, nota: nota ? aOracion(nota) : null };
  });
}

const PREFIJO = /^(CD|T|I|C|P)\s+(?=[A-Z])/;
const CATEGORIA_PREFIJO: Record<string, string> = {
  T: "Tesis",
  I: "INEGI",
  C: "Consulta",
  P: "Posgrado",
};

export function categoriaDe(
  clasificacion: string | null,
  esTesisTabla: boolean,
): string {
  if (esTesisTabla) return "Tesis";
  const prefijo = clasificacion?.trim().match(PREFIJO)?.[1];
  return (prefijo && CATEGORIA_PREFIJO[prefijo]) || "Libros y revistas";
}

// Prefijo CD = libro con material audiovisual adjunto (spec Q26).
export const materialAudiovisual = (clasificacion: string | null) =>
  clasificacion?.trim().match(PREFIJO)?.[1] === "CD";

// Maestrías → MAE y doctorado → POS (spec Q37). Los códigos 0 y 1 no existen en la tabla heredada (spec Q41).
const CARRERA_HEREDADA: Record<string, string> = {
  "2": "ICO",
  "3": "ID",
  "4": "IE",
  "5": "LCE",
  "6": "IA",
  "7": "LMA",
  "8": "MAE",
  "9": "POS",
  "10": "MAE",
  "11": "II",
  "12": "LEM",
  "13": "MAE",
  "14": "IM",
  "15": "MAE",
  "17": "IFA",
};

/** Código del catálogo `carrera` a partir de `legacy.tesis.cve_car`. */
export function carreraDe(cve: string | null): string | null {
  return (cve && CARRERA_HEREDADA[cve.trim()]) || null;
}

/** Clasificación LCC sin el prefijo de categoría; vacía → null. */
export function quitarPrefijo(clasificacion: string | null): string | null {
  return clasificacion?.trim().replace(PREFIJO, "").trim() || null;
}

/** Código del catálogo `obtencion` a partir del texto heredado. */
export function obtencionDe(texto: string | null): string | null {
  const t = texto?.trim().toUpperCase();
  if (!t) return null;
  if (t.startsWith("DON") || t === "DOMACION" || t === "NONADO")
    return "donacion";
  if (["COMPRA", "COMRA", "COM"].includes(t)) return "compra";
  if (/^REPOSICI[OÓ]N$/.test(t)) return "reposicion";
  return null;
}

const SIN_ANIO = /^[[(]?\s*S\s*\.?\s*\.?\s*[AF]\s*\.?\s*[\])]?\s*\.?$/i;
const FECHA = /^[[(]?c?\d[\d\s?,.[\]-]*$/i;
const esFecha = (s: string) => SIN_ANIO.test(s) || FECHA.test(s);
const normalizarFecha = (s: string) =>
  SIN_ANIO.test(s) ? "s.f." : s.replace(/\.$/, "").toLowerCase();

/** `an_pub` heredado mezcla la continuación de la editorial con el año: separa la institución de la fecha. */
export function separarAnPub(anPub: string): {
  institucion: string | null;
  fecha: string;
} {
  const t = anPub.trim();
  if (!esFecha(t)) {
    for (const m of t.matchAll(/,\s*/g)) {
      const resto = t.slice(m.index + m[0].length);
      if (esFecha(resto))
        return {
          institucion: t.slice(0, m.index).trim() || null,
          fecha: normalizarFecha(resto),
        };
    }
  }
  return { institucion: null, fecha: normalizarFecha(t) };
}

/** Números de ficha del archivo de `--excluir`: uno por línea; ignora líneas vacías y comentarios `#`. */
export function fichasDe(texto: string): number[] {
  return texto
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .flatMap((linea, i) => {
      const l = linea.replace(/#.*/, "").trim();
      if (!l) return [];
      if (!/^\d+$/.test(l))
        throw new Error(
          `--excluir, línea ${i + 1}: «${l}» no es un número de ficha`,
        );
      return [Number(l)];
    });
}

/**
 * Números que no se migraron pero que un libro del estante puede tener (`numero_apartado`):
 * tipo, número y motivo. `conflictos` son las filas del CSV: tipo, folio, utm, isbn, título, detalle.
 */
export function apartadosDe(
  conflictos: string[][],
  migradas: { has(folio: number): boolean },
  /** El folio más alto de los libros: uno mayor es un error de captura y haría saltar la numeración. */
  ultima: number,
): ["ficha" | "utm", number, string][] {
  const titulos = new Map(
    conflictos.filter((c) => c[4]).map((c) => [c[1], c[4]]),
  );
  const motivos = new Map<string, string[]>();
  for (const [conflicto, folio, utm] of conflictos) {
    // El ejemplar de una ficha excluida no trae el título: está en la fila de la ficha.
    const titulo = titulos.get(folio);
    const deEjemplar = [
      "utm_repetido",
      "ejemplar_excluido",
      "ejemplar_sin_ficha",
    ].includes(conflicto);
    const motivoFicha = deEjemplar
      ? "tenía ejemplares, pero no título"
      : {
          titulo_omitido: "no tenía título",
          ficha_excluida: `«${titulo}», excluida de la migración`,
          ficha_duplicada: `«${titulo}», duplicada`,
        }[conflicto];
    if (!motivoFicha) continue;

    const n = Number(folio);
    const ficha = `ficha ${n}`;
    if (n > 0 && n <= ultima && !migradas.has(n) && !motivos.has(ficha))
      motivos.set(ficha, [motivoFicha]);
    if (deEjemplar && /^\d{1,9}$/.test(utm)) {
      const de = folio ? `ficha ${folio}` : "sin ficha";
      const libro = titulo ? `«${titulo}» (${de})` : de;
      const previos = motivos.get(`utm ${Number(utm)}`) ?? [];
      if (!previos.includes(libro))
        motivos.set(`utm ${Number(utm)}`, [...previos, libro]);
    }
  }
  return [...motivos].map(([clave, lista]) => {
    const [tipo, numero] = clave.split(" ");
    return [tipo as "ficha" | "utm", Number(numero), lista.join("; ")];
  });
}
