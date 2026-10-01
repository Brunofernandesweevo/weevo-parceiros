import { redirect } from "next/navigation";
import Admin from "@/components/Admin";
import { criarClienteServidor } from "@/lib/supabase/server";

export default async function PaginaAdmin() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase();
  if (!email) redirect("/login");
  const { data: admin } = await supabase.rpc("eh_admin");
  if (!admin) redirect("/");
  return <Admin email={email} />;
}
