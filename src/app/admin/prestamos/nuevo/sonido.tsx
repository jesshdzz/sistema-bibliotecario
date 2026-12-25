"use client";

import { useSyncExternalStore } from "react";
import { Boton } from "@/components/ui/boton";
import { Icono } from "./piezas";

const CLAVE = "prestamo.sin-sonido";
const oyentes = new Set<() => void>();
const conSonido = () => localStorage.getItem(CLAVE) === null;

let audio: AudioContext | undefined;

export function suena(resultado: "bien" | "mal") {
  if (!conSonido()) return;
  audio ??= new AudioContext();
  const contexto = audio;
  const nota = (tono: number, desde: number, dura: number) => {
    const inicio = contexto.currentTime + desde;
    const oscilador = contexto.createOscillator();
    const volumen = contexto.createGain();
    oscilador.type = resultado === "bien" ? "sine" : "square";
    oscilador.frequency.value = tono;
    volumen.gain.setValueAtTime(resultado === "bien" ? 0.18 : 0.06, inicio);
    volumen.gain.exponentialRampToValueAtTime(0.001, inicio + dura);
    oscilador.connect(volumen).connect(contexto.destination);
    oscilador.start(inicio);
    oscilador.stop(inicio + dura);
  };
  if (resultado === "bien") nota(1180, 0, 0.12);
  else {
    nota(230, 0, 0.13);
    nota(190, 0.17, 0.2);
  }
}

export function BotonSonido() {
  const puesto = useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    conSonido,
    () => true,
  );
  return (
    <Boton
      variante="texto"
      tamano="sm"
      className="max-sm:-ml-3"
      onClick={() => {
        if (puesto) localStorage.setItem(CLAVE, "1");
        else localStorage.removeItem(CLAVE);
        for (const avisar of oyentes) avisar();
        suena("bien");
      }}
    >
      <Icono nombre={puesto ? "sonido" : "silencio"} className="size-5" />
      {puesto ? "Con sonido" : "Sin sonido"}
    </Boton>
  );
}
