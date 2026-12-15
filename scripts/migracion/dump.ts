export type Valor = string | null;

/** Lee una fila `(v1, v2, ...)` empezando justo después del `(`; devuelve los valores y la posición siguiente. */
export function leerFila(s: string, pos: number): [Valor[], number] {
  const valores: Valor[] = [];
  let i = pos;
  for (;;) {
    while (s[i] === " ") i++;
    let v: string;
    if (s[i] === "'") {
      // standard_conforming_strings = off: `\x` es el carácter siguiente literal y `''` es comilla
      let r = "";
      i++;
      for (;;) {
        const c = s[i++];
        if (c === "\\") r += s[i++];
        else if (c !== "'") r += c;
        else if (s[i] === "'") r += s[i++];
        else break;
      }
      v = r;
    } else {
      const ini = i;
      while (s[i] !== "," && s[i] !== ")") i++;
      v = s.slice(ini, i);
      if (v.trim() === "NULL") v = "";
    }
    valores.push(v.trim() || null);
    while (s[i] === " ") i++;
    if (s[i++] === ")") return [valores, i];
  }
}
