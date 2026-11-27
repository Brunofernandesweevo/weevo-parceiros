import { redirect } from "next/navigation";
import { Inter } from "next/font/google";
import CollabApp from "@/components/collab/CollabApp";
import { criarClienteServidor } from "@/lib/supabase/server";
import "../collab.css";

const inter = Inter({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-inter" });

export const metadata = { title: "Simulação · Workshop em Collab · Weevo" };

// CRM novo com parceiros inventados, para ver e testar as telas sem mexer em dados reais.
// Nada vai para o Supabase: tudo fica guardado só no navegador de quem abriu. Só Admin e Operação.
export default async function PaginaSimulacao() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) redirect("/login");
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) redirect("/");
  return (
    <div className={inter.variable}>
      <CollabApp email={email} simulacao />
    </div>
  );
}
