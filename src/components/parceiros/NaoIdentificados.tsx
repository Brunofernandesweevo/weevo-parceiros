"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { codigosNaoIdentificados, origemDoCodigo, type CodigoExterno, type LinhaExterno } from "@/lib/usos-cupom";
import { dataBR } from "@/lib/parceiros";
import { cleanEmpresa } from "@/lib/regras";
import { erroAmigavel, type Ctx } from "./Crm";
import { NovoParceiro } from "./Anfitrioes";

type Uso = { codigo: string; nome: string; empresa: string; whatsapp: string; situacao: string; turma: string; usado_em: string | null };

// Seção "Anfitriões não identificados" da aba Parceiros: cupons usados no weevoedu.com que não são de nenhum
// anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema. Para cada código: cadastrar o anfitrião,
// ligar a um anfitrião que já existe (quem usou vira convidado dele) ou marcar que não é anfitrião.
export default function NaoIdentificados(ctx: Ctx) {
  const { d, sb, toast, nomeDe, recarregar } = ctx;
  const [usos, setUsos] = useState<Uso[]>([]);
  const [externos, setExternos] = useState<CodigoExterno[]>([]);
  const [semTabela, setSemTabela] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [cadastrarPara, setCadastrarPara] = useState<string | null>(null);
  const [ignorar, setIgnorar] = useState<{ codigo: string; motivo: string } | null>(null);
  const [ligarEm, setLigarEm] = useState<Record<string, string>>({});
  const [verResolvidos, setVerResolvidos] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    const out: Uso[] = [];
    for (let de = 0; ; de += 1000) {
      const { data, error } = await sb.from("usos_cupom").select("codigo, nome, empresa, whatsapp, situacao, turma, usado_em").order("id").range(de, de + 999);
      if (error) break;
      out.push(...((data as Uso[]) || []));
      if (!data || data.length < 1000) break;
    }
    setUsos(out);
    const { data, error } = await sb.from("codigos_externos").select("*");
    setSemTabela(!!error);
    setExternos((data as CodigoExterno[]) || []);
  }, [sb]);
  useEffect(() => { carregar(); }, [carregar, d]);

  const origem = useMemo(() => origemDoCodigo(d.contatos, d.codigos, d.avulsos, nomeDe, d.cuponsPonto), [d, nomeDe]);
  const linhas = useMemo(() => codigosNaoIdentificados(usos, origem, externos), [usos, origem, externos]);
  const pendentes = linhas.filter((l) => !l.resolvido);
  const resolvidos = linhas.filter((l) => l.resolvido);
  const anfitrioes = useMemo(() => [...d.anfitrioes].sort((a, b) => nomeDe(a.contato_id).localeCompare(nomeDe(b.contato_id), "pt")), [d.anfitrioes, nomeDe]);

  async function resolver(codigo: string, anfitriaoId: string | null, motivo = "") {
    setSalvando(true);
    const r = await fetch("/api/parceiros/codigo-externo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ codigo, anfitriao_id: anfitriaoId, motivo }) })
      .then((x) => x.json()).catch(() => ({ ok: false, erro: "falha de conexão" }));
    setSalvando(false);
    if (!r.ok && r.erro) return toast(erroAmigavel({ message: r.erro }));
    toast(anfitriaoId
      ? `${codigo} ligado a ${nomeDe(anfitriaoId)}. ${r.convidados ?? 0} ${r.convidados === 1 ? "pessoa virou convidada" : "pessoas viraram convidadas"} dele.`
      : `${codigo} marcado como "não é anfitrião".`);
    setIgnorar(null);
    await recarregar();
    await carregar();
  }

  async function reabrir(codigo: string) {
    const { error } = await sb.rpc("reabrir_codigo_externo", { p_codigo: codigo });
    if (error) return toast(erroAmigavel(error));
    toast(`${codigo} voltou para pendente.`);
    await carregar();
  }

  const quem = (l: LinhaExterno) => {
    const nomes = l.usos.map((u) => u.nome.split(" ").slice(0, 2).join(" "));
    return nomes.slice(0, 3).join(", ") + (nomes.length > 3 ? ` e mais ${nomes.length - 3}` : "");
  };

  const tabela = (lista: LinhaExterno[], resolvida: boolean) => (
    <div className="tbl-wrap">
      <table className="admin-table">
        <thead>
          <tr><th></th><th>Código</th><th>Quem usou</th><th>Turmas</th><th>Último uso</th><th>{resolvida ? "Decisão" : "O que fazer"}</th></tr>
        </thead>
        <tbody>
          {lista.map((l) => (
            <Fragment key={l.codigo}>
              <tr>
                <td>
                  <button type="button" className="linkbtn" aria-expanded={aberto === l.codigo} aria-label={`Ver quem usou ${l.codigo}`}
                    onClick={() => setAberto(aberto === l.codigo ? null : l.codigo)}>{aberto === l.codigo ? "▾" : "▸"}</button>
                </td>
                <td><b className="mono">{l.codigo}</b><br /><span className="sub">{l.usos.length} {l.usos.length === 1 ? "pessoa" : "pessoas"}</span></td>
                <td>{quem(l)}</td>
                <td>{l.turmas.join(", ")}</td>
                <td>{l.ultimo ? dataBR(l.ultimo.slice(0, 10)) : ""}</td>
                <td>
                  {resolvida ? (
                    <>
                      {l.resolvido!.situacao === "anfitriao" ? <>Ligado a <b>{nomeDe(l.resolvido!.anfitriao_id!)}</b></> : <>Não é anfitrião{l.resolvido!.motivo ? `: ${l.resolvido!.motivo}` : ""}</>}
                      {" "}<button type="button" className="linkbtn" onClick={() => reabrir(l.codigo)}>Reabrir</button>
                    </>
                  ) : ignorar?.codigo === l.codigo ? (
                    <div className="acoes-linha">
                      <input type="text" autoFocus placeholder="Motivo (ex.: código genérico da Weevo)" aria-label="Motivo" value={ignorar.motivo}
                        onChange={(e) => setIgnorar({ ...ignorar, motivo: e.target.value })} />
                      <button type="button" disabled={salvando} onClick={() => resolver(l.codigo, null, ignorar.motivo)}>Confirmar</button>
                      <button type="button" className="linkbtn" onClick={() => setIgnorar(null)}>Cancelar</button>
                    </div>
                  ) : (
                    <div className="acoes-linha">
                      <button type="button" className="primary" disabled={salvando || semTabela} onClick={() => setCadastrarPara(l.codigo)}>Cadastrar anfitrião</button>
                      {anfitrioes.length > 0 && (
                        <>
                          <select aria-label={`Ligar ${l.codigo} a um anfitrião`} value={ligarEm[l.codigo] || ""} onChange={(e) => setLigarEm({ ...ligarEm, [l.codigo]: e.target.value })}>
                            <option value="">Ligar a anfitrião já cadastrado…</option>
                            {anfitrioes.map((a) => <option key={a.contato_id} value={a.contato_id}>{nomeDe(a.contato_id)}</option>)}
                          </select>
                          {ligarEm[l.codigo] && <button type="button" disabled={salvando} onClick={() => resolver(l.codigo, ligarEm[l.codigo])}>Ligar</button>}
                        </>
                      )}
                      <button type="button" disabled={salvando || semTabela} onClick={() => setIgnorar({ codigo: l.codigo, motivo: "" })}>Não é anfitrião</button>
                    </div>
                  )}
                </td>
              </tr>
              {aberto === l.codigo && (
                <tr className="sublinha">
                  <td></td>
                  <td colSpan={5}>
                    <ul className="sublista">
                      {l.usos.map((u, k) => (
                        <li key={k}>
                          <b>{u.nome}</b>{cleanEmpresa(u.empresa) ? ` · ${cleanEmpresa(u.empresa)}` : ""}{u.whatsapp ? ` · ${u.whatsapp}` : ""}
                          {u.turma ? ` · turma ${u.turma}` : ""}{u.situacao ? ` · ${u.situacao}` : ""}
                        </li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <p className="sub">
        Cupons usados no weevoedu.com que não são de nenhum anfitrião, ponto de contato, convite ao parceiro ou cortesia do sistema.
        Normalmente é alguém que convidou pessoas sem estar cadastrado. Cadastre o anfitrião (ou ligue a um que já existe):
        quem usou o código vira convidado dele, e os próximos usos também. Se não for anfitrião (código genérico da Weevo,
        convite pessoal), marque como &quot;Não é anfitrião&quot; para sair da lista.
      </p>
      {semTabela && <div className="alert">Falta aplicar a migração 0016 no banco para registrar as decisões. A lista abaixo já está certa.</div>}
      {pendentes.length === 0 ? (
        <p className="sub">Nenhum código pendente. Tudo identificado.</p>
      ) : tabela(pendentes, false)}
      {resolvidos.length > 0 && (
        <>
          <button type="button" className="linkbtn" aria-expanded={verResolvidos} onClick={() => setVerResolvidos(!verResolvidos)}>
            {verResolvidos ? "Esconder" : "Ver"} os já resolvidos ({resolvidos.length})
          </button>
          {verResolvidos && tabela(resolvidos, true)}
        </>
      )}
      {cadastrarPara && (
        <NovoParceiro {...ctx} fechar={() => setCadastrarPara(null)}
          abrir={(id) => { const cod = cadastrarPara; setCadastrarPara(null); resolver(cod, id); }} />
      )}
    </>
  );
}
