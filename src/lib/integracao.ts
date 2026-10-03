import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";

// Confere o token "Authorization: Bearer ..." de chamadas entre sistemas (landing page, agente de auditoria, cron).
export function tokenValido(req: NextRequest, esperado: string | undefined) {
  if (!esperado) return false;
  const recebido = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const so8 = (t: string | null | undefined) => (t || "").replace(/\D/g, "").slice(-8);

// Cargo da landing page ("Sócio / Dono", "Diretor / C-level", "Outro"...): só dono ou sócio conta como dono.
export function ehDono(cargo: string | null | undefined): boolean | null {
  if (!cargo) return null;
  return /s[óo]cio|dono|propriet|fundador|founder|ceo/i.test(cargo);
}
