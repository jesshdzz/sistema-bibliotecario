export function Modal({
  ref,
  titulo,
  encabezado,
  exito = false,
  acciones,
  onClose,
  children,
}: {
  ref: React.Ref<HTMLDialogElement>;
  titulo: string;
  encabezado?: React.ReactNode;
  exito?: boolean;
  acciones?: React.ReactNode;
  onClose?: () => void;
  children: React.ReactNode;
}) {
  return (
    <dialog ref={ref} aria-label={titulo} onClose={onClose} className="modal">
      <div
        className={`modal-box ${exito ? "border-t-6 border-t-success" : ""}`}
      >
        {encabezado ?? <p className="text-lg font-semibold">{titulo}</p>}
        <div className="mt-2">{children}</div>
        {acciones && <div className="modal-action">{acciones}</div>}
      </div>
    </dialog>
  );
}
