// Folha de contato dos icones do modo Livre (dev): todos os itens do catalogo em grade, no tamanho do menu (56 px)
// e no da barra (30 px), sobre o fundo do painel. Gera o HTML e, com o Chrome, uma captura.
// Uso: node scripts/folha-icones.mjs [saida.png]   (sem argumento: so escreve dist-dev/folha-icones.html)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { catalogoLivre } from '../src/jogo/livre.js';
import { iconeDe, ICONES_EXTRAS } from '../src/ui/icones.js';

const regras = JSON.parse(readFileSync(new URL('../regras/regras.json', import.meta.url)));
const itens = [...catalogoLivre(regras), ...ICONES_EXTRAS.map((id) => ({ id, nome: `${id} (extra)` }))];
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Folha de icones</title>
<style>
body{margin:0;padding:12px;background:#15171b;color:#ecebe6;font:11px system-ui,sans-serif}
.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px}
.c{background:#1c1f24;border:1px solid rgba(255,255,255,.1);border-radius:8px;padding:6px 4px;display:grid;justify-items:center;gap:3px;text-align:center}
.i{width:56px;height:56px}.p{display:flex;gap:4px;align-items:end}.p span{width:30px;height:30px;display:block}
.n{line-height:1.15;color:#a9a8a1}
</style><div class="g">${itens.map((i) => `<div class="c"><div class="i">${iconeDe(i.id)}</div><div class="p"><span>${iconeDe(i.id)}</span></div><div class="n">${esc(i.nome)}</div></div>`).join('')}</div></html>`;

const saida = process.argv[2];
const arquivo = resolve(saida ? dirname(saida) : 'dist-dev', 'folha-icones.html');
mkdirSync(dirname(arquivo), { recursive: true });
writeFileSync(arquivo, html);
console.log(`${itens.length} icones → ${arquivo}`);
if (saida) {
  const require = createRequire(import.meta.url);
  const { chromium } = (() => {
    for (const p of ['playwright', 'playwright-core', process.env.PLAYWRIGHT_PATH, '/home/claude/.npm-global/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core'].filter(Boolean)) {
      try { return require(p); } catch { /* proximo */ }
    }
    throw new Error('playwright nao encontrado (defina PLAYWRIGHT_PATH)');
  })();
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  const page = await browser.newPage({ viewport: { width: 1240, height: 900 }, deviceScaleFactor: 1 });
  await page.goto(`file://${arquivo}`);
  await page.screenshot({ path: saida, fullPage: true });
  await browser.close();
  console.log(`captura → ${saida}`);
}
