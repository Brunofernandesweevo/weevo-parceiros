"use client";

import { useState } from "react";
import type { Meta } from "@/lib/collab";

const fmt = (iso: string) => iso.split("-").reverse().join("/");

// Quadro da meta no topo do funil: quantos collabs (realizados ou agendados) até quando. Editável por quem usa o CRM.
export default function MetaKpi({ feitos, meta, salvar }: { feitos: number; meta: Meta; salvar: (m: Meta) => Promise<boolean> }) {
  const [editando, setEditando] = useState<{ quantidade: string; ate: string } | null>(null);
  const [salvando, setSalvando] = useState(false);

  if (editando) {
    const q = Math.round(Number(editando.quantidade));
    const valida = Number.isFinite(q) && q > 0 && /^\d{4}-\d{2}-\d{2}$/.test(editando.ate);
    return (
      <form className="wv-kpi wv-kpi-meta" onSubmit={async (e) => {
        e.preventDefault();
        if (!valida) return;
        setSalvando(true);
        const ok = await salvar({ quantidade: q, ate: editando.ate });
        setSalvando(false);
        if (ok) setEditando(null);
      }}>
        <div className="wv-meta-campos">
          <label>Collabs<input type="number" min={1} step={1} inputMode="numeric" autoFocus value={editando.quantidade}
            onChange={(e) => setEditando({ ...editando, quantidade: e.target.value })} /></label>
          <label>Até<input type="date" value={editando.ate} onChange={(e) => setEditando({ ...editando, ate: e.target.value })} /></label>
        </div>
        <div className="wv-linha">
          <button className="wv-b p s" type="submit" disabled={!valida || salvando}>{salvando ? "Salvando…" : "Salvar"}</button>
          <button className="wv-b s" type="button" onClick={() => setEditando(null)}>Cancelar</button>
        </div>
      </form>
    );
  }

  return (
    <div className="wv-kpi wv-kpi-meta">
      <div className="v">{feitos} de {meta.quantidade}</div>
      <div className="r">collabs realizados ou agendados (meta até {fmt(meta.ate)})</div>
      <button className="wv-editar" type="button" onClick={() => setEditando({ quantidade: String(meta.quantidade), ate: meta.ate })}>
        Editar meta
      </button>
    </div>
  );
}
