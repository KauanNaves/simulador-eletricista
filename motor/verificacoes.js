// Verificacoes da instalacao. Cada funcao recebe o contexto (ver index.js)
// e devolve uma lista de falhas. Nenhum valor de norma fixo: tudo vem de ctx.regras.

import {
  correntePonto,
  correnteProjeto,
  secaoEfetiva,
  capacidadeConducao,
  quedaTensaoPercent,
  areaCaboMm2,
  areaInternaEletrodutoMm2,
  limiteOcupacao,
  distanciaHorizontalAoBoxCm,
  distanciaHorizontalCm,
} from './calculos.js';
import {
  num,
  normalizarCor,
  rotuloPonto,
  rotuloCircuito,
  artigoCondutor,
  nomeCircuito,
  nomePonto,
  falha,
} from './util.js';

// Descreve quem esta puxando a corrente, para as mensagens.
function descreverCarga(pontosCircuito) {
  const comCarga = pontosCircuito.filter((p) => Number(p.potenciaVA) > 0);
  if (comCarga.length === 1) return rotuloPonto(comCarga[0].tipo);
  return 'a carga total do circuito';
}

// Ponto ligado a circuito que nao existe, ponto sem comodo, ou eletroduto citando circuito inexistente.
export function verificarReferencias(ctx) {
  const falhas = [];
  for (const p of ctx.pontos) {
    if (!p.circuitoId || !ctx.circuitoPorId.has(p.circuitoId)) {
      falhas.push(
        falha('incompleto', { pontoId: p.id }, 'ponto_ligado',
          `${nomePonto(p)} não está ligado a nenhum circuito existente.`),
      );
    }
    // Sem comodo valido o ponto escaparia das regras de box, DR e 600 VA.
    if (!p.comodo) {
      falhas.push(
        falha('incompleto', { pontoId: p.id }, 'comodo_ponto',
          `${nomePonto(p)}: cômodo não informado.`),
      );
    } else if (!ctx.comodoPorId.has(p.comodo)) {
      falhas.push(
        falha('incompleto', { pontoId: p.id }, 'comodo_ponto',
          `${nomePonto(p)}: o cômodo "${p.comodo}" não existe nesta fase.`),
      );
    }
  }
  for (const e of ctx.eletrodutos) {
    for (const cid of e.circuitos || []) {
      if (!ctx.circuitoPorId.has(cid)) {
        falhas.push(
          falha('incompleto', { eletrodutoId: e.id }, 'referencia_eletroduto',
            `Eletroduto ${e.id}: o circuito "${cid}" não existe.`),
        );
      }
    }
  }
  return falhas;
}

// Fase e neutro em todo circuito; retorno quando ha interruptor.
export function verificarCondutoresBasicos(ctx) {
  const falhas = [];
  for (const c of ctx.circuitos) {
    const funcoes = new Set((c.condutores || []).map((k) => k.funcao));
    for (const obrigatoria of ctx.regras.condutoresObrigatorios) {
      if (!funcoes.has(obrigatoria)) {
        falhas.push(
          falha('incompleto', { circuitoId: c.id }, 'condutores_basicos',
            `${nomeCircuito(c)}: falta ${artigoCondutor(obrigatoria)} — sem ele o circuito não fecha e a carga não funciona.`),
        );
      }
    }
    const temInterruptor = ctx.pontosDe(c.id).some((p) => p.tipo === 'interruptor');
    if (ctx.regras.retornoObrigatorioComInterruptor && temInterruptor && !funcoes.has('retorno')) {
      falhas.push(
        falha('incompleto', { circuitoId: c.id }, 'condutores_basicos',
          `${nomeCircuito(c)}: tem interruptor, mas não tem fio de retorno — o interruptor não vai comandar a lâmpada.`),
      );
    }
  }
  return falhas;
}

// Cada tipo de circuito so pode alimentar certos tipos de ponto.
export function verificarTipoCircuito(ctx) {
  const falhas = [];
  for (const c of ctx.circuitos) {
    const permitidos = ctx.regras.tiposPontoPorCircuito[c.tipo];
    if (!permitidos) {
      falhas.push(
        falha('fora_da_norma', { circuitoId: c.id }, 'tipo_circuito',
          `${nomeCircuito(c)}: tipo de circuito "${c.tipo}" desconhecido (use iluminacao, tug ou tue).`),
      );
      continue;
    }
    for (const p of ctx.pontosDe(c.id)) {
      if (!permitidos.includes(p.tipo)) {
        falhas.push(
          falha('fora_da_norma', { circuitoId: c.id }, 'tipo_circuito',
            `${nomeCircuito(c)} é de ${rotuloCircuito(c.tipo)}, mas ${nomePonto(p)} está ligado nele. Separe em um circuito do tipo certo.`),
        );
      }
    }
  }
  return falhas;
}

// Secao minima por tipo de circuito (circuito e cada condutor).
export function verificarSecaoMinima(ctx) {
  const falhas = [];
  for (const c of ctx.circuitos) {
    const secaoCircuito = Number(c.secaoMm2);
    if (!(secaoCircuito > 0)) {
      falhas.push(
        falha('incompleto', { circuitoId: c.id }, 'secao_minima',
          `${nomeCircuito(c)}: seção do fio do circuito não informada.`),
      );
    }
    for (const k of c.condutores || []) {
      if (!(Number(k.secaoMm2) > 0)) {
        falhas.push(
          falha('incompleto', { circuitoId: c.id }, 'secao_minima',
            `${nomeCircuito(c)}: ${artigoCondutor(k.funcao)} está sem seção informada.`),
        );
      }
    }
    const minimo = ctx.regras.secaoMinimaMm2[c.tipo];
    if (minimo === undefined || !(secaoCircuito > 0)) continue;
    if (!(secaoCircuito >= minimo)) {
      falhas.push(
        falha('fora_da_norma', { circuitoId: c.id }, 'secao_minima',
          `${nomeCircuito(c)}: circuito de ${rotuloCircuito(c.tipo)} pede fio de no mínimo ${num(minimo)} mm², mas foi usado ${num(c.secaoMm2)} mm².`),
      );
    }
    for (const k of c.condutores || []) {
      const s = Number(k.secaoMm2);
      if (s > 0 && s < minimo && s !== secaoCircuito) {
        falhas.push(
          falha('fora_da_norma', { circuitoId: c.id }, 'secao_minima',
            `${nomeCircuito(c)}: ${artigoCondutor(k.funcao)} tem ${num(s)} mm², abaixo do mínimo de ${num(minimo)} mm² para ${rotuloCircuito(c.tipo)}.`),
        );
      }
    }
  }
  return falhas;
}

// Ib <= In <= Iz, e disjuntor de valor comercial.
export function verificarDisjuntor(ctx) {
  const falhas = [];
  const comerciais = ctx.regras.disjuntoresComerciaisA;
  for (const c of ctx.circuitos) {
    const alvo = { circuitoId: c.id };
    const nome = nomeCircuito(c);
    const ib = correnteProjeto(c, ctx.pontos, ctx.tensaoV);
    const inA = Number(c.disjuntorA);
    const secao = secaoEfetiva(c);
    const iz = capacidadeConducao(secao, ctx.regras);
    const carga = descreverCarga(ctx.pontosDe(c.id));

    if (!(inA > 0)) {
      falhas.push(
        falha('incompleto', alvo, 'disjuntor_comercial', `${nome}: disjuntor não informado.`),
      );
      continue;
    }
    if (!(secao > 0)) continue; // secao ausente ja sai em secao_minima
    if (!comerciais.includes(inA)) {
      falhas.push(
        falha('fora_da_norma', alvo, 'disjuntor_comercial',
          `${nome}: não existe disjuntor comercial de ${num(inA)} A. Use um destes: ${comerciais.join(', ')} A.`),
      );
    }
    // Rodada 28: o disjuntor so desarma por sobrecarga acima de kTermico x In (perto da nominal ele aguenta ligado).
    if (ib > inA * (ctx.regras.livre?.fisica?.disjuntor?.kTermico ?? 1)) {
      falhas.push(
        falha('desarme', alvo, 'disjuntor_desarme',
          `${nome}: ${carga} puxa ${num(ib, 1)} A, mas o disjuntor é de ${num(inA)} A — ele vai desarmar com a carga ligada.`),
      );
    } else if (ib > inA) {
      falhas.push(
        falha('aquecimento', alvo, 'disjuntor_sobrecarga',
          `${nome}: ${carga} puxa ${num(ib, 1)} A e passa do disjuntor de ${num(inA)} A, mas é pouco para ele desarmar — o circuito trabalha sobrecarregado.`),
      );
    }
    if (iz === null) {
      falhas.push(
        falha('fora_da_norma', alvo, 'secao_tabelada',
          `${nome}: o fio de ${num(secao)} mm² não está na tabela de capacidade de corrente (use ${Object.keys(ctx.regras.capacidadeConducaoA).map(Number).sort((x, y) => x - y).map((s) => num(s)).join(', ')} mm²).`),
      );
      continue;
    }
    if (ib > iz) {
      falhas.push(
        falha('aquecimento', alvo, 'fio_aquecimento',
          `${nome}: ${carga} puxa ${num(ib, 1)} A, mas o fio de ${num(secao)} mm² aguenta ${num(iz)} A — o fio vai aquecer.`),
      );
    } else if (inA > iz) {
      falhas.push(
        falha('aquecimento', alvo, 'fio_aquecimento',
          `${nome}: o disjuntor de ${num(inA)} A é maior do que o fio de ${num(secao)} mm² aguenta (${num(iz)} A) — o fio esquenta antes de o disjuntor desligar.`),
      );
    }
  }
  return falhas;
}

// Equipamento acima do limite de corrente precisa de circuito so dele.
export function verificarCircuitoExclusivo(ctx) {
  const falhas = [];
  const limite = ctx.regras.circuitoExclusivo.correnteAcimaDeA;
  for (const p of ctx.pontos) {
    const i = correntePonto(p, ctx.tensaoV);
    if (i <= limite || !ctx.circuitoPorId.has(p.circuitoId)) continue;
    const outros = ctx.pontosDe(p.circuitoId).filter((o) => o.id !== p.id);
    if (outros.length > 0) {
      const circuito = ctx.circuitoPorId.get(p.circuitoId);
      falhas.push(
        falha('fora_da_norma', { pontoId: p.id }, 'circuito_exclusivo',
          `${nomePonto(p)} puxa ${num(i, 1)} A (acima de ${num(limite)} A) e precisa de circuito exclusivo, mas o ${nomeCircuito(circuito)} também alimenta: ${outros.map((o) => `"${o.id}"`).join(', ')}.`),
      );
    }
  }
  return falhas;
}

// Fio terra nos circuitos listados em regras.terraObrigatorioEm (todos, por decisao do Kauan).
export function verificarTerra(ctx) {
  const falhas = [];
  for (const c of ctx.circuitos) {
    if (!ctx.regras.terraObrigatorioEm.includes(c.tipo)) continue;
    const temTerra = (c.condutores || []).some((k) => k.funcao === 'terra');
    if (!temTerra) {
      falhas.push(
        falha('choque', { circuitoId: c.id }, 'terra_obrigatorio',
          `${nomeCircuito(c)}: circuito de ${rotuloCircuito(c.tipo)} sem fio terra — se o aparelho der defeito, quem encostar nele leva choque.`),
      );
    }
  }
  return falhas;
}

// DR de alta sensibilidade em todo circuito que atende area molhada.
export function verificarDR(ctx) {
  const falhas = [];
  const { sensibilidadeMaximaMa, obrigatorioEmAreaMolhada } = ctx.regras.dr;
  if (!obrigatorioEmAreaMolhada) return falhas;
  for (const c of ctx.circuitos) {
    const comodoMolhado = ctx
      .pontosDe(c.id)
      .map((p) => ctx.comodoPorId.get(p.comodo))
      .find((comodo) => comodo && comodo.areaMolhada);
    if (!comodoMolhado) continue;
    const nomeComodo = comodoMolhado.nome || comodoMolhado.id;
    if (!c.temDR) {
      falhas.push(
        falha('choque', { circuitoId: c.id }, 'dr_area_molhada',
          `${nomeCircuito(c)} atende ${nomeComodo} (área molhada) e está sem DR de ${num(sensibilidadeMaximaMa)} mA — risco de choque.`),
      );
    } else if (c.drSensibilidadeMa !== undefined && Number(c.drSensibilidadeMa) > sensibilidadeMaximaMa) {
      falhas.push(
        falha('choque', { circuitoId: c.id }, 'dr_area_molhada',
          `${nomeCircuito(c)}: DR de ${num(c.drSensibilidadeMa)} mA não protege pessoas em ${nomeComodo}; use DR de no máximo ${num(sensibilidadeMaximaMa)} mA.`),
      );
    }
  }
  return falhas;
}

// Cores: neutro, terra e o que fase/retorno nao podem usar.
export function verificarCores(ctx) {
  const falhas = [];
  const { neutro, terra, proibidasFaseRetorno } = ctx.regras.cores;
  const reservadaPara = (cor) => (neutro.includes(cor) ? 'o neutro' : 'o terra');
  for (const c of ctx.circuitos) {
    const alvo = { circuitoId: c.id };
    const nome = nomeCircuito(c);
    for (const k of c.condutores || []) {
      const cor = normalizarCor(k.cor);
      const quem = artigoCondutor(k.funcao);
      if (!cor) {
        falhas.push(falha('fora_da_norma', alvo, 'cor_condutor', `${nome}: ${quem} está sem cor definida.`));
        continue;
      }
      if (k.funcao === 'neutro' && !neutro.includes(cor)) {
        falhas.push(
          falha('fora_da_norma', alvo, 'cor_condutor',
            `${nome}: o neutro está ${k.cor}; o neutro tem que ser ${neutro.join(' ou ')}.`),
        );
      } else if (k.funcao === 'terra' && !terra.includes(cor)) {
        falhas.push(
          falha('fora_da_norma', alvo, 'cor_condutor',
            `${nome}: o terra está ${k.cor}; o terra tem que ser ${terra.join(' ou ')}.`),
        );
      } else if ((k.funcao === 'fase' || k.funcao === 'retorno') && proibidasFaseRetorno.includes(cor)) {
        falhas.push(
          falha('fora_da_norma', alvo, 'cor_condutor',
            `${nome}: ${quem} está ${k.cor}, cor reservada para ${reservadaPara(cor)}. Use outra cor (ex.: preto, vermelho, branco).`),
        );
      }
    }
  }
  return falhas;
}

// Alturas de tomadas e interruptores a partir do piso.
export function verificarAlturas(ctx) {
  const falhas = [];
  const a = ctx.regras.alturasCm;
  const tol = a.toleranciaCm;
  const perto = (h, alvo) => Math.abs(h - alvo) <= tol;
  for (const p of ctx.pontos) {
    if (p.tipo !== 'tomada' && p.tipo !== 'interruptor') continue;
    const h = Number(p.alturaCm ?? p.posicao?.y);
    const alvo = { pontoId: p.id };
    if (!Number.isFinite(h)) {
      falhas.push(falha('incompleto', alvo, 'altura_ponto', `${nomePonto(p)}: altura do piso não informada.`));
      continue;
    }
    if (p.tipo === 'tomada') {
      const ok = [a.tomadaBaixa, a.tomadaMedia, a.tomadaAlta].some((x) => perto(h, x));
      if (!ok) {
        falhas.push(
          falha('fora_da_norma', alvo, 'altura_ponto',
            `${nomePonto(p)} está a ${num(h)} cm do piso. Tomada deve ficar a ${num(a.tomadaBaixa)} cm (baixa), ${num(a.tomadaMedia)} cm (média) ou ${num(a.tomadaAlta)} cm (alta), com tolerância de ±${num(tol)} cm.`),
        );
      }
    } else if (!perto(h, a.interruptor)) {
      falhas.push(
        falha('fora_da_norma', alvo, 'altura_ponto',
          `${nomePonto(p)} está a ${num(h)} cm do piso; interruptor deve ficar a ${num(a.interruptor)} cm (±${num(tol)} cm).`),
      );
    }
  }
  return falhas;
}

// Potencia minima de ponto de luz e de tomada em area molhada.
export function verificarPotenciaMinima(ctx) {
  const falhas = [];
  const minimos = ctx.regras.potenciaMinimaVA;
  for (const p of ctx.pontos) {
    const potencia = Number(p.potenciaVA) || 0;
    const alvo = { pontoId: p.id };
    if (p.tipo === 'luz' && potencia < minimos.luz) {
      falhas.push(
        falha('fora_da_norma', alvo, 'potencia_minima',
          `${nomePonto(p)} foi previsto com ${num(potencia)} VA; o mínimo para ponto de luz é ${num(minimos.luz)} VA.`),
      );
    }
    const comodo = ctx.comodoPorId.get(p.comodo);
    if (p.tipo === 'tomada' && comodo?.areaMolhada && potencia < minimos.tomadaAreaMolhada) {
      falhas.push(
        falha('fora_da_norma', alvo, 'potencia_minima',
          `${nomePonto(p)} em ${comodo.nome || comodo.id} foi prevista com ${num(potencia)} VA; o mínimo é ${num(minimos.tomadaAreaMolhada)} VA.`),
      );
    }
  }
  return falhas;
}

// Taxa de ocupacao dos eletrodutos.
export function verificarEletrodutos(ctx) {
  const falhas = [];
  const diametros = Object.keys(ctx.regras.diametroInternoEletrodutoMm).join(', ');
  for (const e of ctx.eletrodutos) {
    const alvo = { eletrodutoId: e.id };
    const areaInterna = areaInternaEletrodutoMm2(e.diametroMm, ctx.regras);
    if (areaInterna === null) {
      falhas.push(
        falha('fora_da_norma', alvo, 'eletroduto_tabelado',
          `Eletroduto ${e.id}: diâmetro de ${num(e.diametroMm)} mm não está na tabela (use ${diametros} mm).`),
      );
      continue;
    }
    const condutores = (e.circuitos || [])
      .map((cid) => ctx.circuitoPorId.get(cid))
      .filter(Boolean)
      .flatMap((c) => c.condutores || []);
    let areaOcupada = 0;
    let semTabela = false;
    for (const k of condutores) {
      const area = areaCaboMm2(k.secaoMm2, ctx.regras);
      if (area === null) semTabela = true;
      else areaOcupada += area;
    }
    if (semTabela) {
      falhas.push(
        falha('fora_da_norma', alvo, 'secao_tabelada',
          `Eletroduto ${e.id}: há cabo com seção sem diâmetro cadastrado; não dá para calcular a ocupação.`),
      );
      continue;
    }
    const ocupacao = areaOcupada / areaInterna;
    const limite = limiteOcupacao(condutores.length, ctx.regras);
    if (ocupacao > limite) {
      falhas.push(
        falha('fora_da_norma', alvo, 'ocupacao_eletroduto',
          `Eletroduto ${e.id} (${num(e.diametroMm)} mm): ${condutores.length} condutores ocupam ${num(ocupacao * 100, 0)}% da área interna; o máximo é ${num(Math.round(limite * 100))}%. Use um eletroduto maior ou divida os circuitos.`),
      );
    }
  }
  return falhas;
}

// Queda de tensao do quadro ate o ponto mais distante.
export function verificarQuedaTensao(ctx) {
  const falhas = [];
  const maximo = ctx.regras.quedaTensaoMaximaPercent;
  for (const c of ctx.circuitos) {
    const alvo = { circuitoId: c.id };
    const comprimento = Number(c.comprimentoM);
    if (!(comprimento > 0)) {
      falhas.push(
        falha('incompleto', alvo, 'comprimento_circuito',
          `${nomeCircuito(c)}: comprimento do circuito não informado.`),
      );
      continue;
    }
    const secao = secaoEfetiva(c);
    if (!(secao > 0)) continue;
    const ib = correnteProjeto(c, ctx.pontos, ctx.tensaoV);
    const queda = quedaTensaoPercent(ib, comprimento, secao, ctx.tensaoV, ctx.regras);
    if (queda > maximo) {
      falhas.push(
        falha('fora_da_norma', alvo, 'queda_tensao',
          `${nomeCircuito(c)}: queda de tensão de ${num(queda, 1)}% em ${num(comprimento)} m (máximo ${num(maximo)}%). Aumente a seção do fio ou encurte o trajeto.`),
      );
    }
  }
  return falhas;
}

// Distancia minima horizontal entre tomada/interruptor e a borda do box.
export function verificarDistanciaBox(ctx) {
  const falhas = [];
  const boxes = [].concat(ctx.fase.box || []);
  const { distanciaMinimaBoxCm, pontosVerificadosBox } = ctx.regras.areaMolhada;
  for (const box of boxes) {
    for (const p of ctx.pontos) {
      if (!pontosVerificadosBox.includes(p.tipo) || !p.posicao) continue;
      if (box.comodo && p.comodo !== box.comodo) continue;
      const d = distanciaHorizontalAoBoxCm(p.posicao, box);
      if (d < distanciaMinimaBoxCm) {
        falhas.push(
          falha('fora_da_norma', { pontoId: p.id }, 'distancia_box',
            `${nomePonto(p)} está a ${num(d, 0)} cm do box; ${rotuloPonto(p.tipo)} precisa ficar a pelo menos ${num(distanciaMinimaBoxCm)} cm da borda do box.`),
        );
      }
    }
  }
  return falhas;
}

// Tudo o que o cliente pediu foi instalado?
export function verificarPedido(ctx) {
  const falhas = [];
  const usados = new Set();
  for (const item of ctx.fase.pedido || []) {
    const quantidade = item.quantidade ?? 1;
    for (let i = 0; i < quantidade; i++) {
      const encontrado = ctx.pontos.find(
        (p) =>
          !usados.has(p.id) &&
          p.tipo === item.tipo &&
          (!item.comodo || p.comodo === item.comodo) &&
          (item.potenciaVA === undefined || Number(p.potenciaVA) >= item.potenciaVA) &&
          (!item.perto || (p.posicao && distanciaHorizontalCm(p.posicao, item.perto) <= item.perto.raioCm)),
      );
      if (encontrado) {
        usados.add(encontrado.id);
      } else {
        falhas.push(
          falha('incompleto', { pedidoId: item.id }, 'pedido_completo',
            `Faltou instalar: ${item.descricao || rotuloPonto(item.tipo)}.`),
        );
      }
    }
  }
  return falhas;
}

// Boa pratica (nao e norma): caixa certa para cada ponto. So roda quando a instalacao traz `caixas`.
// Devolve avisos (tipo 'boa_pratica'), que vao para `avisos` e nao reprovam.
export function verificarBoasPraticas(ctx) {
  const tabela = ctx.regras.boasPraticas?.caixaPorPonto;
  if (!tabela || !ctx.caixas) return [];
  const avisos = [];
  const caixaDoPonto = new Map(ctx.caixas.map((c) => [c.pontoId, c]));
  for (const p of ctx.pontos) {
    const recomendadas = tabela[p.tipo];
    if (!recomendadas) continue;
    const caixa = caixaDoPonto.get(p.id);
    const lista = recomendadas.map((t) => `caixa ${t}`).join(' ou ');
    if (!caixa) {
      avisos.push(falha('boa_pratica', { pontoId: p.id }, 'caixa_ponto',
        `${nomePonto(p)} está sem caixa. O usual é ${lista}.`));
    } else if (!recomendadas.includes(caixa.tipo)) {
      avisos.push(falha('boa_pratica', { pontoId: p.id, caixaId: caixa.id }, 'caixa_recomendada',
        `${nomePonto(p)} usa caixa ${caixa.tipo}; o usual é ${lista}.`));
    }
  }
  return avisos;
}
