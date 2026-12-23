// Confere a conta da tranca (www/regras.js) contra casos feitos à mão.
const R = require("../www/regras.js");
let ruins = 0;
const igual = (nome, obtido, esperado) => {
  if (JSON.stringify(obtido) !== JSON.stringify(esperado)) { ruins++; console.log("DIFERENTE", nome, "obtido", JSON.stringify(obtido), "esperado", JSON.stringify(esperado)); }
};
const jogo = t => { const a = R.avaliarJogoTranca(R.lerCartas(t)); return [a.tipo, a.canastra, a.total]; };
igual("sequência limpa de 7", jogo("4-10c"), ["sequencia", "limpa", 270]);
igual("sequência suja de 7", jogo("4c 5c 2e 7c 8c 9c 10c"), ["sequencia", "suja", 170]);
igual("Ás depois do Rei", jogo("Q-Ae"), ["sequencia", null, 30]);
igual("do 4 ao Ás, 11 cartas", jogo("4-Ap"), ["sequencia", "limpa", 310]);
igual("2 na ponta é curinga", jogo("2c 4c 5c"), ["sequencia", null, 30]);
igual("Ás não vale antes do 4", jogo("Ac 4c 5c"), ["invalido", null, -30]);
igual("3 preto não entra em jogo e pesa 100", jogo("3e 4e 5e"), ["invalido", null, -120]);
igual("buraco sem curinga", jogo("4c 5c 7c"), ["invalido", null, -30]);
igual("naipes misturados", jogo("4c 5e 6c"), ["invalido", null, -30]);
igual("trinca", jogo("7c 7e 7o"), ["trinca", null, 30]);
igual("trinca com curinga", jogo("Kc Ke 2p"), ["trinca", null, 30]);
igual("canastra de trinca limpa", jogo("7c 7e 7o 7p 7c 7e 7o"), ["trinca", "limpa", 270]);
igual("canastra de trinca suja", jogo("9c 9e 9o 9p 9c 9e 2o"), ["trinca", "suja", 170]);
igual("um natural só não é jogo", jogo("5c 2e 2o"), ["invalido", null, -30]);
igual("3 vermelho na mão pesa 100", jogo("3c Kp"), ["invalido", null, -110]);
igual("grupo de 3 vermelhos", jogo("3c 3o").slice(0, 2), ["tres_vermelho", null]);
const tot = (jogos, mao, bateu, morto) => R.pontuarJogadorTranca(jogos.map(R.lerCartas), R.lerCartas(mao), bateu, morto).total;
igual("com canastra o 3 vermelho soma", tot(["4-10c", "3c 3o"], "Kp", true, true), 270 + 200 - 10 + 100);
igual("sem canastra o 3 vermelho desconta", tot(["4-6c", "3c"], "", false, true), 30 - 100);
igual("mão e morto", tot([], "3c Kp 4e", false, false), -120 - 100);
igual("3 preto na mão desconta 100", tot([], "3e 3p Kc", false, true), -210);
const r = R.calcular({ modo: "tranca", bateu: "A", morto: { B: false },
  grupos: [{ id: 1, jogador: "A", tipo: "jogo", cartas: ["4♥", "5♥", "6♥", "7♥", "8♥", "9♥", "10♥"] }, { id: 2, jogador: "A", tipo: "jogo", cartas: ["3♥"] },
           { id: 3, jogador: "B", tipo: "jogo", cartas: ["3♦", "3♦"] }, { id: 4, jogador: "B", tipo: "mao", cartas: ["K♠", "3♣"] }, { id: 5, jogador: "", tipo: "jogo", cartas: ["3♥"] }] }, ["A", "B"]);
igual("rodada: totais", [r.jogadores.A.total, r.jogadores.B.total, r.pendentes], [270 + 100 + 100, -200 - 110 - 100, 1]);
igual("rodada: textos dos grupos", [r.grupos["2"], r.grupos["3"], r.grupos["5"].pontos], [{ texto: "3 vermelho · com canastra", pontos: 100 }, { texto: "3 vermelho · sem canastra", pontos: -200 }, -100]);
igual("buraco continua buraco", R.calcular({ grupos: [{ id: 1, jogador: "A", tipo: "jogo", cartas: ["3♥", "4♥", "5♥"] }] }, ["A"]).jogadores.A.total, 15);
console.log(`tranca: ${ruins} diferenças`);
process.exit(ruins ? 1 : 0);
