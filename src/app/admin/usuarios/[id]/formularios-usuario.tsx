"use client";

import { useState } from "react";
import {
  BotonEnviar,
  CampoAccion,
  FormularioAccion,
} from "@/components/formulario-accion";
import { Grupo, Opcion, Selector } from "@/components/ui/campo";
import { EntradaRestringida } from "@/components/ui/entrada-restringida";
import { esTrabajador, ROLES, TIPOS_USUARIO } from "@/lib/biblioteca";
import type { Carreras } from "@/lib/registro";
import type { FilaUsuario, Rol, TipoUsuario } from "@/lib/usuarios";
import { entregarCredencial } from "../../prestamos/acciones";
import { cambiarRol, validarTipo } from "../acciones";

/** El bibliotecario corrige lo declarado contra la credencial y valida el tipo (RF-57). */
export function ValidarTipo({
  usuario,
  carreras,
}: {
  usuario: FilaUsuario;
  carreras: Carreras;
}) {
  const [tipo, setTipo] = useState<TipoUsuario>(usuario.tipoSolicitado);
  return (
    <FormularioAccion
      accion={validarTipo}
      // Lo declarado se puede validar tal cual.
      exigirCambios={usuario.tipoSolicitado === usuario.tipoUsuario}
    >
      <input type="hidden" name="id" value={usuario.id} />
      <Grupo etiqueta="Tipo">
        <div className="flex flex-wrap gap-x-6">
          {(Object.entries(TIPOS_USUARIO) as [TipoUsuario, string][]).map(
            ([valor, etiqueta]) => (
              <Opcion
                key={valor}
                tipo="radio"
                name="tipoSolicitado"
                value={valor}
                etiqueta={etiqueta}
                checked={tipo === valor}
                onChange={() => setTipo(valor)}
              />
            ),
          )}
        </div>
      </Grupo>
      {tipo === "alumno" && (
        <div className="grid gap-x-4 sm:grid-cols-3">
          <CampoAccion nombre="matricula" etiqueta="Matrícula" obligatorio>
            <EntradaRestringida
              admite="digitos"
              mono
              name="matricula"
              required
              pattern="[0-9]{10}"
              title="10 dígitos"
              defaultValue={usuario.matricula ?? ""}
            />
          </CampoAccion>
          <CampoAccion nombre="carrera" etiqueta="Carrera" obligatorio>
            <Selector
              name="carrera"
              required
              defaultValue={usuario.carrera ?? ""}
            >
              <option value="">—</option>
              {[...carreras].map(([codigo, c]) => (
                <option key={codigo} value={codigo}>
                  {c.etiqueta}
                </option>
              ))}
            </Selector>
          </CampoAccion>
          <CampoAccion nombre="semestre" etiqueta="Semestre" obligatorio>
            <EntradaRestringida
              admite="digitos"
              name="semestre"
              required
              type="number"
              min={1}
              defaultValue={usuario.semestre ?? ""}
            />
          </CampoAccion>
        </div>
      )}
      {esTrabajador(tipo) && (
        <CampoAccion
          nombre="numeroTrabajador"
          etiqueta="Número de trabajador"
          obligatorio
        >
          <EntradaRestringida
            admite="digitos"
            mono
            name="numeroTrabajador"
            required
            defaultValue={usuario.numeroTrabajador ?? ""}
            className="w-full sm:w-64"
          />
        </CampoAccion>
      )}
      <div className="mt-4 flex justify-end">
        <BotonEnviar>Validar tipo</BotonEnviar>
      </div>
    </FormularioAccion>
  );
}

/** Solo el administrador cambia roles (RF-05). */
export function CambiarRol({ id, rol }: { id: string; rol: Rol }) {
  return (
    <FormularioAccion accion={cambiarRol}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-col gap-x-4 sm:flex-row sm:items-start">
        <CampoAccion nombre="rol" etiqueta="Rol">
          <Selector name="rol" defaultValue={rol} className="w-full sm:w-72">
            {(Object.entries(ROLES) as [Rol, string][]).map(([valor, e]) => (
              <option key={valor} value={valor}>
                {e}
              </option>
            ))}
          </Selector>
        </CampoAccion>
        <div className="mt-2 sm:mt-10">
          <BotonEnviar>Cambiar rol</BotonEnviar>
        </div>
      </div>
    </FormularioAccion>
  );
}

/** Se quedó en la biblioteca al cerrar el préstamo, por ejemplo porque devolvió otra persona (P15). */
export function CredencialPendiente({
  usuarioId,
  prestamoId,
  folio,
}: {
  usuarioId: string;
  prestamoId: string;
  folio: number;
}) {
  return (
    <FormularioAccion
      accion={entregarCredencial}
      exigirCambios={false}
      className="flex flex-wrap items-center justify-between gap-4"
    >
      <input type="hidden" name="usuario" value={usuarioId} />
      <input type="hidden" name="prestamo" value={prestamoId} />
      <p>Su credencial está en la biblioteca desde el préstamo {folio}.</p>
      <BotonEnviar>Marcar como entregada</BotonEnviar>
    </FormularioAccion>
  );
}
