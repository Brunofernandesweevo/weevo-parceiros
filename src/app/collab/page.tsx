import { redirect } from "next/navigation";
import { Inter } from "next/font/google";
import CollabApp from "@/components/collab/CollabApp";
import { criarClienteServidor } from "@/lib/supabase/server";
import "./collab.css";

// Neue Montreal (fonte da marca) não está disponível na web: a Inter é a substituta do Brandbook.
const inter = Inter({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-inter" });

export const metadata = { title: "Parceiros · Workshop em Collab · Weevo" };

// CRM novo do Workshop em Collab (POP-COL-001). Só Admin e Operação, como o CRM antigo.
export default async function PaginaCollab() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) redirect("/login");
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) redirect("/");
  return (
    <div className={inter.variable}>
      <CollabApp email={email} />
    </div>
  );
}
