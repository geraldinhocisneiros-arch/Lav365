import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO } from "@/lib/cookie";

/**
 * Porteiro de entrada: quem não tem cookie de sessão vai para o login.
 * Só confere se o cookie EXISTE (barato, sem banco). A validação de verdade — sessão no banco, não expirada,
 * usuário ativo, papel permitido — acontece em exigirPerfil(), chamado por toda página, action e rota.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  // páginas abertas ao público (sem login): entrada e cadastro de contatos por QR
  const publica = pathname.startsWith("/login") || pathname.startsWith("/cadastro");
  if (!publica && !request.cookies.has(COOKIE_SESSAO)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ erro: "Não autenticado." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|webp|ico)$).*)"],
};
