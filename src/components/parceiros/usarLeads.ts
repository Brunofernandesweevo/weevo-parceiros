"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Lead } from "@/lib/turmas";

const COLS = "chave, codigo, nome, email, empresa, whatsapp, situacao, turma, usado_em";

// Inscrições com cupom no weevoedu.com (tabela usos_cupom), com o WhatsApp do questionário quando a migração 0021
// já foi aplicada. Recarrega junto com o resto do CRM (botão Atualizar).
export function useLeads(sb: SupabaseClient, recarga: unknown) {
  const [leads, setLeads] = useState<(Lead & { situacao: string })[]>([]);
  useEffect(() => {
    let vivo = true;
    (async () => {
      const ler = async (cols: string) => {
        const out: (Lead & { situacao: string })[] = [];
        for (let de = 0; ; de += 1000) {
          const { data, error } = await sb.from("usos_cupom").select(cols).order("id").range(de, de + 999);
          if (error) return null;
          out.push(...((data as unknown as (Lead & { situacao: string })[]) || []));
          if (!data || data.length < 1000) return out;
        }
      };
      const r = (await ler(`${COLS}, whatsapp_questionario`)) || (await ler(COLS)) || [];
      if (vivo) setLeads(r);
    })();
    return () => { vivo = false; };
  }, [sb, recarga]);
  return leads;
}
