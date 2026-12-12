// Pagina provisoria da Fase R: so mostra o resultado do motor (sem 3D).
import { testarInstalacao } from '../motor/index.js';
import regras from '../regras/regras.json';
import fase from '../fases/banheiro.json';
import referencia from '../testes/fixtures/banheiro-referencia.json';

const resultado = testarInstalacao(referencia, fase, regras);
document.querySelector('#resultado').textContent = JSON.stringify(resultado, null, 2);
