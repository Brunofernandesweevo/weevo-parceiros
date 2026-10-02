import { NextResponse, type NextRequest } from "next/server";
import { criarClienteAdmin } from "@/lib/supabase/admin";
import { criarClienteServidor } from "@/lib/supabase/server";

// Login só com o e-mail (decisão do Raí em 02/10/2026): se o e-mail está na lista do time, a pessoa entra direto.
export async function POST(request: NextRequest) {
  const corpo = await request.json().catch(() => ({}));
  const email = String(corpo?.email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ erro: "Digite um e-mail válido." }, { status: 400 });

  try {
    const admin = criarClienteAdmin();
    const { data: liberado } = await admin.from("usuarios_autorizados").select("email").eq("email", email).maybeSingle();
    if (!liberado) return NextResponse.json({ erro: "Este e-mail não está liberado. Peça acesso ao Raí." }, { status: 403 });

    // cria a conta na primeira vez (se já existir, segue)
    await admin.auth.admin.createUser({ email, email_confirm: true });

    // gera um acesso de uso único e já o usa aqui no servidor, gravando a sessão nos cookies do navegador
    const { data: link, error: erroLink } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (erroLink || !link?.properties?.hashed_token) throw erroLink || new Error("sem token");
    const supabase = await criarClienteServidor();
    const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("login", e);
    return NextResponse.json({ erro: "Não consegui entrar. Tente de novo." }, { status: 500 });
  }
}
