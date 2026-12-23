/* Regras da casa do buraco: valor das cartas, validação dos jogos e pontuação.
   Carta é texto: "10♥", "K♠". Mudou a regra da casa, muda em REGRAS. */
(function (raiz) {
  "use strict";
  const REGRAS = {
    valor_3_a_7: 5, valor_8_a_k: 10, valor_2: 10, valor_as: 15,
    canastra_min: 7, bonus_limpa: 200, bonus_suja: 100,
    bonus_a_k: 500,          // A a K, 13 cartas, limpa (no lugar dos 200)
    bonus_a_a: 1000,         // A a A, 14 cartas (no lugar dos 200)
    a_a_exige_limpa: true,   // false: A a A com curinga também vale 1000
    lavadeira_min: 3, batida: 100, sem_morto: -100,
  };
  const VALORES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const LETRA_NAIPE = { C: "♥", O: "♦", E: "♠", P: "♣" };
  const POS = {}; VALORES.forEach((v, i) => (POS[v] = i + 1));
  const VAL_POS = {}; VALORES.forEach((v, i) => (VAL_POS[i + 1] = v)); VAL_POS[14] = "A";
  const valor = c => c.slice(0, -1), naipe = c => c.slice(-1);

  function pontosCarta(c) {
    const v = valor(c);
    if (v === "A") return REGRAS.valor_as;
    if (v === "2") return REGRAS.valor_2;
    return POS[v] <= 7 ? REGRAS.valor_3_a_7 : REGRAS.valor_8_a_k;
  }
  const soma = cartas => cartas.reduce((s, c) => s + pontosCarta(c), 0);

  /* texto -> cartas. Aceita "7♠ 8♠", letras (c=copas, o=ouros, e=espadas, p=paus) e faixas ("7-Ke", "A-Ac"). */
  function lerCartas(texto) {
    const t = String(texto || "").toUpperCase().replace(/\ufe0f/g, "").replace(/[,;|/\[\]()]/g, " ");
    const re = /(10|[2-9AJQK])\s*([♥♦♠♣COEP])?\s*-\s*(10|[2-9AJQK])\s*([♥♦♠♣COEP])|(10|[2-9AJQK])\s*([♥♦♠♣COEP])/g;
    const cartas = [];
    let pos = 0, m;
    while ((m = re.exec(t))) {
      const resto = t.slice(pos, m.index).trim();
      if (resto) throw new Error(`não entendi '${resto}'`);
      pos = m.index + m[0].length;
      if (m[1]) {
        const n = LETRA_NAIPE[m[4]] || m[4];
        if (m[2] && (LETRA_NAIPE[m[2]] || m[2]) !== n) throw new Error(`faixa com dois naipes: '${m[0]}'`);
        const a = POS[m[1]], b = m[3] === "A" ? 14 : POS[m[3]];
        if (b <= a) throw new Error(`faixa invertida: '${m[0]}'`);
        for (let p = a; p <= b; p++) cartas.push(VAL_POS[p] + n);
      } else cartas.push(m[5] + (LETRA_NAIPE[m[6]] || m[6]));
    }
    const resto = t.slice(pos).trim();
    if (resto) throw new Error(`não entendi '${resto}'`);
    return cartas;
  }

  /* tenta montar uma sequência; devolve o arranjo com menos curingas ou null */
  function sequencia(cartas) {
    const dois = cartas.filter(c => valor(c) === "2");
    const outras = cartas.filter(c => valor(c) !== "2");
    if (!outras.length) return null;
    const np = naipe(outras[0]);
    if (outras.some(c => naipe(c) !== np)) return null;
    const ases = outras.filter(c => valor(c) === "A").length;
    const meio = outras.filter(c => valor(c) !== "A").map(c => POS[valor(c)]);
    if (new Set(meio).size !== meio.length || ases > 2) return null;
    const opcoesAs = [[[]], [[1], [14]], [[1, 14]]][ases];
    const tem2 = dois.some(c => naipe(c) === np);
    let melhor = null;
    for (const posAs of opcoesAs) {
      for (const natural of tem2 ? [0, 1] : [0]) {
        const p = new Set([...meio, ...posAs, ...(natural ? [2] : [])]);
        const curingas = dois.length - natural;
        const lo = Math.min(...p), hi = Math.max(...p);
        const buracos = hi - lo + 1 - p.size;
        if (buracos > curingas || p.size + curingas > 14) continue;
        if (!melhor || curingas < melhor.curingas) melhor = { posicoes: p, curingas, natural, lo, hi, naipe: np };
      }
    }
    if (!melhor) return null;
    const m = melhor;
    const livres = dois.filter(c => naipe(c) !== np).concat(dois.filter(c => naipe(c) === np));  // gasta primeiro os 2 de outro naipe
    let doisNatural = null;
    if (m.natural) { doisNatural = "2" + np; livres.splice(livres.indexOf(doisNatural), 1); }
    const ordem = [];
    for (let pos = m.lo; pos <= m.hi; pos++) {
      if (m.posicoes.has(pos)) ordem.push([pos === 2 && m.natural ? doisNatural : VAL_POS[pos] + np, false]);
      else ordem.push([livres.shift(), true]);
    }
    for (const c of livres) { if (m.hi < 14) ordem.push([c, true]); else ordem.unshift([c, true]); }
    m.ordem = ordem;
    return m;
  }

  /* classifica um grupo baixado e calcula cartas + bônus */
  function avaliarJogo(cartas) {
    const n = cartas.length, pts = soma(cartas), min = REGRAS.canastra_min;
    const base = { n, pontos_cartas: pts, bonus: 0, canastra: null, curingas: 0, cartas: cartas.join(" ") };
    const seq = n >= 3 ? sequencia(cartas) : null;
    if (seq) {
      const limpa = seq.curingas === 0;
      base.curingas = seq.curingas;
      base.cartas = seq.ordem.map(([c, w]) => (w ? `[${c}]` : c)).join(" ");
      base.tipo = "sequencia";
      if (n >= min) {
        const aa = n === 14 && seq.lo === 1 && seq.hi === 14;
        if (aa && (limpa || !REGRAS.a_a_exige_limpa)) { base.canastra = "A a A"; base.bonus = REGRAS.bonus_a_a; }
        else if (limpa && n === 13 && seq.lo === 1 && seq.hi === 13) { base.canastra = "A a K"; base.bonus = REGRAS.bonus_a_k; }
        else if (limpa) { base.canastra = "limpa"; base.bonus = REGRAS.bonus_limpa; }
        else { base.canastra = "suja"; base.bonus = REGRAS.bonus_suja; }
      }
      base.total = pts + base.bonus;
      return base;
    }
    const ases = cartas.filter(c => valor(c) === "A").length, dois = cartas.filter(c => valor(c) === "2").length;
    if (n >= REGRAS.lavadeira_min && ases >= 2 && ases + dois === n) {
      base.tipo = "lavadeira"; base.curingas = dois;
      if (n >= min) { base.canastra = dois === 0 ? "limpa" : "suja"; base.bonus = dois === 0 ? REGRAS.bonus_limpa : REGRAS.bonus_suja; }
      base.total = pts + base.bonus;
      return base;
    }
    base.tipo = "invalido";
    base.total = -pts;   // regra da casa: grupo que não é jogo conta como mão
    return base;
  }

  function pontuarJogador(jogos, mao, bateu, pegouMorto) {
    const linhas = [], avisos = [];
    let total = 0;
    for (const cartas of jogos) {
      if (!cartas.length) continue;
      const av = avaliarJogo(cartas);
      let rotulo;
      if (av.tipo === "invalido") { avisos.push(`${av.cartas} não forma jogo: contei como mão`); rotulo = `Não é jogo (${av.cartas})`; }
      else if (av.tipo === "lavadeira") rotulo = `Lavadeira ${av.cartas}`;
      else rotulo = av.cartas;
      if (av.canastra) rotulo += ` · canastra ${av.canastra}`;
      linhas.push({ rotulo, pontos: av.total, tipo: av.tipo, cartas: av.pontos_cartas, bonus: av.bonus });
      total += av.total;
    }
    if (mao.length) { const d = soma(mao); linhas.push({ rotulo: `Mão (${mao.join(" ")})`, pontos: -d, tipo: "mao" }); total -= d; }
    if (bateu) { linhas.push({ rotulo: "Batida", pontos: REGRAS.batida, tipo: "batida" }); total += REGRAS.batida; }
    if (!pegouMorto) { linhas.push({ rotulo: "Não pegou o morto", pontos: REGRAS.sem_morto, tipo: "morto" }); total += REGRAS.sem_morto; }
    return { linhas, total, avisos };
  }

  /* pedido = {grupos: [{id, jogador, tipo: "jogo"|"mao", cartas: [..]}], bateu: nome, morto: {nome: bool}} */
  function calcular(pedido, jogadores) {
    const porGrupo = {}, jogos = {}, mao = {};
    jogadores.forEach(n => { jogos[n] = []; mao[n] = []; });
    let erros = 0, pendentes = 0;
    for (const g of pedido.grupos || []) {
      const gid = String(g.id);
      let cartas;
      try { cartas = lerCartas((g.cartas || []).join(" ")); } catch (e) { porGrupo[gid] = { erro: e.message }; erros++; continue; }
      if (!cartas.length) { porGrupo[gid] = { texto: "sem cartas", pontos: 0 }; continue; }
      if (g.tipo === "mao") porGrupo[gid] = { texto: "mão", pontos: -soma(cartas) };
      else {
        const av = avaliarJogo(cartas);
        if (av.tipo === "invalido") porGrupo[gid] = { texto: "não forma jogo: conta como mão", pontos: av.total, aviso: true };
        else {
          const nome = av.tipo === "lavadeira" ? "lavadeira" : av.cartas;
          const texto = av.canastra ? `${nome} · canastra ${av.canastra} · ${av.pontos_cartas} + ${av.bonus}` : nome;
          porGrupo[gid] = { texto, pontos: av.total, aviso: av.curingas > 1 };
        }
      }
      if (!(g.jogador in jogos)) { pendentes++; continue; }
      (g.tipo === "mao" ? mao : jogos)[g.jogador].push(cartas);
    }
    const resultado = {}, morto = pedido.morto || {};
    for (const n of jogadores)
      resultado[n] = pontuarJogador(jogos[n], [].concat(...mao[n]), pedido.bateu === n, morto[n] !== false);
    return { grupos: porGrupo, jogadores: resultado, erros, pendentes };
  }

  const api = { REGRAS, VALORES, pontosCarta, lerCartas, sequencia, avaliarJogo, pontuarJogador, calcular };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.Regras = api;
})(typeof self !== "undefined" ? self : this);
