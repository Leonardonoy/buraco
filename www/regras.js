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
    if (pedido.modo === "tranca") return calcularTranca(pedido, jogadores);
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

  // ================================================================ TRANCA
  // Mesma mesa, outra conta. Mudou a regra da casa, muda em TRANCA.
  const TRANCA = {
    valor_carta: 10,            // toda carta vale 10, na mesa e na mão (o 2 também)
    tres_vermelho: 100,         // cada 3 vermelho na mesa: +100 se o participante tem canastra, -100 se não tem
    tres_vermelho_na_mao: 100,  // desconto de cada 3 vermelho que ficou na mão
    tres_preto_na_mao: 100,     // desconto de cada 3 preto que ficou na mão
    canastra_min: 7, bonus_limpa: 200, bonus_suja: 100,
    seq_max: 11,                // sequência vai do 4 ao Ás; o Ás só entra depois do Rei
    batida: 100, sem_morto: -100,
  };
  const tresVermelho = c => c === "3♥" || c === "3♦";
  const somaMaoTranca = cartas => cartas.reduce((t, c) => t + (tresVermelho(c) ? TRANCA.tres_vermelho_na_mao : valor(c) === "3" ? TRANCA.tres_preto_na_mao : TRANCA.valor_carta), 0);

  /* jogo de tranca: sequência do mesmo naipe (4 ao Ás), trinca (mesmo valor) ou grupo de 3 vermelhos; o 2 é sempre curinga */
  function avaliarJogoTranca(cartas) {
    const n = cartas.length;
    const base = { n, pontos_cartas: n * TRANCA.valor_carta, bonus: 0, canastra: null, curingas: 0, cartas: cartas.join(" ") };
    if (n && cartas.every(tresVermelho)) { base.tipo = "tres_vermelho"; base.pontos_cartas = 0; base.total = 0; return base; }   // o sinal depende de ter canastra
    const dois = cartas.filter(c => valor(c) === "2"), outras = cartas.filter(c => valor(c) !== "2");
    const fecha = (tipo, texto) => {
      base.tipo = tipo; base.curingas = dois.length;
      if (texto) base.cartas = texto;
      if (n >= TRANCA.canastra_min) {
        base.canastra = dois.length ? "suja" : "limpa";
        base.bonus = dois.length ? TRANCA.bonus_suja : TRANCA.bonus_limpa;
      }
      base.total = base.pontos_cartas + base.bonus;
      return base;
    };
    if (n >= 3 && outras.length >= 2 && !outras.some(c => valor(c) === "3")) {
      if (outras.every(c => valor(c) === valor(outras[0]))) return fecha("trinca");
      const np = naipe(outras[0]);
      if (outras.every(c => naipe(c) === np)) {
        const pos = outras.map(c => (valor(c) === "A" ? 14 : POS[valor(c)]));
        const lo = Math.min(...pos), hi = Math.max(...pos), buracos = hi - lo + 1 - pos.length;
        if (new Set(pos).size === pos.length && buracos <= dois.length && n <= TRANCA.seq_max) {
          const livres = dois.slice(), tem = new Set(pos), ordem = [];
          for (let q = lo; q <= hi; q++) ordem.push(tem.has(q) ? VAL_POS[q] + np : `[${livres.shift()}]`);
          for (const c of livres) { if (hi < 14) ordem.push(`[${c}]`); else ordem.unshift(`[${c}]`); }
          return fecha("sequencia", ordem.join(" "));
        }
      }
    }
    base.tipo = "invalido";
    base.total = -somaMaoTranca(cartas);   // grupo que não é jogo conta como mão
    return base;
  }

  function pontuarJogadorTranca(jogos, mao, bateu, pegouMorto) {
    const linhas = [], avisos = [];
    let total = 0;
    const avs = jogos.filter(c => c.length).map(avaliarJogoTranca);
    const temCanastra = avs.some(a => a.canastra);
    for (const av of avs) {
      let rotulo, pontos = av.total;
      if (av.tipo === "tres_vermelho") {
        pontos = (temCanastra ? 1 : -1) * TRANCA.tres_vermelho * av.n;
        rotulo = `3 vermelho (${av.cartas}) · ${temCanastra ? "com" : "sem"} canastra`;
      } else if (av.tipo === "invalido") { avisos.push(`${av.cartas} não forma jogo: contei como mão`); rotulo = `Não é jogo (${av.cartas})`; }
      else rotulo = (av.tipo === "trinca" ? "Trinca " : "") + av.cartas;
      if (av.canastra) rotulo += ` · canastra ${av.canastra}`;
      linhas.push({ rotulo, pontos, tipo: av.tipo, cartas: av.pontos_cartas, bonus: av.bonus });
      total += pontos;
    }
    if (mao.length) { const d = somaMaoTranca(mao); linhas.push({ rotulo: `Mão (${mao.join(" ")})`, pontos: -d, tipo: "mao" }); total -= d; }
    if (bateu) { linhas.push({ rotulo: "Batida", pontos: TRANCA.batida, tipo: "batida" }); total += TRANCA.batida; }
    if (!pegouMorto) { linhas.push({ rotulo: "Não pegou o morto", pontos: TRANCA.sem_morto, tipo: "morto" }); total += TRANCA.sem_morto; }
    return { linhas, total, avisos };
  }

  function calcularTranca(pedido, jogadores) {
    const porGrupo = {}, jogos = {}, mao = {}, lidos = [];
    jogadores.forEach(n => { jogos[n] = []; mao[n] = []; });
    let erros = 0, pendentes = 0;
    for (const g of pedido.grupos || []) {
      const gid = String(g.id);
      let cartas;
      try { cartas = lerCartas((g.cartas || []).join(" ")); } catch (e) { porGrupo[gid] = { erro: e.message }; erros++; continue; }
      if (!cartas.length) { porGrupo[gid] = { texto: "sem cartas", pontos: 0 }; continue; }
      const dono = g.jogador in jogos ? g.jogador : null;
      if (!dono) pendentes++; else (g.tipo === "mao" ? mao : jogos)[dono].push(cartas);
      lidos.push({ gid, cartas, tipo: g.tipo, dono });
    }
    const temCanastra = {};
    jogadores.forEach(n => (temCanastra[n] = jogos[n].some(c => avaliarJogoTranca(c).canastra)));
    for (const l of lidos) {
      if (l.tipo === "mao") { porGrupo[l.gid] = { texto: "mão", pontos: -somaMaoTranca(l.cartas) }; continue; }
      const av = avaliarJogoTranca(l.cartas);
      if (av.tipo === "invalido") porGrupo[l.gid] = { texto: "não forma jogo: conta como mão", pontos: av.total, aviso: true };
      else if (av.tipo === "tres_vermelho") {
        const com = !!(l.dono && temCanastra[l.dono]);
        porGrupo[l.gid] = { texto: `3 vermelho · ${com ? "com" : "sem"} canastra`, pontos: (com ? 1 : -1) * TRANCA.tres_vermelho * av.n };
      } else {
        const nome = av.tipo === "trinca" ? "trinca" : av.cartas;
        porGrupo[l.gid] = { texto: av.canastra ? `${nome} · canastra ${av.canastra} · ${av.pontos_cartas} + ${av.bonus}` : nome, pontos: av.total, aviso: av.curingas > 1 };
      }
    }
    const resultado = {}, morto = pedido.morto || {};
    for (const n of jogadores)
      resultado[n] = pontuarJogadorTranca(jogos[n], [].concat(...mao[n]), pedido.bateu === n, morto[n] !== false);
    return { grupos: porGrupo, jogadores: resultado, erros, pendentes };
  }

  const api = { REGRAS, TRANCA, VALORES, pontosCarta, lerCartas, sequencia, avaliarJogo, pontuarJogador, calcular, avaliarJogoTranca, pontuarJogadorTranca };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.Regras = api;
})(typeof self !== "undefined" ? self : this);
