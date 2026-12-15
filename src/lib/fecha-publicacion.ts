// Año de 4 dígitos (no posterior al siguiente), «c1991» o «s.f.».
export function fechaPublicacionValida(fecha: string, ahora = new Date()) {
  const anio = /^c?(\d{4})$/.exec(fecha)?.[1];
  return (
    fecha === "s.f." || (!!anio && Number(anio) <= ahora.getFullYear() + 1)
  );
}
