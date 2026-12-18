import { describe, expect, it } from "vitest";
import { ETAPA, alertas, type Parceiro } from "./collab";
import { ENVIOS, enviosDoDia, textoDoEnvio } from "./collab-envios";

const hoje = "2026-12-15", agora = new Date("2026-12-15T12:00:00Z");
const p = (extra: Partial<Parceiro>) => ({
  id: "1", nome: "Ana", empresa: "NTW", etapa: "presenca", etapa_desde: "2026-12-15T10:00:00Z", criado_em: "2026-12-15T10:00:00Z",
  data_collab: null, hora_collab: "14h", inscritos: null, checklist: {}, ...extra,
}) as Parceiro;
const ids = (x: Partial<Parceiro>) => enviosDoDia([p(x)], hoje).map((v) => v.e.id);

describe("envios nos grupos (D-7, D-1 e D0)", () => {
  it("aparecem no dia certo; o de D-7 fica até D-2 se não foi marcado", () => {
    expect(ids({ data_collab: "2026-12-23" })).toEqual([]); // D-8
    expect(ids({ data_collab: "2026-12-22" })).toEqual(["img_d7"]);
    expect(ids({ data_collab: "2026-12-18" })).toEqual(["img_d7"]); // atrasado
    expect(ids({ data_collab: "2026-12-18", checklist: { img_d7: "x" } })).toEqual([]);
    expect(ids({ data_collab: "2026-12-22", checklist: { img_d7: "x" } })).toEqual(["img_d7"]); // feito hoje: continua riscado
    expect(ids({ data_collab: "2026-12-16" })).toEqual(["img_d1"]);
    expect(ids({ data_collab: "2026-12-15" })).toEqual(["img_d0"]);
    expect(ids({ data_collab: "2026-12-14" })).toEqual([]);
    expect(ids({ data_collab: "2026-12-15", etapa: "descartado" })).toEqual([]);
  });
  it("a mensagem do D0 é a do Márcio, com a empresa e a hora do card", () => {
    expect(textoDoEnvio(ENVIOS[2], p({ data_collab: hoje }), agora)).toBe(`É hoje! ⏰

O Workshop Gestão com IA, da Weevo em parceria com a NTW, começa hoje às 14h.

📍 Sede da Weevo: R. Lafayete Lamartine, 1945, Candelária, Natal/RN
💻 Traga o notebook carregado

📝 Antes de chegar, responda o questionário rápido. Com ele a gente prepara o workshop em cima do que a sua empresa vive hoje:
https://weevoedu.com/questionario

Até daqui a pouco!`);
    expect(textoDoEnvio(ENVIOS[2], p({ empresa: "", hora_collab: "" }), agora)).toMatch(/\[NOME DA EMPRESA\].*\[HORA\]/);
    expect(textoDoEnvio(ENVIOS[0], p({ data_collab: "2026-12-22" }), agora)).toMatch(/^Faltam 7 dias![\s\S]*dia 22\/12, às 14h/);
  });
  it("cada envio tem o passo de mesmo id no card", () => {
    const passos = [...ETAPA.presenca.passos, ...ETAPA.workshop.passos].map((s) => s.id);
    for (const e of ENVIOS) expect(passos).toContain(e.id);
  });
  it("alerta de inscritos sem grupo: só com inscritos, sem o passo marcado e com o passo no checklist", () => {
    const tem = (x: Partial<Parceiro>) => alertas(p({ etapa: "kit", ...x }), agora).some((a) => a.texto === "Inscritos sem grupo no WhatsApp");
    expect(tem({ inscritos: 3 })).toBe(true);
    expect(tem({ inscritos: 0 })).toBe(false);
    expect(tem({ inscritos: 3, checklist: { grupo_inscritos: "x" } })).toBe(false);
    expect(tem({ inscritos: 3, checklist_itens: { "kit:5-A": [{ id: "outro", texto: "Outro" }] } })).toBe(false);
  });

  it("usa a hora de início (migração 0036) e cai na hora antiga enquanto ela está vazia", () => {
    const e = ENVIOS.find((x) => x.id === "img_d0")!;
    const base = { empresa: "NTW", data_collab: "2026-12-15", hora_collab: "14h" } as unknown as Parceiro;
    expect(textoDoEnvio(e, base, agora)).toContain("começa hoje às 14h");
    expect(textoDoEnvio(e, { ...base, hora_inicio: "15h" }, agora)).toContain("começa hoje às 15h");
  });
});
