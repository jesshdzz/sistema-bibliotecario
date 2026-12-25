"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CampoAccion, FormularioAccion } from "@/components/formulario-accion";
import { Alerta } from "@/components/ui/alerta";
import { Boton } from "@/components/ui/boton";
import { Entrada, Opcion } from "@/components/ui/campo";
import { Insignia } from "@/components/ui/insignia";
import { InsigniaEstado } from "@/components/ui/insignia-estado";
import { Dato } from "@/components/ui/pagina";
import { Mono } from "@/components/ui/tabla";
import { Tarjeta } from "@/components/ui/tarjeta";
import {
  fechaHora,
  fechaHoraLarga,
  MODALIDADES,
  type Prestamo,
  textoRetraso,
} from "@/lib/biblioteca";
import { devolver } from "../prestamos/acciones";
import {
  BotonMostrador,
  CampoEscaneo,
  Mostrador,
  volverAlEscaneo,
} from "../prestamos/mostrador";

type Marca = { marcado?: boolean; danado?: boolean; nota?: string };
type Aviso = { texto: string; desconocido?: boolean };

const libros = (n: number) => `${n} ${n === 1 ? "libro" : "libros"}`;

export function PanelDevolucion({
  prestamo,
  escaneados,
  avisos,
  children,
}: {
  prestamo?: Prestamo;
  escaneados: string[];
  avisos: Aviso[];
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [revisando, revisar] = useTransition();
  const pedidos = useRef<string[]>([]);
  const [marcas, setMarcas] = useState<Record<string, Marca>>({});
  const marcar = (id: string, cambio: Marca) =>
    setMarcas((m) => ({ ...m, [id]: { ...m[id], ...cambio } }));

  const id = prestamo?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: al abrir o cerrar un préstamo, lo que tenía el cursor ya no está.
  useEffect(volverAlEscaneo, [id]);

  const faltan = prestamo?.titulos.filter((t) => !t.devueltoEn) ?? [];
  const marcados = faltan.filter(
    (t) => marcas[t.id]?.marcado ?? escaneados.includes(t.codigoBarras),
  );

  function buscar(...utms: string[]) {
    pedidos.current = [
      ...(revisando ? pedidos.current : marcados.map((t) => t.codigoBarras)),
      ...utms,
    ];
    const p = new URLSearchParams();
    if (prestamo) p.set("folio", String(prestamo.folio));
    for (const utm of new Set(pedidos.current)) p.append("utm", utm);
    revisar(() => router.replace(`?${p}`, { scroll: false }));
  }

  function alEscanear(utm: string) {
    const suyo = faltan.find((t) => t.codigoBarras === utm);
    if (!suyo) return buscar(utm);
    marcar(suyo.id, { marcado: true });
    if (avisos.length) buscar(utm);
  }

  return (
    <Mostrador>
      <Tarjeta className="p-4">
        <CampoEscaneo boton="Buscar" alEscanear={alEscanear} />
        {avisos.length > 0 && (
          <Alerta tono="warning" className="aparece mt-3">
            {avisos.map(({ texto, desconocido }) => (
              <span key={texto} className="block">
                {texto}
                {desconocido && (
                  <>
                    {" "}
                    <Link href="/admin/catalogo" className="link">
                      Buscarlo en Libros
                    </Link>
                  </>
                )}
              </span>
            ))}
          </Alerta>
        )}
      </Tarjeta>

      {!prestamo ? (
        children
      ) : (
        <Tarjeta acento="primary" elemento="section" className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 className="text-2xl font-bold">Préstamo</h2>
            <div className="flex items-center gap-2">
              <InsigniaEstado estado={prestamo.estado} />
              {prestamo.estado === "vencido" && (
                <Insignia color="error">
                  {textoRetraso(prestamo.venceEn)}
                </Insignia>
              )}
            </div>
          </div>
          <dl className="mt-4 grid gap-4 border-t border-base-300 pt-4 sm:grid-cols-2">
            <Dato etiqueta="Folio" mono>
              {prestamo.folio}
            </Dato>
            <Dato etiqueta="Modalidad">{MODALIDADES[prestamo.modalidad]}</Dato>
            <Dato etiqueta="Persona" destacado>
              {prestamo.usuario.nombre}
              {prestamo.usuario.matricula && (
                <span className="block font-normal">
                  <Mono>{prestamo.usuario.matricula}</Mono>
                </span>
              )}
            </Dato>
            <Dato
              etiqueta={prestamo.estado === "vencido" ? "Venció" : "Vence"}
              destacado
            >
              {prestamo.venceEn && fechaHoraLarga(prestamo.venceEn)}
            </Dato>
          </dl>

          <FormularioAccion
            key={prestamo.id}
            accion={devolver}
            exigirCambios={false}
            className="mt-6"
          >
            <input type="hidden" name="prestamo" value={prestamo.id} />
            <ul className="divide-y divide-base-300 border-y border-base-300">
              {prestamo.titulos.map((t) =>
                t.devueltoEn ? (
                  <li key={t.id} className="py-3 text-base-content/70">
                    <Mono>{t.codigoBarras}</Mono> {t.titulo}
                    <span className="block text-sm">
                      Devuelto el {fechaHora(t.devueltoEn)}
                    </span>
                  </li>
                ) : (
                  <Libro
                    key={t.id}
                    libro={t}
                    marca={{
                      ...marcas[t.id],
                      marcado: marcados.includes(t),
                    }}
                    marcar={(cambio) => marcar(t.id, cambio)}
                  />
                ),
              )}
            </ul>
            {prestamo.credencialRetenida &&
              marcados.length === faltan.length && (
                <div className="aparece mt-3">
                  <Opcion
                    tipo="checkbox"
                    name="credencial"
                    value="1"
                    etiqueta="Se le entregó su credencial"
                  />
                </div>
              )}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p aria-live="polite">
                {marcados.length === faltan.length
                  ? "Con esto se cierra el préstamo."
                  : faltan.length - marcados.length === 1
                    ? "Queda 1 libro por devolver."
                    : `Quedan ${libros(faltan.length - marcados.length)} por devolver.`}
              </p>
              <div className="flex flex-wrap-reverse gap-2">
                <Boton href="/admin/devoluciones" variante="texto">
                  Cancelar
                </Boton>
                <BotonMostrador
                  bloqueo={
                    marcados.length ? undefined : "Marca al menos un libro."
                  }
                  revisando={revisando}
                  ocupado="Registrando…"
                >
                  {marcados.length
                    ? `Registrar devolución de ${libros(marcados.length)}`
                    : "Registrar devolución"}
                </BotonMostrador>
              </div>
            </div>
          </FormularioAccion>
        </Tarjeta>
      )}
    </Mostrador>
  );
}

function Libro({
  libro: { id, titulo, codigoBarras },
  marca: { marcado = false, danado = false, nota = "" },
  marcar,
}: {
  libro: Prestamo["titulos"][number];
  marca: Marca;
  marcar: (cambio: Marca) => void;
}) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-6 gap-y-1 py-3">
      <Opcion
        tipo="checkbox"
        name="item"
        value={id}
        checked={marcado}
        onChange={(e) => marcar({ marcado: e.currentTarget.checked })}
        etiqueta={
          <span className="text-base">
            <Mono>{codigoBarras}</Mono>{" "}
            <span className="font-medium">{titulo}</span>
          </span>
        }
      />
      {marcado && (
        <fieldset className="aparece flex gap-x-4">
          <legend className="sr-only">Estado de {titulo}</legend>
          {(
            [
              ["bueno", "Bueno", !danado],
              ["danado", "Dañado", danado],
            ] as const
          ).map(([valor, etiqueta, puesto]) => (
            <Opcion
              key={valor}
              tipo="radio"
              name={`items.${id}.condicion`}
              value={valor}
              etiqueta={etiqueta}
              checked={puesto}
              onChange={() => marcar({ danado: valor === "danado" })}
            />
          ))}
        </fieldset>
      )}
      {marcado && danado && (
        <div className="aparece basis-full">
          <CampoAccion
            nombre={`items.${id}.nota`}
            etiqueta="¿Qué daño tiene?"
            obligatorio
          >
            <Entrada
              name={`items.${id}.nota`}
              required
              maxLength={500}
              autoComplete="off"
              value={nota}
              onChange={(e) => marcar({ nota: e.currentTarget.value })}
            />
          </CampoAccion>
        </div>
      )}
    </li>
  );
}
