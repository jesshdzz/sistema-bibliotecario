const enUtc = (opciones: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("es-MX", { ...opciones, timeZone: "UTC" });
const FECHA_LARGA = enUtc({ dateStyle: "long" });
const MES = enUtc({ month: "long" });
const DIA_MES = enUtc({ day: "numeric", month: "long" });

export function sumarDias(fecha: string, n: number): string {
  const d = new Date(`${fecha}T00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function sumarMeses(mes: string, n: number): string {
  const d = new Date(`${mes}-01T00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
}

/** «Diciembre 2026». */
export function textoMes(mes: string): string {
  const nombre = MES.format(new Date(`${mes}-01`));
  return `${nombre[0].toUpperCase()}${nombre.slice(1)} ${mes.slice(0, 4)}`;
}

/** «11 de enero». */
export const textoDiaMes = (fecha: string) => DIA_MES.format(new Date(fecha));

/** «Del 21 de diciembre de 2026 al 8 de enero de 2027», o la fecha sola si es un día. */
export function textoRango(del: string, al: string): string {
  const [inicio, fin] = [del, al].map((f) => FECHA_LARGA.format(new Date(f)));
  return del === al ? inicio : `Del ${inicio} al ${fin}`;
}

/** Semanas de lunes a domingo; `null` donde el día es de otro mes. */
export function semanasDe(mes: string): (string | null)[][] {
  const primero = `${mes}-01`;
  const huecos = (new Date(primero).getUTCDay() + 6) % 7;
  const semanas: (string | null)[][] = [];
  for (
    let lunes = sumarDias(primero, -huecos);
    lunes.slice(0, 7) <= mes;
    lunes = sumarDias(lunes, 7)
  )
    semanas.push(
      Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)).map((f) =>
        f.startsWith(mes) ? f : null,
      ),
    );
  return semanas;
}
