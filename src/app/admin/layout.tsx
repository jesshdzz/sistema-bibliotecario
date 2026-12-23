import { EnlaceNav } from "@/components/enlace-nav";
import { Footer } from "@/components/footer";
import { ACTIVO_MENU, Navbar } from "@/components/navbar";
import { PanelLateral } from "@/components/panel-lateral";
import { TransicionPagina } from "@/components/transicion-pagina";
import { type Permiso, puede } from "@/lib/permisos";
import { exigir } from "@/lib/sesion";

type Enlace = {
  href: string;
  texto: string;
  exacto?: boolean;
  permiso: Permiso;
};

const GRUPOS: { titulo: string; enlaces: Enlace[] }[] = [
  {
    titulo: "Circulación",
    enlaces: [
      { href: "/admin", texto: "Resumen", exacto: true, permiso: "personal" },
      { href: "/admin/prestamos", texto: "Préstamos", permiso: "personal" },
      {
        href: "/admin/devoluciones",
        texto: "Devoluciones",
        permiso: "personal",
      },
      {
        href: "/admin/multas",
        texto: "Retardos y multas",
        permiso: "personal",
      },
    ],
  },
  {
    titulo: "Acervo y usuarios",
    enlaces: [
      { href: "/admin/catalogo", texto: "Libros", permiso: "personal" },
      { href: "/admin/usuarios", texto: "Usuarios", permiso: "personal" },
    ],
  },
  {
    titulo: "Sistema",
    enlaces: [
      {
        href: "/admin/estadisticas",
        texto: "Estadísticas",
        permiso: "informes",
      },
      {
        href: "/admin/configuracion",
        texto: "Configuración",
        permiso: "gestion",
      },
    ],
  },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Solo filtra la navegación: un layout no se vuelve a ejecutar al navegar, así que cada página verifica su permiso con exigir().
  const usuario = await exigir("informes");
  const grupos = GRUPOS.map((g) => ({
    ...g,
    enlaces: g.enlaces.filter((e) => puede(usuario.rol, e.permiso)),
  })).filter((g) => g.enlaces.length > 0);

  return (
    <div className="flex flex-1 flex-col">
      <Navbar />
      <div className="contenedor flex-1 py-8">
        <PanelLateral
          id="menu-admin"
          etiqueta="Secciones del panel"
          lateral={
            <nav aria-label="Administración">
              <p className="px-3 text-sm text-base-content/70">
                Panel del personal
              </p>
              <p className="px-3 font-semibold">{usuario.nombre}</p>
              <ul className="menu mt-2 w-full gap-0.5 p-0">
                {grupos.map((grupo) => (
                  <li key={grupo.titulo}>
                    <p className="menu-title text-base-content/70">
                      {grupo.titulo}
                    </p>
                    <ul>
                      {grupo.enlaces.map(({ texto, permiso: _, ...enlace }) => (
                        <li key={enlace.href}>
                          <EnlaceNav {...enlace} className={ACTIVO_MENU}>
                            {texto}
                          </EnlaceNav>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </nav>
          }
        >
          <TransicionPagina>
            <main id="contenido" className="space-y-8">
              {children}
            </main>
          </TransicionPagina>
        </PanelLateral>
      </div>
      <Footer />
    </div>
  );
}
