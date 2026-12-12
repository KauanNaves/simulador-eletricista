// Ajudantes de DOM dos paineis (prancheta, bancada, resultado). Sem three.js.
export const h = (tag, attrs = {}, ...filhos) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) el.append(f);
  return el;
};

export const numBR = (v, casas = 2) => Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
export const reais = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** <select> com opcoes [{ valor, texto }]; `valor` atual (null = vazio "—"). */
export function seletor(chave, opcoes, valor, aoMudar, { vazio = '—', rotulo } = {}) {
  const s = h('select', { 'data-chave': chave, 'aria-label': rotulo, onchange: (e) => aoMudar(e.target.value === '' ? null : e.target.value) },
    h('option', { value: '' }, vazio),
    opcoes.map((o) => h('option', { value: String(o.valor) }, o.texto)),
  );
  s.value = valor == null ? '' : String(valor);
  return s;
}

/**
 * Troca o conteudo de `raiz` mantendo o foco no elemento com o mesmo data-chave
 * (o painel e redesenhado a cada mudanca do estado).
 */
export function trocarConteudo(raiz, ...filhos) {
  const ativo = document.activeElement;
  const chave = raiz.contains(ativo) ? ativo?.dataset?.chave : null;
  const rolagens = [...raiz.querySelectorAll('[data-rolagem]')].map((el) => [el.dataset.rolagem, el.scrollTop]);
  raiz.replaceChildren(...filhos);
  for (const [k, top] of rolagens) {
    const el = raiz.querySelector(`[data-rolagem="${k}"]`);
    if (el) el.scrollTop = top;
  }
  if (chave) raiz.querySelector(`[data-chave="${CSS.escape(chave)}"]`)?.focus({ preventScroll: true });
}
