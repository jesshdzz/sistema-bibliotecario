import Link from "next/link";
import { type ComponentProps, useId } from "react";
import { Cargando } from "./cargando";
import { Pista } from "./pista";

type Variante = "solido" | "contorno" | "texto";
type Color = "primary" | "secondary" | "accent" | "error" | "neutral";
type Tamano = "xs" | "sm" | "md" | "lg";

type Estilo = {
  variante?: Variante;
  color?: Color;
  tamano?: Tamano;
  anchoCompleto?: boolean;
  className?: string;
};

const SOLIDO: Record<Color, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  accent: "btn-accent",
  error: "btn-error",
  neutral: "btn-neutral",
};
const CONTORNO: Record<Color, string> = {
  primary: "btn-outline btn-primary",
  secondary: "btn-outline btn-secondary",
  accent: "btn-outline btn-accent",
  error: "btn-outline btn-error",
  neutral: "btn-outline btn-neutral",
};
const TAMANOS: Record<Tamano, string> = {
  xs: "btn-xs whitespace-nowrap",
  sm: "btn-sm",
  md: "",
  lg: "btn-lg",
};

export function clasesBoton({
  variante = "solido",
  color = "primary",
  tamano = "md",
  anchoCompleto = false,
  className = "",
}: Estilo) {
  const aspecto =
    variante === "solido"
      ? SOLIDO[color]
      : variante === "contorno"
        ? CONTORNO[color]
        : color === "error"
          ? "btn-ghost text-error"
          : "btn-ghost";
  return `btn ${aspecto} ${TAMANOS[tamano]} ${anchoCompleto ? "w-full" : ""} ${className}`
    .replace(/\s+/g, " ")
    .trim();
}

export type PropsBoton = Estilo & {
  pista?: string;
  bloqueo?: string;
  ocupado?: string;
} & (
    | (Omit<ComponentProps<"button">, "className"> & { href?: undefined })
    | (Omit<ComponentProps<typeof Link>, "className" | "href"> & {
        href: string;
      })
  );

export function Boton({
  variante,
  color,
  tamano,
  anchoCompleto,
  className,
  bloqueo,
  ocupado,
  pista,
  ...props
}: PropsBoton) {
  const id = useId();
  const texto = bloqueo ?? pista;
  const comun = {
    className: clasesBoton({
      variante,
      color,
      tamano,
      anchoCompleto,
      className,
    }),
    ...(texto && { "aria-describedby": id }),
  };
  const control = bloqueo ? (
    <button type="submit" formMethod="dialog" aria-disabled {...comun}>
      {props.children}
    </button>
  ) : props.href !== undefined ? (
    <Link {...props} {...comun} />
  ) : (
    <button
      {...props}
      type={props.type ?? "button"}
      disabled={props.disabled || !!ocupado}
      {...comun}
    >
      {ocupado ? (
        <>
          <Cargando />
          {ocupado}
        </>
      ) : (
        props.children
      )}
    </button>
  );
  return texto ? (
    <Pista id={id} texto={texto}>
      {control}
    </Pista>
  ) : (
    control
  );
}
