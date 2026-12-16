/** Cuadro de diálogo del sitio. Se abre con `showModal()` sobre `ref`; Escape lo cierra. */
export function Modal({
  ref,
  titulo,
  acciones,
  children,
}: {
  ref: React.Ref<HTMLDialogElement>;
  titulo: string;
  /** Botones; el primero recibe el foco al abrir, así que va primero el que no hace nada. */
  acciones: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <dialog ref={ref} aria-label={titulo} className="modal">
      <div className="modal-box">
        <p className="text-lg font-semibold">{titulo}</p>
        <div className="mt-2">{children}</div>
        <div className="modal-action">{acciones}</div>
      </div>
    </dialog>
  );
}
