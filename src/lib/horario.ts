import { MODALIDADES, type Modalidad, textoDias } from "./biblioteca";
import type { Parametros } from "./parametros";

export type Bloque = Parametros["biblioteca.horario"][number];
/** `ventana`: minutos para recoger, iguales todos los días. */
export type EstadoHorario = { bloques: Bloque[]; ventana: number };
/** Lo que se arrastra: el día completo o uno de sus tres bordes. */
export type Modo = "todo" | "desde" | "hasta" | "fin";

const PASO = 10;
const PASO_VENTANA = 5;
export const minutos = (hora: string) =>
  Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
export const hora = (min: number) =>
  [Math.floor(min / 60), min % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const entre = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);
const ajustar = (v: number, paso: number) => Math.round(v / paso) * paso;

export const inicioEje = (bloques: Bloque[]) =>
  Math.min(
    6 * 60,
    ...bloques
      .filter((b) => b.desde)
      .map((b) => Math.floor(minutos(b.desde) / 120) * 120),
  );
export const FIN_EJE = 24 * 60;

export const finSolicitudes = ({ fin }: Bloque, ventana: number) =>
  hora(Math.max(0, minutos(fin) - ventana));

export const bloqueDe = (bloques: Bloque[], dia: number) =>
  bloques.find((b) => b.dias.includes(dia));

export const cambiarBloque = (
  bloques: Bloque[],
  dia: number,
  cambio: Partial<Bloque>,
) => bloques.map((b) => (b.dias.includes(dia) ? { ...b, ...cambio } : b));

export function mover(
  { bloques, ventana }: EstadoHorario,
  dia: number,
  modo: Modo,
  delta: number,
): EstadoHorario {
  const b = bloqueDe(bloques, dia);
  if (!b) return { bloques, ventana };
  if (modo === "hasta") {
    const abierto = bloques
      .filter((x) => x.desde && x.fin)
      .map((x) => minutos(x.fin) - minutos(x.desde));
    const max = Math.max(PASO_VENTANA, Math.min(...abierto) - PASO);
    const nueva = ajustar(ventana - delta, PASO_VENTANA);
    return { bloques, ventana: entre(nueva, PASO_VENTANA, max) };
  }
  let desde = minutos(b.desde);
  let fin = minutos(b.fin);
  const primera = Math.min(6 * 60, desde);
  const ultima = Math.max(FIN_EJE - PASO, fin);
  if (modo === "todo") {
    const d = entre(ajustar(delta, PASO), primera - desde, ultima - fin);
    desde += d;
    fin += d;
  } else if (modo === "desde") {
    const max = Math.max(primera, fin - ventana - PASO);
    desde = entre(ajustar(desde + delta, PASO), primera, max);
  } else {
    const min = Math.min(ultima, desde + ventana + PASO);
    fin = entre(ajustar(fin + delta, PASO), min, ultima);
  }
  return {
    bloques: cambiarBloque(bloques, dia, {
      desde: hora(desde),
      fin: hora(fin),
    }),
    ventana,
  };
}

const TODAS = Object.keys(MODALIDADES) as Modalidad[];
const conDia = (dias: number[], dia: number) => [...dias, dia].sort();

export const cerrarDia = (bloques: Bloque[], dia: number) =>
  bloques
    .map((b) => ({ ...b, dias: b.dias.filter((d) => d !== dia) }))
    .filter((b) => b.dias.length);

export const abrirDia = (
  bloques: Bloque[],
  dia: number,
  desde: string,
  fin: string,
): Bloque[] => [...bloques, { dias: [dia], desde, fin, modalidades: TODAS }];

export function dibujarDia(
  { bloques, ventana }: EstadoHorario,
  dia: number,
  de: number,
  a: number,
): EstadoHorario {
  const ultima = FIN_EJE - PASO;
  const primera = inicioEje(bloques);
  const inicio = entre(ajustar(de, PASO), primera, ultima);
  const otro = entre(ajustar(a, PASO), primera, ultima);
  const minimo = ventana + PASO;
  const [desde, fin] =
    otro < inicio
      ? [Math.max(primera, Math.min(otro, inicio - minimo)), inicio]
      : [inicio, Math.min(ultima, Math.max(otro, inicio + minimo))];
  return { bloques: abrirDia(bloques, dia, hora(desde), hora(fin)), ventana };
}

export function separar(bloques: Bloque[], dia: number): Bloque[] {
  const b = bloqueDe(bloques, dia);
  return b ? [...cerrarDia(bloques, dia), { ...b, dias: [dia] }] : bloques;
}

export function alternarDia(bloques: Bloque[], deDia: number, dia: number) {
  const b = bloqueDe(bloques, deDia);
  if (!b || b.dias.includes(dia)) return cerrarDia(bloques, dia);
  return cambiarBloque(cerrarDia(bloques, dia), deDia, {
    dias: conDia(b.dias, dia),
  });
}

const clave = ({ desde, fin, modalidades }: Bloque) =>
  [desde, fin, ...[...modalidades].sort()].join();

export function unirIguales(bloques: Bloque[], dia: number): Bloque[] {
  const b = bloqueDe(bloques, dia);
  if (!b) return bloques;
  const iguales = bloques.filter((x) => clave(x) === clave(b));
  if (iguales.length < 2) return bloques;
  const unido = { ...b, dias: iguales.flatMap((x) => x.dias).sort() };
  return bloques.flatMap((x) =>
    x === iguales[0] ? unido : iguales.includes(x) ? [] : x,
  );
}

export function alternarModalidad(
  bloques: Bloque[],
  dia: number,
  modalidad: Modalidad,
) {
  const actuales = bloqueDe(bloques, dia)?.modalidades ?? [];
  return cambiarBloque(bloques, dia, {
    modalidades: TODAS.filter(
      (m) => (m === modalidad) !== actuales.includes(m),
    ),
  });
}

export function erroresHorario({ bloques, ventana }: EstadoHorario): string[] {
  if (!bloques.length) return ["Abre al menos un día."];
  return bloques.flatMap((b) => {
    const error =
      !b.desde || !b.fin
        ? "faltan horas."
        : !b.modalidades.length
          ? "elige al menos una modalidad."
          : b.fin <= b.desde
            ? "el cierre debe ser después de abrir."
            : minutos(b.fin) - minutos(b.desde) <= ventana
              ? `debe abrir más de ${ventana} minutos, que son los que se dan para recoger.`
              : "";
    return error ? `${textoDias(b.dias)}: ${error}` : [];
  });
}
