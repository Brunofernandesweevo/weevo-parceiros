import { redirect } from "next/navigation";
import Convites from "@/components/Convites";
import { criarClienteServidor } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) redirect("/login");

  const { data: autorizado } = await supabase.rpc("eh_autorizado");
  if (!autorizado) {
    return (
      <main className="login">
        <div className="login-box">
          <h1>Acesso não liberado</h1>
          <p className="sub">O e-mail <b>{email}</b> não está na lista do time. Peça acesso ao Raí.</p>
          <form action="/auth/sair" method="post">
            <button type="submit">Sair</button>
          </form>
        </div>
      </main>
    );
  }
  const [{ data: admin }, { data: operacao }, { data: veTudo }, { data: responsavel }] = await Promise.all([
    supabase.rpc("eh_admin"), supabase.rpc("eh_operacao"), supabase.rpc("ve_tudo"), supabase.rpc("meu_responsavel"),
  ]);
  return <Convites email={email} admin={!!admin} operacao={!!operacao} veTudo={!!veTudo} responsavel={(responsavel as string | null) || ""} />;
}
