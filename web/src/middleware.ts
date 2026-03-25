import { NextRequest, NextResponse } from "next/server";
import { getSessionFromRequest } from "@/lib/auth";

// Rutas públicas (no requieren autenticación)
const PUBLIC = ["/login", "/api/auth/login", "/api/auth/logout"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Permitir rutas públicas y assets estáticos
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p));
  if (isPublic) return NextResponse.next();

  // Verificar sesión
  const session = await getSessionFromRequest(request);
  if (!session) {
    // API: devolver 401
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ success: false, error: "No autenticado" }, { status: 401 });
    }
    // Página: redirigir a login
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Excluir _next, archivos estáticos e imágenes
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
