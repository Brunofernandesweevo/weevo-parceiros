import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Renova a sessão a cada acesso e manda para o login quem não estiver logado.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (lista) => {
        lista.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        lista.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const logado = !!data?.claims;
  // Integrações entre sistemas não fazem login: cada rota confere a própria senha (Bearer token).
  const p = request.nextUrl.pathname;
  const publica = p.startsWith("/login") || p.startsWith("/auth") || p.startsWith("/api/integracao/") || p.startsWith("/api/cron/");
  // Só no computador (npm run dev): a simulação do CRM novo, que tem só dados inventados, abre sem login para testes.
  const testeLocal = process.env.NODE_ENV === "development" && (p === "/collab/simulacao" || p === "/collab/calendario/conteudo");

  if (!logado && !publica && !testeLocal) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
