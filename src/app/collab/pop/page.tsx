import { redirect } from "next/navigation";
import Logo from "@/components/collab/Logo";
import { POP_HTML, POP_VERSAO } from "@/lib/pop-collab";
import { criarClienteServidor } from "@/lib/supabase/server";
import "../collab.css";

export const metadata = { title: "POP-COL-001 · Workshop em Collab · Weevo" };

// O POP-COL-001 inteiro dentro do CRM, com os links clicáveis. Cada card abre esta página já na etapa dele
// (/collab/pop#etapa-N). Só Admin e Operação, como o CRM.
export default async function PaginaPop() {
  const supabase = await criarClienteServidor();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.email) redirect("/login");
  const { data: operacao } = await supabase.rpc("eh_operacao");
  if (!operacao) redirect("/");
  return (
    <div className="wv">
      <header className="wv-top">
        <div className="wv-top-in">
          <div className="wv-linha1">
            <div className="wv-marca">
              <Logo />
              <span className="sep" aria-hidden />
              <span className="tit"><b>POP-COL-001</b> · Workshop em Collab · {POP_VERSAO}</span>
            </div>
            <div className="wv-acoes">
              <a className="wv-btn-antigo" href="/collab">Voltar ao CRM</a>
            </div>
          </div>
        </div>
      </header>
      <main className="wv-main">
        <article className="wv-pop" dangerouslySetInnerHTML={{ __html: POP_HTML }} />
      </main>
    </div>
  );
}
