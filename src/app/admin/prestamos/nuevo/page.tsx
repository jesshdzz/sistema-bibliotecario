import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Boton } from "@/components/ui/boton";
import { Encabezado } from "@/components/ui/pagina";
import {
  cuandoVence,
  ESTADOS_VIVOS,
  leerFolio,
  MODALIDADES,
  type Modalidad,
  type Prestamo,
  TIPOS_USUARIO,
  textoRetraso,
  todos,
  uno,
} from "@/lib/biblioteca";
import { sumarDias } from "@/lib/calendario";
import { getCarreras } from "@/lib/carreras";
import { leerUtm } from "@/lib/formatos";
import { getParametro, getParametros } from "@/lib/parametros";
import { fechaLocal } from "@/lib/plazos";
import {
  bloqueoEjemplar,
  bloqueoModalidad,
  credencialPendiente,
  librosPorUtm,
  listarPrestamos,
  prestamoPorDevolver,
  preverEntregas,
  revisarEscaneo,
} from "@/lib/prestamos";
import { exigir } from "@/lib/sesion";
import {
  obtenerUsuario,
  personaPorMatricula,
  resumenUsuario,
} from "@/lib/usuarios";
import { type OpcionModalidad, PanelPrestamo } from "./panel";
import { PasoPersona } from "./persona";
import {
  Columnas,
  PapeletaVacia,
  Paso,
  PasoPersonaHecho,
  Pasos,
  type Persona,
  Resultado,
} from "./piezas";
import { ResumenEntrega } from "./resumen";
import { BotonSonido } from "./sonido";

export const metadata: Metadata = { title: "Nuevo préstamo" };

export default async function NuevoPrestamo({
  searchParams,
}: PageProps<"/admin/prestamos/nuevo">) {
  await exigir("personal");
  const sp = await searchParams;
  const id = uno(sp.usuario);
  const entregado = leerFolio(uno(sp.entregado));
  return (
    <>
      <Encabezado
        titulo="Nuevo préstamo"
        volver="/admin/prestamos"
        accion={<BotonSonido />}
      />
      {id ? (
        <Prestar
          id={id}
          pedida={uno(sp.modalidad)}
          utms={todos(sp.utm).map(leerUtm).filter(Boolean)}
        />
      ) : (
        <>
          <PasoPersona maximo={await getParametro("prestamo.max_libros")} />
          {entregado && <Entregado folio={entregado} />}
        </>
      )}
    </>
  );
}

async function Entregado({ folio }: { folio: number }) {
  const p = await prestamoPorDevolver(folio);
  if (!p?.venceEn) return null;
  const utms = p.titulos.map((t) => t.codigoBarras);
  const libros = await librosPorUtm(utms);
  return (
    <ResumenEntrega
      folio={p.folio}
      nombre={p.usuario.nombre}
      numero={p.usuario.matricula}
      modalidad={p.modalidad}
      libros={libros
        .map(({ numeroUtm, titulo, autor, signatura }) => ({
          numeroUtm,
          titulo,
          autor,
          signatura,
        }))
        .sort((a, b) => utms.indexOf(a.numeroUtm) - utms.indexOf(b.numeroUtm))}
      vence={cuandoVence(p.venceEn).frase}
      credencial={p.credencialRetenida}
    />
  );
}

async function Prestar({
  id,
  pedida,
  utms,
}: {
  id: string;
  pedida: string;
  utms: string[];
}) {
  const u = await obtenerUsuario(id);
  if (!u) notFound();
  const [carreras, parametros, vigentes, pendiente, encontrados] =
    await Promise.all([
      getCarreras(u.carrera),
      getParametros(),
      listarPrestamos({ usuarioId: id, estados: ESTADOS_VIVOS }),
      credencialPendiente(id),
      librosPorUtm(utms),
    ]);
  const maximo = parametros["prestamo.max_libros"];
  const persona: Persona = {
    nombre: u.nombre,
    numero: u.matricula ?? u.numeroTrabajador ?? "",
    detalle: resumenUsuario(
      { ...u, matricula: null, numeroTrabajador: null },
      carreras,
      u.tipoUsuario,
    ),
  };
  const sinValidar = u.tipoSolicitado !== u.tipoUsuario;
  const nota = sinValidar && (
    <p className="text-base-content/70">
      Se registró como {TIPOS_USUARIO[u.tipoSolicitado]} y falta validar su
      credencial: por ahora se le presta como {TIPOS_USUARIO[u.tipoUsuario]}.{" "}
      <Link href={`/admin/usuarios/${u.id}`} className="link">
        Validarla ahora
      </Link>
    </p>
  );

  const [vigente] = vigentes.filas;
  if (vigente)
    return (
      <NoSePuede
        persona={persona}
        nota={nota}
        maximo={maximo}
        porque="Primero debe devolver lo que tiene."
        detalle={loQueTiene(vigente)}
      >
        <Boton href={`/admin/devoluciones?folio=${vigente.folio}`} tamano="sm">
          Registrar su devolución
        </Boton>
      </NoSePuede>
    );
  const permitidas = parametros["usuarios.modalidades_por_tipo"];
  const suyas = permitidas[u.tipoUsuario];
  if (!suyas.length)
    return (
      <NoSePuede
        persona={persona}
        nota={nota}
        maximo={maximo}
        porque="Esta cuenta no puede pedir libros."
        detalle={`Una cuenta de tipo ${TIPOS_USUARIO[u.tipoUsuario]} no puede pedir libros.`}
      />
    );

  const modalidad = suyas.find((m) => m === pedida);
  const { libros, avisos } = revisarEscaneo(utms, encontrados, maximo);
  const plazos = await preverEntregas(u.tipoUsuario, parametros);
  const eligeFecha = (m: Modalidad) =>
    u.tipoUsuario === "profesor" && m === "domicilio";
  const opciones = (Object.keys(MODALIDADES) as Modalidad[]).map(
    (m): OpcionModalidad => {
      const noPuede = bloqueoModalidad(u.tipoUsuario, m, permitidas);
      if (noPuede)
        return {
          modalidad: m,
          bloqueo:
            sinValidar && permitidas[u.tipoSolicitado].includes(m)
              ? "Hay que validar su credencial."
              : noPuede,
        };
      const plazo = plazos[m];
      if ("error" in plazo) return { modalidad: m, bloqueo: plazo.error };
      const estorba = libros.find((l) => bloqueoEjemplar(l, m));
      return {
        modalidad: m,
        vence: eligeFecha(m)
          ? undefined
          : cuandoVence(plazo.fecha.toISOString()),
        bloqueo: estorba && bloqueoEjemplar(estorba, m),
        estorba: estorba?.numeroUtm,
      };
    },
  );
  const errores = suyas.map((m) => plazos[m]);
  const [primero] = errores;
  const hoy = fechaLocal(new Date());

  return (
    <PanelPrestamo
      key={u.id}
      usuarioId={u.id}
      persona={persona}
      nota={nota}
      opciones={opciones}
      modalidad={modalidad}
      libros={libros.map((l) => ({
        id: l.id,
        numeroUtm: l.numeroUtm,
        titulo: l.titulo,
        autor: l.autor,
        signatura: l.signatura,
        bloqueo: bloqueoEjemplar(l, modalidad),
      }))}
      avisos={
        await Promise.all(
          avisos.map(async (a) => {
            const suya = a.desconocido && (await personaPorMatricula(a.utm));
            if (!suya) return a;
            return {
              utm: a.utm,
              tono: "warning" as const,
              texto:
                suya.id === id
                  ? "Es la misma credencial"
                  : `Es la credencial de ${suya.nombre}, ${a.utm}`,
              detalle:
                suya.id === id
                  ? suya.nombre
                  : "Este préstamo es de otra persona.",
              persona: suya.id === id ? undefined : suya.id,
            };
          }),
        )
      }
      maximo={maximo}
      cerrado={
        "error" in primero && errores.every((p) => "error" in p)
          ? primero.error
          : undefined
      }
      fechas={
        modalidad && eligeFecha(modalidad)
          ? {
              min: hoy,
              max: sumarDias(hoy, parametros["prestamo.max_dias_profesor"]),
            }
          : undefined
      }
      credencialPendiente={pendiente?.folio}
    />
  );
}

/** «Tiene 2 libros sin devolver, préstamo 1038. Retraso: 2 días.» */
function loQueTiene(p: Prestamo) {
  const n = p.titulos.filter((t) => !t.devueltoEn).length;
  const tiene = `Tiene ${n} ${n === 1 ? "libro" : "libros"} sin devolver, préstamo ${p.folio}.`;
  const retraso = textoRetraso(p.venceEn);
  if (retraso) return `${tiene} Retraso: ${retraso.toLowerCase()}.`;
  return p.venceEn ? `${tiene} Vence ${cuandoVence(p.venceEn).frase}` : tiene;
}

function NoSePuede({
  persona,
  nota,
  maximo,
  porque,
  detalle,
  children,
}: {
  persona: Persona;
  nota: React.ReactNode;
  maximo: number;
  porque: string;
  detalle: string;
  children?: React.ReactNode;
}) {
  return (
    <Columnas>
      <Pasos>
        <PasoPersonaHecho persona={persona}>
          {nota}
          <Resultado
            tono="error"
            texto="No se le puede prestar todavía"
            detalle={detalle}
          >
            {children}
          </Resultado>
        </PasoPersonaHecho>
        <Paso numero={2} estado="pendiente" titulo="¿Qué se lleva?" />
        <Paso numero={3} estado="pendiente" titulo="¿Cómo se lo lleva?" />
      </Pasos>
      <PapeletaVacia persona={persona} maximo={maximo} porque={porque} />
    </Columnas>
  );
}
