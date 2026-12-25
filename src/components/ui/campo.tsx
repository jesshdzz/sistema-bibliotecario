import type { ComponentProps } from "react";

export const Obligatorio = () => <span className="text-error">*</span>;

export const requeridosLlenos = (form: HTMLElement) =>
  [...form.querySelectorAll<HTMLInputElement>(":required")].every(
    (c) => c.value.trim() !== "",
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

export function Grupo({
  etiqueta,
  nombre,
  error,
  children,
}: {
  etiqueta: string;
  nombre?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset
      className="fieldset"
      data-campo={nombre}
      data-error={error ? true : undefined}
    >
      <legend className="fieldset-legend gap-1">{etiqueta}</legend>
      {children}
      {error && <p className="text-sm text-error">{error}</p>}
    </fieldset>
  );
}

export function Opcion({
  tipo,
  etiqueta,
  tarjeta = false,
  ...props
}: {
  tipo: "radio" | "checkbox";
  etiqueta: React.ReactNode;
  tarjeta?: boolean;
} & Omit<ComponentProps<"input">, "type" | "className">) {
  return (
    <label
      className={
        tarjeta
          ? "flex items-center gap-3 rounded-field border border-base-content/50 bg-base-100 px-4 py-3 transition-colors not-has-disabled:cursor-pointer not-has-disabled:hover:border-primary has-checked:border-primary has-checked:bg-primary/5 has-disabled:border-dashed has-disabled:bg-transparent has-disabled:text-base-content/70"
          : "flex items-center gap-2 py-1 text-sm"
      }
    >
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

export function Interruptores<T extends string | number>({
  opciones,
  puestos,
  alAlternar,
}: {
  opciones: readonly (readonly [T, string, string?])[];
  puestos: readonly T[];
  alAlternar: (valor: T) => void;
}) {
  return (
    <div className="join">
      {opciones.map(([valor, texto, nombre]) => {
        const puesto = puestos.includes(valor);
        return (
          <button
            key={valor}
            type="button"
            aria-pressed={puesto}
            aria-label={nombre}
            onClick={() => alAlternar(valor)}
            className={`join-item btn px-3 ${puesto ? "btn-primary not-first:border-l-primary-content/60" : ""}`}
          >
            {texto}
          </button>
        );
      })}
    </div>
  );
}
