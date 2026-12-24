import type {
  estadoEjemplar,
  estadoPrestamo,
  modalidadPrestamo,
  tipoMaterial,
} from "@/db/schema";
import type { Disponibles } from "./numeracion";
import type { Parametros } from "./parametros";
import type { Rol, TipoUsuario } from "./usuarios";

export type TipoMaterial = (typeof tipoMaterial.enumValues)[number];
export type EstadoEjemplar = (typeof estadoEjemplar.enumValues)[number];
export type Modalidad = (typeof modalidadPrestamo.enumValues)[number];
export type EstadoPrestamo = (typeof estadoPrestamo.enumValues)[number];

export const TIPOS: Record<TipoMaterial, string> = {
  libro: "Libro",
  revista: "Revista",
  articulo: "Artículo",
};

export const TIPOS_AUTOR = {
  personal: "Personal",
  corporativo: "Corporativo",
  congreso: "Congreso",
};

/** Categoría que hace tesis a un título (Q05); la configuración no permite renombrarla. */
export const CATEGORIA_TESIS = "Tesis";

/** Columnas de `titulo` con las demás personas que participaron en la obra, en el orden del formulario. */
export const DATOS_ANEXOS = {
  coautor: "Coautor",
  traductor: "Traductor",
  editor: "Editor",
  compilador: "Compilador",
  coordinador: "Coordinador",
  asesor: "Asesor",
  ilustrador: "Ilustrador",
  prologo: "Prólogo",
  prefacio: "Prefacio",
  introduccion: "Introducción",
} as const;
export type DatoAnexo = keyof typeof DATOS_ANEXOS;

// shortcut: hasta 200 ejemplares por alta (el título con más tiene 110); subirlo si hace falta.
export const MAX_EJEMPLARES = 200;

/** Filas del alta: una por tomo y copia. Si solo hay un tomo o una copia, ese dato queda vacío. */
export const filasEjemplares = (libros: number, copias: number) =>
  Array.from({ length: Math.min(libros * copias, MAX_EJEMPLARES) }, (_, i) => ({
    volumen: libros > 1 ? String(Math.floor(i / copias) + 1) : "",
    copia: copias > 1 ? String((i % copias) + 1) : "",
  }));

/** Los libres, juntando los seguidos: sirven para los tomos de una misma obra. */
export function enTiras(libres: Disponibles["libres"]) {
  const tiras: Disponibles["libres"][] = [];
  for (const x of libres) {
    const ultima = tiras.at(-1);
    if (ultima?.at(-1)?.numero === x.numero - 1) ultima.push(x);
    else tiras.push([x]);
  }
  return tiras;
}

/** Los `cuantos` números por estrenar desde `siguiente`, sin los ya puestos en el formulario. */
export function losQueSiguen(
  siguiente: number,
  cuantos: number,
  puestos: string[],
) {
  const numeros: string[] = [];
  for (let n = siguiente; numeros.length < cuantos; n++)
    if (!puestos.includes(String(n))) numeros.push(String(n));
  return numeros;
}

export const ROLES: Record<Rol, string> = {
  usuario: "Usuario",
  bibliotecario: "Bibliotecario",
  administrador_bibliotecario: "Administrador bibliotecario",
  administrador: "Administrador",
  consulta: "Consulta",
};

export const TIPOS_USUARIO: Record<TipoUsuario, string> = {
  alumno: "Alumno",
  empleado: "Empleado",
  profesor: "Profesor",
  publico: "Público",
};

/** Los dos tipos con número de trabajador, que es único entre ambos. */
export const TIPOS_TRABAJADOR = ["empleado", "profesor"] as const;
export const esTrabajador = (
  tipo: TipoUsuario,
): tipo is (typeof TIPOS_TRABAJADOR)[number] =>
  tipo === "empleado" || tipo === "profesor";

export const MODALIDADES: Record<Modalidad, string> = {
  domicilio: "A domicilio",
  sala: "En sala",
  fotocopia: "Fotocopia",
};

/** En el orden de `biblioteca.horario`, donde 1 es lunes. */
export const DIAS = [
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
  "domingo",
];

const LISTA = new Intl.ListFormat("es");

function textoDias(lista: number[]): string {
  const tramos: number[][] = [];
  for (const d of [...lista].sort()) {
    const ultimo = tramos.at(-1);
    if (ultimo?.at(-1) === d - 1) ultimo.push(d);
    else tramos.push([d]);
  }
  const dias = LISTA.format(
    tramos.flatMap((t) =>
      t.length > 2
        ? `${DIAS[t[0] - 1]} a ${DIAS[t[t.length - 1] - 1]}`
        : t.map((d) => DIAS[d - 1]),
    ),
  );
  return `${dias[0].toUpperCase()}${dias.slice(1)}`;
}

/** Una línea por bloque: «Lunes a viernes, de 07:00 a 20:00», y las modalidades si no son todas. */
export const textoHorario = (horario: Parametros["biblioteca.horario"]) =>
  horario.map(({ dias, desde, fin, modalidades }) => {
    const todas = modalidades.length === Object.keys(MODALIDADES).length;
    const cuales = LISTA.format(
      modalidades.map((m) => MODALIDADES[m].toLowerCase()),
    );
    return `${textoDias(dias)}, de ${desde} a ${fin}${todas ? "" : ` (${cuales})`}`;
  });

/** Estados que cuentan como préstamo vivo (uno por usuario, según el esquema). */
export const ESTADOS_VIVOS: EstadoPrestamo[] = [
  "pre_prestamo",
  "activo",
  "vencido",
];

/** Por qué un ejemplar no se puede dar de baja todavía. */
export const bloqueoBaja = (estado: EstadoEjemplar) =>
  ["apartado", "prestado", "en_sala"].includes(estado)
    ? "El ejemplar está en uso: podrás darlo de baja cuando vuelva a estar disponible."
    : undefined;

export type Titulo = {
  id: string;
  isbn: string;
  titulo: string;
  autores: string;
  editorial: string;
  anio: string;
  tipo: TipoMaterial;
  clasificacion: string;
  resumen: string;
  ejemplares: { codigoBarras: string; estado: EstadoEjemplar }[];
};

export type Usuario = {
  id: string;
  nombre: string;
  correo: string;
  rol: Rol;
  tipoUsuario: TipoUsuario;
  /** Distinto de `tipoUsuario` mientras el personal no lo valide; los datos de abajo son los de este tipo. */
  tipoSolicitado: TipoUsuario;
  matricula: string;
  carrera: string;
  semestre: number | null;
  numeroTrabajador: string;
};

export type Prestamo = {
  folio: string;
  usuario: Pick<Usuario, "id" | "nombre" | "matricula">;
  modalidad: Modalidad;
  estado: EstadoPrestamo;
  venceEn?: string;
  devueltoEn?: string;
  /** `codigoBarras` es el ejemplar que salió; sólo se muestra mientras el préstamo sigue fuera. */
  titulos: { id: string; titulo: string; codigoBarras?: string }[];
};

export type Multa = {
  folio: string;
  usuario: Pick<Usuario, "id" | "nombre" | "matricula">;
  motivo: "retraso" | "extravio" | "maltrato";
  /** Días sin poder solicitar préstamos; extravío y maltrato no suspenden, obligan a reponer el ejemplar. */
  dias: number;
  estado: "pendiente" | "cumplida" | "condonada";
};

export const MOTIVOS: Record<Multa["motivo"], string> = {
  retraso: "Retraso",
  extravio: "Extravío",
  maltrato: "Maltrato",
};

export const disponibles = (t: Titulo) =>
  t.ejemplares.filter((e) => e.estado === "disponible").length;

// Sin acentos, mayúsculas ni espacios sobrantes, para que "calculo" encuentre "Cálculo".
export const normalizar = (s: string) =>
  s.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const formatoFecha = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeZone: "America/Mexico_City",
});

export const fecha = (iso?: string) =>
  iso ? formatoFecha.format(new Date(iso)) : "—";

const formatoFechaHora = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Mexico_City",
});

export const fechaHora = (iso: string) =>
  formatoFechaHora.format(new Date(iso));

export const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

/** Días completos transcurridos desde el vencimiento hasta `hasta` (ahora por defecto); 0 si está en plazo. */
export const diasRetraso = (
  venceEn?: string,
  hasta: string | number | Date = Date.now(),
) =>
  venceEn
    ? Math.max(
        0,
        Math.floor(
          (new Date(hasta).getTime() - Date.parse(venceEn)) / 86_400_000,
        ),
      )
    : 0;

/** Lo que debe cumplir el usuario: suspensión por retraso o reponer el ejemplar. */
export const sancion = (m: Multa) =>
  m.motivo === "retraso" ? `${dias(m.dias)} sin préstamo` : "Reponer ejemplar";

/** Título de la pestaña cuando la página no existe. */
export const NO_ENCONTRADA = "Página no encontrada";

/**
 * Errores de un formulario que aún no se corrigen. Cambiar `isbns.0.isbn` corrige también el error de su grupo, `isbns`;
 * corregir el grupo quita los de sus campos.
 */
export const erroresVigentes = (
  errores: Record<string, string>,
  corregidos: string[],
) =>
  Object.fromEntries(
    Object.entries(errores).filter(
      ([k]) =>
        !corregidos.some(
          (c) => c === k || c.startsWith(`${k}.`) || k.startsWith(`${c}.`),
        ),
    ),
  );

/** Primer valor de un parámetro de búsqueda, que puede llegar repetido. */
export const uno = (v?: string | string[]) =>
  (Array.isArray(v) ? v[0] : v) ?? "";

/** `ruta` si es de este sitio; si no, `otra`. Evita que un enlace ajeno mande a la persona a otro dominio. */
export function rutaPropia(ruta: string, otra = "/") {
  const base = "http://sitio.invalid";
  // Se resuelve como lo hará el navegador: «//x», «/\\x» y «/.//x» apuntan a otro dominio.
  const u = ruta.startsWith("/") ? URL.parse(ruta, base) : null;
  const propia = u?.origin === base ? u.pathname + u.search + u.hash : "//";
  return propia.startsWith("//") ? otra : propia;
}

/** Número de página de la URL, acotado para que no desborde el OFFSET de la consulta. */
export const leerPagina = (v: string) =>
  Math.min(10_000, Math.max(1, Number.parseInt(v, 10) || 1));

type Publicacion = {
  editorial: string | null;
  fechaPublicacion: string | null;
};

/** «Autor. Editorial, año.», solo con los datos que haya. */
export function cita(
  t: Publicacion & { autorPrincipal: string | null },
): string {
  const partes = [
    t.autorPrincipal,
    [t.editorial, t.fechaPublicacion].filter(Boolean).join(", "),
  ].filter((p): p is string => !!p);
  return partes.map((p) => (p.endsWith(".") ? p : `${p}.`)).join(" ");
}

/** Lugar, editorial y año; si se capturó un pie de imprenta, manda ese (Q17). */
export function pieDeImprenta(
  t: Publicacion & {
    lugarPublicacion: string | null;
    pieImprenta: string | null;
  },
): string {
  const publicacion = [t.editorial, t.fechaPublicacion]
    .filter(Boolean)
    .join(", ");
  return (
    t.pieImprenta ??
    [t.lugarPublicacion, publicacion].filter(Boolean).join(": ")
  );
}
