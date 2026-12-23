"use client";

import { useState } from "react";
import {
  Campo,
  Entrada,
  Grupo,
  Segmentado,
  Selector,
} from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { esTrabajador } from "@/lib/biblioteca";
import type { Carreras, Dominios } from "@/lib/registro";

const TIPOS = [
  ["alumno", "Alumno"],
  ["empleado", "Empleado"],
  ["profesor", "Profesor"],
  ["publico", "Externo"],
] as const;

export function CamposRegistro({
  dominios,
  carreras,
}: {
  dominios: Dominios;
  carreras: Carreras;
}) {
  const [tipo, setTipo] = useState<(typeof TIPOS)[number][0]>("publico");
  const [carrera, setCarrera] = useState("");
  const [semestre, setSemestre] = useState("");
  const semestreMax = carreras.get(carrera)?.semestreMax ?? 0;

  return (
    <>
      <Grupo etiqueta="Tipo de cuenta">
        <Segmentado
          name="tipoSolicitado"
          opciones={TIPOS}
          valor={tipo}
          onChange={(v) => setTipo(v as typeof tipo)}
        />
      </Grupo>
      {tipo !== "publico" && (
        <p className="aparece my-2 text-sm text-base-content/70">
          Tus datos se validan en ventanilla, mientras tanto tu cuenta es de
          tipo público (No puedes pedir préstamos para domicilio).
        </p>
      )}
      {tipo === "alumno" && (
        <div className="aparece">
          <Campo etiqueta="Matrícula">
            <EntradaRestringida
              admite="digitos"
              type="text"
              name="matricula"
              required
              mono
              pattern="[0-9]{10}"
              title="10 dígitos"
            />
          </Campo>
          <Campo etiqueta="Carrera">
            <Selector
              name="carrera"
              required
              value={carrera}
              onChange={(e) => {
                setCarrera(e.target.value);
                const max = carreras.get(e.target.value)?.semestreMax ?? 0;
                if (Number(semestre) > max) setSemestre("");
              }}
            >
              <option value="" disabled>
                Elige tu carrera
              </option>
              {[...carreras].map(([codigo, { etiqueta }]) => (
                <option key={codigo} value={codigo}>
                  {etiqueta}
                </option>
              ))}
            </Selector>
          </Campo>
          <Campo etiqueta="Semestre">
            <Selector
              name="semestre"
              required
              disabled={!carrera}
              value={semestre}
              onChange={(e) => setSemestre(e.target.value)}
            >
              <option value="" disabled>
                {carrera ? "Elige tu semestre" : "Elige primero tu carrera"}
              </option>
              {Array.from({ length: semestreMax }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Selector>
          </Campo>
        </div>
      )}
      {esTrabajador(tipo) && (
        <div className="aparece">
          <Campo etiqueta="Número de trabajador">
            <EntradaRestringida
              admite="digitos"
              type="text"
              name="numeroTrabajador"
              required
              mono
            />
          </Campo>
        </div>
      )}
      <Campo
        etiqueta="Correo electrónico"
        ayuda={
          tipo !== "publico"
            ? `Usa tu correo institucional (${dominios[esTrabajador(tipo) ? "trabajador" : tipo].map((d) => `@${d}`).join(" o ")}).`
            : undefined
        }
      >
        <Entrada
          type="email"
          name="email"
          required
          autoComplete="email"
          placeholder={
            tipo !== "publico" ? "nombre@gs.utm.mx" : "correo@email.com"
          }
        />
      </Campo>
    </>
  );
}
