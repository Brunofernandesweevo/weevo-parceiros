import { describe, expect, it } from "vitest";
import {
  GANCHO_PADRAO, MENSAGENS_PADRAO, dadosFaltando, dataDaTurmaWorkshop, estadoIcp, etiquetaWorkshop, icpPontosContato, limparMensagem, limparSugestao,
  montarMensagem, planejarImportacao, proximaMensagem, temPerfilParceiro,
  telefoneValido, type ContatoBase, type PessoaWorkshop,
} from "./workshop";

const HOJE = "2026-10-14";
const ct = (o: Partial<ContatoBase> & { id: string }): ContatoBase => ({
  nome: "Fulano de Tal", telefone: "", empresa: "", email: "", cargo: "", status: "A contatar", data_workshop: null,
  veio_workshop: false, removido_em: null, ...o,
});
const ps = (o: Partial<PessoaWorkshop>): PessoaWorkshop => ({ nome: "Ana Lima", whatsapp: "(84) 99999-1234", turma: "13/10", presenca: "confirmada", ...o });

describe("dados", () => {
  it("telefone falso não vale", () => {
    expect(telefoneValido("(84) 99999-1234")).toBe(true);
    expect(telefoneValido("11111111")).toBe(false);
    expect(telefoneValido("12345678")).toBe(false);
    expect(telefoneValido("")).toBe(false);
  });
  it("aponta o que falta", () => {
    expect(dadosFaltando({ nome: "Ana", telefone: "", empresa: "-" })).toEqual(["sobrenome", "WhatsApp", "empresa"]);
    expect(dadosFaltando({ nome: "Ana Lima", telefone: "84999991234", empresa: "Loja" })).toEqual([]);
  });
  it("turma sem ano usa o ano de hoje, ou o anterior se ficar longe no futuro", () => {
    expect(dataDaTurmaWorkshop("13/10", HOJE)).toBe("2026-10-13");
    expect(dataDaTurmaWorkshop("15/07", HOJE)).toBe("2026-07-15");
    expect(dataDaTurmaWorkshop("20/12", "2027-01-05")).toBe("2026-12-20");
    expect(dataDaTurmaWorkshop("2026-09-30", HOJE)).toBe("2026-09-30");
    expect(dataDaTurmaWorkshop("(sem turma)", HOJE)).toBeNull();
  });
  it("etiqueta esquenta quanto mais recente", () => {
    expect(etiquetaWorkshop("2026-10-13", HOJE)).toMatchObject({ texto: "Workshop 13/10 · ontem", classe: "ws-quente" });
    expect(etiquetaWorkshop("2026-09-30", HOJE).classe).toBe("ws-morno");
    expect(etiquetaWorkshop("2026-08-01", HOJE).classe).toBe("ws-frio");
  });
});

describe("ICP", () => {
  it("limpa a sugestão e marca que viu o workshop", () => {
    const s = limparSugestao({ icp_relacao: true, icp_carteira: "sim", perfil: "Parceiro", fontes: ["https://a.com", "javascript:x"], motivos: { icp_relacao: "contador" } }, "agora");
    expect(s).toMatchObject({ icp_relacao: true, icp_carteira: null, icp_viu_workshop: true, perfil: "Parceiro", fontes: ["https://a.com"], motivos: { icp_relacao: "contador" } });
    expect(icpPontosContato(s)).toBe(2);
  });
  it("estado", () => {
    expect(estadoIcp({ icp: null, icp_confirmado_em: null })).toBe("sem");
    expect(estadoIcp({ icp: {}, icp_confirmado_em: null })).toBe("sugerido");
    expect(estadoIcp({ icp: {}, icp_confirmado_em: "x" })).toBe("confirmado");
  });
});

describe("importação", () => {
  it("cria quem teve presença confirmada e não está no CRM", () => {
    const { acoes } = planejarImportacao([ps({ email: "ANA@X.COM", empresa: "Loja", cargo: "Sócio / Dono" })], [], HOJE);
    expect(acoes).toEqual([{ tipo: "criar", id: "ana-lima-1234", nome: "Ana Lima", telefone: "(84) 99999-1234", email: "ana@x.com", empresa: "Loja", cargo: "Sócio / Dono", data_workshop: "2026-10-13", faltando: [] }]);
  });
  it("não cria quem não teve presença confirmada", () => {
    expect(planejarImportacao([ps({ presenca: "nao_confirmada", situacao: "Pago" })], [], HOJE).acoes).toEqual([]);
    expect(planejarImportacao([ps({ turma: "16/10" })], [], HOJE).acoes).toEqual([]); // turma ainda não aconteceu
  });
  it("cria mesmo faltando dados, apontando o que falta", () => {
    const { acoes } = planejarImportacao([ps({ nome: "Ana", whatsapp: "" })], [], HOJE);
    expect(acoes[0]).toMatchObject({ tipo: "criar", faltando: ["sobrenome", "WhatsApp", "empresa"] });
  });
  it("casa pelo telefone (8 últimos dígitos), avança e completa dados sem apagar", () => {
    const c = ct({ id: "a", telefone: "84 9 9999-1234", status: "Se inscreveu no workshop", empresa: "Antiga" });
    const { acoes } = planejarImportacao([ps({ whatsapp: "(83) 99999-1234", empresa: "Nova", email: "a@b.com" })], [c], HOJE);
    expect(acoes).toEqual([{ tipo: "atualizar", id: "a", nome: c.nome, de: "Se inscreveu no workshop", para: "Foi ao workshop",
      campos: { email: "a@b.com", data_workshop: "2026-10-13", veio_workshop: true, status: "Foi ao workshop" } }]);
  });
  it("nunca volta etapa nem mexe nas saídas", () => {
    const adiante = ct({ id: "a", telefone: "84999991234", status: "Interessado em parceria", data_workshop: "2026-10-13", veio_workshop: true });
    expect(planejarImportacao([ps({})], [adiante], HOJE).acoes).toEqual([]);
    const saiu = ct({ id: "b", telefone: "84999991234", status: "Não tem interesse" });
    const r = planejarImportacao([ps({})], [saiu], HOJE);
    expect(r.acoes[0]).toMatchObject({ campos: { data_workshop: "2026-10-13", veio_workshop: true } });
    expect(r.acoes[0]).not.toHaveProperty("para", "Foi ao workshop");
    expect(r.revisar).toHaveLength(1);
  });
  it("sem presença confirmada: pago vai para inscrito, checkout para aceitou", () => {
    const base = [ct({ id: "a", telefone: "84999991234", status: "Primeira mensagem enviada" }), ct({ id: "b", nome: "Bia Souza", telefone: "84988887777", status: "A contatar" })];
    const { acoes } = planejarImportacao([
      ps({ presenca: "nao_confirmada", situacao: "Pago" }),
      ps({ nome: "Bia Souza", whatsapp: "84988887777", presenca: "nao_confirmada", situacao: "Checkout abandonado" }),
    ], base, HOJE);
    expect(acoes.map((a) => [a.id, a.tipo === "atualizar" && a.para])).toEqual([["a", "Se inscreveu no workshop"], ["b", "Aceitou o convite"]]);
  });
  it("sem telefone, casa pelo nome só se for único", () => {
    const base = [ct({ id: "a", nome: "Ana Lima", status: "Aceitou o convite" })];
    expect(planejarImportacao([ps({ nome: "Ana Maria Lima", whatsapp: "" })], base, HOJE).acoes[0]).toMatchObject({ id: "a", para: "Foi ao workshop" });
    const dois = [...base, ct({ id: "b", nome: "Ana Paula Lima" })];
    const r = planejarImportacao([ps({ nome: "Ana Maria Lima", whatsapp: "" })], dois, HOJE);
    expect(r.acoes).toEqual([]);
    expect(r.revisar[0].motivo).toMatch(/mais de um/);
  });
  it("quem foi excluído no CRM não volta", () => {
    const excluido = ct({ id: "a", nome: "Ana Lima", telefone: "84999991234", status: "Foi ao workshop", removido_em: "2026-10-14" });
    expect(planejarImportacao([ps({})], [excluido], HOJE)).toEqual({ acoes: [], revisar: [] });
    expect(planejarImportacao([ps({ whatsapp: "" })], [excluido], HOJE).acoes).toEqual([]);
  });
  it("mesma pessoa repetida vira uma, e id novo não repete", () => {
    const { acoes } = planejarImportacao([ps({ turma: "07/10" }), ps({ turma: "13/10" }), ps({ presenca: "nao_confirmada", turma: "14/10" })], [ct({ id: "ana-lima-1234", telefone: "" , nome: "Outra Pessoa"})], HOJE);
    expect(acoes).toHaveLength(1);
    expect(acoes[0]).toMatchObject({ tipo: "criar", id: "ana-lima-1234-2", data_workshop: "2026-10-13" });
  });
});

describe("mensagem de parceria", () => {
  const icp = (o: Record<string, unknown> = {}) => ({ icp_relacao: true, icp_carteira: true, icp_ganha_ia: true, ...o });
  it("personaliza com primeiro nome, gancho e momento", () => {
    const t = montarMensagem("Oi, {primeiro_nome}! {gancho}[[ Principalmente quando {momento}.]] Fim.", { nome: "ana carolina lima", icp: icp({ gancho: "Você atende escritórios.", momento: "você falou da equipe" }) });
    expect(t).toBe("Oi, Ana! Você atende escritórios. Principalmente quando você falou da equipe. Fim.");
  });
  it("sem momento, o trecho opcional some; sem gancho, usa o padrão", () => {
    const t = montarMensagem("{gancho}[[ Principalmente quando {momento}.]]", { nome: "Ana", icp: null });
    expect(t).toBe(GANCHO_PADRAO);
  });
  it("textos padrão seguem as regras de comunicação", () => {
    for (const t of Object.values(MENSAGENS_PADRAO)) {
      expect(t).not.toMatch(/gratuit|de graça|—|–/i);
      expect(t).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
  it("limpa gancho e momento vindos da rotina", () => {
    expect(limparMensagem({ gancho: "  Você  atende contadores. ", momento: "Principalmente quando você citou a Arena Moov." }))
      .toEqual({ gancho: "Você atende contadores.", momento: "você citou a Arena Moov" });
  });
  it("só quem tem ICP confirmado com perfil recebe", () => {
    expect(temPerfilParceiro({ tipo: "", icp: icp(), icp_confirmado_em: "x" })).toBe(true);
    expect(temPerfilParceiro({ tipo: "", icp: icp(), icp_confirmado_em: null })).toBe(false);
    expect(temPerfilParceiro({ tipo: "Parceiro", icp: {}, icp_confirmado_em: "x" })).toBe(true);
    expect(temPerfilParceiro({ tipo: "Cliente", icp: { icp_relacao: true }, icp_confirmado_em: "x" })).toBe(false);
  });
  it("régua: áudio, lembrete 1 em 2 dias, lembrete 2 em 5 dias", () => {
    expect(proximaMensagem({}, HOJE)).toEqual({ tipo: "parceria_audio", dias: 0 });
    expect(proximaMensagem({ parceria_audio: "2026-10-13T12:00:00Z" }, HOJE)).toEqual({ tipo: "parceria_lembrete1", dias: 1 });
    expect(proximaMensagem({ parceria_audio: "2026-10-10T12:00:00Z" }, HOJE)).toEqual({ tipo: "parceria_lembrete1", dias: 0 });
    expect(proximaMensagem({ parceria_audio: "2026-10-01", parceria_lembrete1: "2026-10-12" }, HOJE)).toEqual({ tipo: "parceria_lembrete2", dias: 3 });
    expect(proximaMensagem({ parceria_audio: "a", parceria_lembrete1: "b", parceria_lembrete2: "c" }, HOJE)).toBeNull();
  });
});

describe("quando do dash", () => {
  it("completa o ano", async () => {
    const { quandoDoDash } = await import("./workshop");
    expect(quandoDoDash("13/10 10:57", HOJE)).toBe("13/10/2026, 10:57");
    expect(quandoDoDash("20/12 08:00", HOJE)).toBe("20/12/2025, 08:00");
    expect(quandoDoDash("—", HOJE)).toBe("");
  });
});
