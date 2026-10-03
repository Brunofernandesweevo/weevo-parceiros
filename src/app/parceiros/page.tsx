import { redirect } from "next/navigation";
import Crm from "@/components/parceiros/Crm";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata = { title: "CRM de Parceiros · Weevo" };

// Só Admin e Operação. Pontos de contato voltam para a tela de convites.
export default async function PaginaParceiros() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) redirect("/login");
  const [{ data: operacao }, { data: admin }] = await Promise.all([supabase.rpc("eh_operacao"), supabase.rpc("eh_admin")]);
  if (!operacao) redirect("/");
  return <Crm email={email} admin={!!admin} />;
}
