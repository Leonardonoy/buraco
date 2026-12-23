// Confere o regras.js contra o gabarito do motor original em Python (1.000 grupos + as 3 rodadas contadas à mão).
const R = require("../www/regras.js"), d = require("./casos.json");
let ruins = 0;
for (const c of d.casos) {
  const av = R.avaliarJogo(c.cartas);
  if (av.tipo !== c.tipo || av.canastra !== c.canastra || av.total !== c.total || av.curingas !== c.curingas || av.cartas !== c.texto) {
    if (ruins++ < 5) console.log("DIFERENTE", c, av);
  }
}
for (const r of d.rodadas) if (JSON.stringify(R.calcular(r.pedido, ["Meg", "Leo", "Julia"])) !== JSON.stringify(r.saida)) { ruins++; console.log("rodada diferente"); }
for (const [t, esperado] of d.textos) if (JSON.stringify(R.lerCartas(t)) !== JSON.stringify(esperado)) { ruins++; console.log("texto diferente", t); }
let erro = false; try { R.lerCartas("7x"); } catch (e) { erro = true; } if (!erro) ruins++;
console.log(`${d.casos.length} grupos + ${d.rodadas.length} rodadas + ${d.textos.length} textos: ${ruins} diferenças entre Python e JavaScript`);
process.exit(ruins ? 1 : 0);
