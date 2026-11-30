import { redirect } from "next/navigation";
import CollabApp from "@/components/collab/CollabApp";
import { criarClienteServidor } from "@/lib/supabase/server";
import "../collab.css";

export const metadata = { title: "Simulação · Workshop em Collab · Weevo" };

// CRM novo com parceiros inventados, para ver e testar as telas sem mexer em dados reais.
// Nada vai para o Supabase: tudo fica guardado só no navegador de quem abriu. Só Admin e Operação.
export default async function PaginaSimulacao() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  // Só no computador (npm run dev) abre sem login, para testar as telas. No site publicado exige login de Operação.
  if (!email && process.env.NODE_ENV === "development") return <div><CollabApp email="teste-local@weevo" simulacao /></div>;
  if (!email) redirect("/login");
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) redirect("/");
  return (
    <div>
      <CollabApp email={email} simulacao />
    </div>
  );
}
