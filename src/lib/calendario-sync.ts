// Liga o Calendário de Workshops (HTML do Bruno, que guarda tudo no localStorage) ao banco do CRM,
// para todo o time ver e editar o mesmo calendário. Fica na tabela collab_ajustes, chave "calendario" (migração 0028).
//
// Como funciona, sem mexer no código do calendário:
// 1. Ao abrir, o servidor põe o estado salvo no banco no localStorage antes do calendário carregar.
// 2. Toda vez que o calendário salva no localStorage, a ponte manda o mesmo estado para o banco (PUT /api/collab/calendario).
// 3. Se o banco ainda está vazio e este navegador tem um calendário salvo, ele sobe esse calendário para o banco.
// Duas pessoas editando ao mesmo tempo: vale o que foi salvo por último.

export const CHAVE_CALENDARIO = "weevo-workshops-v2";
export const LIMITE_BYTES = 2_000_000;

// O estado que o calendário salva: { mig, ws: [workshops com id e nome], sel, showAlt, onlyFree, cfg, block }.
export function estadoValido(o: unknown): o is { ws: { id: string; nome: string }[] } {
  if (!o || typeof o !== "object") return false;
  const ws = (o as { ws?: unknown }).ws;
  return Array.isArray(ws) && ws.length > 0 && ws.every((w) => w && typeof w === "object" && typeof (w as { id?: unknown }).id === "string" && typeof (w as { nome?: unknown }).nome === "string");
}

// JSON seguro para ir dentro de <script> (sem fechar a tag nem quebrar linha de JS).
// (escrito com String.fromCharCode para não depender de escapes no código-fonte)
const BARRA = String.fromCharCode(92);
function jsonNoScript(v: unknown) {
  return JSON.stringify(v ?? null)
    .split("<").join(BARRA + "u003c")
    .split(String.fromCharCode(0x2028)).join(BARRA + "u2028")
    .split(String.fromCharCode(0x2029)).join(BARRA + "u2029");
}

export function ponteCalendario(estado: unknown, salvar: boolean) {
  return `<script>
(function(){
  var KEY=${JSON.stringify(CHAVE_CALENDARIO)}, estado=${jsonNoScript(estado)}, salvar=${salvar ? "true" : "false"};
  var orig=Storage.prototype.setItem, pend=null, t=null, aviso=null;
  function mostrar(txt, erro){
    if(!document.body)return;
    if(!aviso){aviso=document.createElement('div');aviso.setAttribute('role','status');aviso.style.cssText='position:fixed;right:12px;bottom:12px;z-index:50;padding:6px 12px;border-radius:999px;font:600 12px Inter,system-ui,sans-serif;border:1px solid';document.body.appendChild(aviso)}
    aviso.textContent=txt;aviso.style.background=erro?'#3a1512':'#09282A';aviso.style.color=erro?'#ff7a6e':'#BDDED7';aviso.style.borderColor=erro?'#ff7a6e':'#1D5053';
    if(!erro){clearTimeout(aviso._t);aviso._t=setTimeout(function(){if(aviso)aviso.textContent=''},2500)}
  }
  function enviar(){
    if(pend===null)return; var corpo=pend; pend=null;
    fetch('/api/collab/calendario',{method:'PUT',headers:{'Content-Type':'application/json'},body:corpo,keepalive:true,credentials:'same-origin'})
      .then(function(r){mostrar(r.ok?'Salvo no sistema':'Não salvou no sistema ('+r.status+'). Recarregue a página.',!r.ok)})
      .catch(function(){mostrar('Sem conexão: não salvou no sistema',true)});
  }
  try{
    if(estado){orig.call(localStorage,KEY,JSON.stringify(estado))}
    else if(salvar){var local=localStorage.getItem(KEY);if(local){pend=local;setTimeout(enviar,300)}}
  }catch(e){}
  if(!salvar)return;
  Storage.prototype.setItem=function(k,v){
    orig.apply(this,arguments);
    if(this===localStorage&&k===KEY){pend=String(v);clearTimeout(t);t=setTimeout(enviar,700)}
  };
  window.addEventListener('pagehide',function(){if(pend!==null){clearTimeout(t);enviar()}});
})();
</script>`;
}

// Põe a ponte no <head>, antes do script do calendário.
export function htmlComPonte(html: string, estado: unknown, salvar: boolean) {
  const i = html.indexOf("</head>");
  if (i < 0) throw new Error("HTML do calendário sem </head>");
  return html.slice(0, i) + ponteCalendario(estado, salvar) + "\n" + html.slice(i);
}
