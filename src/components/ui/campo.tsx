import type { ComponentProps } from "react";

/** Marca de obligatorio; el formulario debe explicar qué significa. */
export const Obligatorio = () => <span className="text-error">*</span>;

/** Si todos los controles `required` del formulario, o de una parte, tienen algo escrito, y cada `Grupo` obligatorio, algo marcado. El formato lo revisan el navegador, al enviar, y el servidor. */
export const requeridosLlenos = (form: HTMLElement) =>
  [...form.querySelectorAll<HTMLInputElement>(":required")].every(
    (c) => c.value.trim() !== "",
  ) &&
  [...form.querySelectorAll("[data-obligatorio]")].every((g) =>
    g.querySelector(":checked"),
  );

export function Campo({
  etiqueta,
  ayuda,
  error,
  nombre,
  obligatorio = false,
  children,
}: {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  /** Clave de su error en la acción, si no es el `name` del control (filas repetibles). */
  nombre?: string;
  obligatorio?: boolean;
  children: React.ReactNode;
}) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: viene del children
    <label
      className="fieldset"
      data-campo={nombre}
      data-error={error ? true : undefined}
    >
      <span className="fieldset-legend gap-1">
        {etiqueta}
        {obligatorio && <Obligatorio />}
      </span>
      {children}
      {ayuda && <span className="text-sm text-base-content/70">{ayuda}</span>}
      {error && <span className="text-sm text-error">{error}</span>}
    </label>
  );
}

const TAMANOS_ENTRADA = { sm: "input-sm", md: "", lg: "input-lg" } as const;
const TAMANOS_SELECTOR = { sm: "select-sm", md: "", lg: "select-lg" } as const;
const MONO = "font-mono text-[13px] font-medium";

type Comun = { tamano?: "sm" | "md" | "lg"; mono?: boolean };

// Sin `className` ocupan todo el ancho; con `className` el ancho lo decide quien llama.
export function Entrada({
  tamano = "md",
  mono = false,
  className = "w-full",
  ...props
}: Comun & ComponentProps<"input">) {
  return (
    <input
      {...props}
      className={`input ${TAMANOS_ENTRADA[tamano]} ${mono ? MONO : ""} ${className}`
        .replace(/\s+/g, " ")
        .trim()}
    />
  );
}

export function Selector({
  tamano = "md",
  mono = false,
  className = "w-full",
  ...props
}: Comun & ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={`select ${TAMANOS_SELECTOR[tamano]} ${mono ? MONO : ""} ${className}`
        .replace(/\s+/g, " ")
        .trim()}
    />
  );
}

export function AreaTexto(props: ComponentProps<"textarea">) {
  return <textarea {...props} className="textarea w-full" />;
}

/** Conjunto de radios o checkboxes con título. */
export function Grupo({
  etiqueta,
  nombre,
  obligatorio = false,
  error,
  children,
}: {
  etiqueta: string;
  /** Clave de su error en la acción, como en `Campo`. */
  nombre?: string;
  /** Hay que marcar al menos una opción. */
  obligatorio?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset
      className="fieldset"
      data-campo={nombre}
      data-obligatorio={obligatorio || undefined}
      data-error={error ? true : undefined}
    >
      <legend className="fieldset-legend gap-1">
        {etiqueta}
        {obligatorio && <Obligatorio />}
      </legend>
      {children}
      {error && <p className="text-sm text-error">{error}</p>}
    </fieldset>
  );
}

export function Opcion({
  tipo,
  etiqueta,
  ...props
}: { tipo: "radio" | "checkbox"; etiqueta: string } & Omit<
  ComponentProps<"input">,
  "type" | "className"
>) {
  return (
    <label className="flex items-center gap-2 py-1 text-sm">
      <input
        {...props}
        type={tipo}
        className={
          tipo === "radio"
            ? "radio radio-primary radio-sm"
            : "checkbox checkbox-primary checkbox-sm"
        }
      />
      {etiqueta}
    </label>
  );
}

/** Radios con aspecto de botones unidos. `valor` lo vuelve controlado. */
export function Segmentado({
  name,
  opciones,
  valor,
  onChange,
}: {
  name: string;
  opciones: readonly (readonly [string, string])[];
  valor?: string;
  onChange?: (valor: string) => void;
}) {
  return (
    <div className="join w-full">
      {opciones.map(([v, etiqueta]) => (
        <input
          key={v}
          type="radio"
          name={name}
          value={v}
          aria-label={etiqueta}
          checked={valor === undefined ? undefined : valor === v}
          onChange={onChange && (() => onChange(v))}
          className="join-item btn min-w-0 flex-auto px-1"
        />
      ))}
    </div>
  );
}
