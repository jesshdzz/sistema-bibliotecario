import { type NextRequest, NextResponse } from "next/server";

// Un componente de servidor no conoce su propia ruta: se deja en una cabecera para volver a ella tras iniciar sesión (pedirSesion).
export function proxy(request: NextRequest) {
  const cabeceras = new Headers(request.headers);
  cabeceras.set("x-ruta", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers: cabeceras } });
}

// Páginas que piden sesión; si falta una, al iniciar sesión solo se va al inicio.
export const config = {
  matcher: ["/admin/:path*", "/perfil", "/catalogo/:id/solicitar"],
};
