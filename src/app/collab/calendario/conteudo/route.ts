import { CALENDARIO_HTML } from "@/lib/calendario-html";
import { htmlComPonte } from "@/lib/calendario-sync";
import { criarClienteServidor } from "@/lib/supabase/server";

// Calendário de Workshops Weevo, mostrado dentro da aba Calendário do CRM novo (num quadro) ou sozinho numa aba do navegador.
// Só Admin e Operação, como o CRM. O estado salvo no sistema (collab_ajustes, chave "calendario") entra antes do calendário
// carregar, e cada alteração volta para o sistema (ver src/lib/calendario-sync.ts).
export async function GET(req: Request) {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  // Só no computador (npm run dev) abre sem login, para testar a aba; aí não lê nem grava no sistema.
  const testeLocal = process.env.NODE_ENV === "development" && !data?.claims?.email;
  let estado: unknown = null;
  if (!testeLocal) {
    if (!data?.claims?.email) return Response.redirect(new URL("/login", req.url), 307);
    const { data: operacao } = await supabase.rpc("eh_operacao");
    if (!operacao) return new Response("Sem acesso", { status: 403 });
    const { data: linhas } = await supabase.from("collab_ajustes").select("valor").eq("chave", "calendario");
    estado = linhas?.[0]?.valor ?? null;
  }
  return new Response(htmlComPonte(CALENDARIO_HTML, estado, !testeLocal), {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Frame-Options": "SAMEORIGIN",
    },
  });
}
