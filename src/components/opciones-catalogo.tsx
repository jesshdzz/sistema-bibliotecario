/** Opción vacía + valores activos; el valor actual se conserva aunque se haya desactivado en la configuración. */
export function OpcionesCatalogo({
  lista,
  actual,
  vacia = "—",
}: {
  lista: { codigo: string; etiqueta: string; activo: boolean }[];
  actual?: string | null;
  vacia?: string;
}) {
  return (
    <>
      <option value="">{vacia}</option>
      {lista
        .filter((v) => v.activo || v.codigo === actual)
        .map((v) => (
          <option key={v.codigo} value={v.codigo}>
            {v.activo ? v.etiqueta : `${v.etiqueta} (inactivo)`}
          </option>
        ))}
    </>
  );
}
