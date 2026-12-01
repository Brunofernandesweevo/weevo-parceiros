import { CALENDARIO_HTML } from "@/lib/calendario-html";
import { criarClienteServidor } from "@/lib/supabase/server";

// Calendário de Workshops Weevo, mostrado dentro da aba Calendário do CRM novo (num quadro) ou sozinho numa aba do navegador.
// Só Admin e Operação, como o CRM.
export async function GET(req: Request) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  // Só no computador (npm run dev) abre sem login, para testar a aba. No site publicado exige login de Operação.
  const testeLocal = process.env.NODE_ENV === "development" && !data?.claims?.email;
  if (!testeLocal) {
    if (!data?.claims?.email) return Response.redirect(new URL("/login", req.url), 307);
    const { data: operacao } = await supabase.rpc("eh_operacao");
    if (!operacao) return new Response("Sem acesso", { status: 403 });
  }
  return new Response(CALENDARIO_HTML, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
