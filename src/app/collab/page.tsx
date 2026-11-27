import { redirect } from "next/navigation";
import CollabApp from "@/components/collab/CollabApp";
import { criarClienteServidor } from "@/lib/supabase/server";
import "./collab.css";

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
    <div>
      <CollabApp email={email} />
    </div>
  );
}
