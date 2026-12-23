/* Leitura das cartas na foto, toda no aparelho.

   OCR feito sob medida para o índice das cartas (valor em cima, naipe embaixo):
   1. acha as marcas de tinta cercadas pelo branco da carta;
   2. casa cada valor com o naipe logo abaixo (isso dá a orientação da carta);
   3. compara valor e naipe, já em pé, com moldes tirados de um baralho Copag 139;
   4. junta as cartas vizinhas em grupos (um leque = um grupo).

   Entrada: imagem RGBA já na escala de trabalho ({data, width, height}).
   Depende de MOLDES (moldes.js). */
(function (raiz) {
  "use strict";
  const N = 24;
  const VALORES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "J", "Q", "K", "1", "0"];
  const NAIPES = ["♥", "♦", "♠", "♣"];
  const ORDEM = { A: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, 10: 9, J: 10, Q: 11, K: 12 };
  const CFG = { F: 3, fecha: 0, abre: 2 };   // manchas: redução, fechamento e abertura (em células)
  const ESCALAS = [3300, 1900, 1100];     // lado maior de trabalho; fica a escala que lê mais

  // ---------------------------------------------------------------- moldes
  let M = null;
  function b64(texto) {
    if (typeof atob === "function") { const s = atob(texto), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
    return new Uint8Array(Buffer.from(texto, "base64"));
  }
  function moldes() {
    if (M) return M;
    const d = raiz.MOLDES || (typeof require === "function" ? require("./moldes.js") : null);
    if (!d) throw new Error("moldes.js não carregado");
    const p = b64(d.P), x = b64(d.X);
    M = { K: d.K, D: d.D, n: d.n, esc: d.esc, y: Array.from(d.y),
          P: new Float32Array(p.buffer, p.byteOffset, d.K * d.D), X: new Int8Array(x.buffer, x.byteOffset, d.n * d.K) };
    return M;
  }
  const proj = new Float32Array(256);
  function classificar(v) {
    const { K, D, n, P, X, y, esc } = moldes();
    for (let k = 0, o = 0; k < K; k++, o += D) { let s = 0; for (let j = 0; j < D; j++) s += P[o + j] * v[j]; proj[k] = s; }
    let melhor = -1e9, km = 0;
    for (let i = 0, o = 0; i < n; i++, o += K) { let s = 0; for (let k = 0; k < K; k++) s += X[o + k] * proj[k]; if (s > melhor) { melhor = s; km = i; } }
    return [y[km], melhor / esc];
  }

  // ---------------------------------------------------------------- rótulos (componentes conexos, vizinhança 8)
  function rotular(mask, W, H) {
    const lab = new Int32Array(W * H);
    let pai = new Int32Array(1 << 16), prox = 1;
    const raizDe = i => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
    for (let y = 0, p = 0; y < H; y++) {
      for (let x = 0; x < W; x++, p++) {
        if (!mask[p]) continue;
        let r = 0;
        const viz = [x > 0 ? lab[p - 1] : 0, y > 0 && x > 0 ? lab[p - W - 1] : 0, y > 0 ? lab[p - W] : 0, y > 0 && x < W - 1 ? lab[p - W + 1] : 0];
        for (let k = 0; k < 4; k++) {
          const l = viz[k];
          if (!l) continue;
          const rl = raizDe(l);
          if (!r) r = rl; else if (rl !== r) { if (rl < r) { pai[r] = rl; r = rl; } else pai[rl] = r; }
        }
        if (!r) {
          if (prox >= pai.length) { const novo = new Int32Array(pai.length * 2); novo.set(pai); pai = novo; }
          r = prox; pai[prox] = prox; prox++;
        }
        lab[p] = r;
      }
    }
    const novoId = new Int32Array(prox);
    let n = 0;
    for (let i = 1; i < prox; i++) if (pai[i] === i) novoId[i] = ++n;
    for (let i = 1; i < prox; i++) if (pai[i] !== i) novoId[i] = novoId[raizDe(i)];
    const area = new Int32Array(n + 1), x0 = new Int32Array(n + 1).fill(W), y0 = new Int32Array(n + 1).fill(H),
          x1 = new Int32Array(n + 1), y1 = new Int32Array(n + 1), sx = new Float64Array(n + 1), sy = new Float64Array(n + 1);
    for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p++) {
      if (!lab[p]) continue;
      const i = (lab[p] = novoId[lab[p]]);
      area[i]++; sx[i] += x; sy[i] += y;
      if (x < x0[i]) x0[i] = x; if (x > x1[i]) x1[i] = x; if (y < y0[i]) y0[i] = y; if (y > y1[i]) y1[i] = y;
    }
    return { lab, n, area, x0, y0, x1, y1, sx, sy };
  }

  // ---------------------------------------------------------------- geometria
  function retanguloMinimo(pts) {            // pts = [x0, y0, x1, y1, ...]; devolve [lado maior, lado menor]
    const n = pts.length / 2;
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => pts[2 * a] - pts[2 * b] || pts[2 * a + 1] - pts[2 * b + 1]);
    const cruz = (o, a, b) => (pts[2 * a] - pts[2 * o]) * (pts[2 * b + 1] - pts[2 * o + 1]) - (pts[2 * a + 1] - pts[2 * o + 1]) * (pts[2 * b] - pts[2 * o]);
    const h = [];
    for (const i of idx) { while (h.length >= 2 && cruz(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop(); h.push(i); }
    const t = h.length + 1;
    for (let k = idx.length - 2; k >= 0; k--) { const i = idx[k]; while (h.length >= t && cruz(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop(); h.push(i); }
    h.pop();
    if (h.length < 3) {
      let d = 0;
      if (h.length === 2) d = Math.hypot(pts[2 * h[0]] - pts[2 * h[1]], pts[2 * h[0] + 1] - pts[2 * h[1] + 1]);
      return [d, 0];
    }
    let melhor = Infinity, lados = [0, 0];
    for (let k = 0; k < h.length; k++) {
      const a = h[k], b = h[(k + 1) % h.length];
      let ux = pts[2 * b] - pts[2 * a], uy = pts[2 * b + 1] - pts[2 * a + 1];
      const c = Math.hypot(ux, uy); if (!c) continue;
      ux /= c; uy /= c;
      let mn1 = Infinity, mx1 = -Infinity, mn2 = Infinity, mx2 = -Infinity;
      for (const i of h) {
        const p1 = pts[2 * i] * ux + pts[2 * i + 1] * uy, p2 = -pts[2 * i] * uy + pts[2 * i + 1] * ux;
        if (p1 < mn1) mn1 = p1; if (p1 > mx1) mx1 = p1; if (p2 < mn2) mn2 = p2; if (p2 > mx2) mx2 = p2;
      }
      const w = mx1 - mn1, hh = mx2 - mn2;
      if (w * hh < melhor) { melhor = w * hh; lados = [Math.max(w, hh), Math.min(w, hh)]; }
    }
    return lados;
  }

  // deslocamentos da elipse 9x9 do OpenCV
  const ELIPSE9 = (() => { const o = []; for (let dy = -4; dy <= 4; dy++) { const dx = Math.round(Math.sqrt(16 - dy * dy)); if (Math.abs(dy) === 4) { o.push([0, dy]); continue; } for (let x = -dx; x <= dx; x++) o.push([x, dy]); } return o; })();

  // ---------------------------------------------------------------- tinta
  function extrair(img) {
    const W = img.width, H = img.height, px = img.data, n = W * H;
    const branco = new Uint8Array(n), minc = new Uint8Array(n);
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      const r = px[p], g = px[p + 1], b = px[p + 2];
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      minc[i] = mn;
      const s = mx === 0 ? 0 : Math.round(255 * (mx - mn) / mx);
      let ok = s < 75 && mx > 150;
      if (!ok && mx > 170 && s < 150 && mx !== mn) {
        const d = mx - mn;
        let h = mx === r ? 60 * (g - b) / d : mx === g ? 120 + 60 * (b - r) / d : 240 + 60 * (r - g) / d;
        if (h < 0) h += 360;
        h = Math.round(h / 2);
        ok = h > 18 && h < 40;
      }
      branco[i] = ok ? 1 : 0;
    }
    // média local (janela 81x81) do branco e do tom do branco; tinta = bem mais escuro que o branco em volta
    const R = 40, hb = new Uint16Array(n), hm = new Uint16Array(n);
    for (let y = 0; y < H; y++) {
      const o = y * W; let sb = 0, sm = 0;
      for (let x = 0; x < Math.min(R, W); x++) { sb += branco[o + x]; sm += branco[o + x] * minc[o + x]; }
      for (let x = 0; x < W; x++) {
        const e = x + R, s = x - R - 1;
        if (e < W) { sb += branco[o + e]; sm += branco[o + e] * minc[o + e]; }
        if (s >= 0) { sb -= branco[o + s]; sm -= branco[o + s] * minc[o + s]; }
        hb[o + x] = sb; hm[o + x] = sm;
      }
    }
    const tinta = new Uint8Array(n), cb = new Int32Array(W), cm = new Int32Array(W);
    for (let y = 0; y < Math.min(R, H); y++) { const o = y * W; for (let x = 0; x < W; x++) { cb[x] += hb[o + x]; cm[x] += hm[o + x]; } }
    for (let y = 0; y < H; y++) {
      const e = y + R, s = y - R - 1;
      if (e < H) { const o = e * W; for (let x = 0; x < W; x++) { cb[x] += hb[o + x]; cm[x] += hm[o + x]; } }
      if (s >= 0) { const o = s * W; for (let x = 0; x < W; x++) { cb[x] -= hb[o + x]; cm[x] -= hm[o + x]; } }
      const linhas = Math.min(H - 1, y + R) - Math.max(0, y - R) + 1, o = y * W;
      for (let x = 0; x < W; x++) {
        if (branco[o + x]) continue;
        const cnt = linhas * (Math.min(W - 1, x + R) - Math.max(0, x - R) + 1);
        if (cb[x] > 0.12 * cnt && minc[o + x] * cb[x] < 0.62 * cm[x]) tinta[o + x] = 1;
      }
    }
    const rt = rotular(tinta, W, H), lab = rt.lab, comps = [];
    for (let i = 1; i <= rt.n; i++) {
      const a = rt.area[i], x = rt.x0[i], y = rt.y0[i], w = rt.x1[i] - x + 1, hh = rt.y1[i] - y + 1;
      if (a < 24 || Math.max(w, hh) < 10 || Math.max(w, hh) > 150) continue;
      const X0 = Math.max(0, x - 6), Y0 = Math.max(0, y - 6), X1 = Math.min(W, x + w + 6), Y1 = Math.min(H, y + hh + 6);
      const pw = X1 - X0, ph = Y1 - Y0, anel = new Uint8Array(pw * ph), pts = [];
      let verm = 0;
      for (let yy = y; yy < y + hh; yy++) for (let xx = x; xx < x + w; xx++) {
        const p = yy * W + xx;
        if (lab[p] !== i) continue;
        const q = p * 4, r = px[q], g = px[q + 1], b = px[q + 2];
        verm += r - (g > b ? g : b);
        const borda = xx === 0 || yy === 0 || xx === W - 1 || yy === H - 1 || lab[p - 1] !== i || lab[p + 1] !== i || lab[p - W] !== i || lab[p + W] !== i;
        if (!borda) continue;
        pts.push(xx, yy);
        for (const [dx, dy] of ELIPSE9) {
          const ax = xx + dx, ay = yy + dy;
          if (ax >= X0 && ax < X1 && ay >= Y0 && ay < Y1 && lab[ay * W + ax] !== i) anel[(ay - Y0) * pw + (ax - X0)] = 1;
        }
      }
      let na = 0, nb = 0;
      for (let yy = 0; yy < ph; yy++) for (let xx = 0; xx < pw; xx++) if (anel[yy * pw + xx]) { na++; nb += branco[(yy + Y0) * W + xx + X0]; }
      if (!na || nb / na < 0.6) continue;
      const [maior] = retanguloMinimo(pts);
      comps.push({ i, bbox: [x, y, w, hh], c: [rt.sx[i] / a, rt.sy[i] / a], tam: maior + 1, vermelho: verm / a > 18 });
    }
    return { comps, lab, branco, W, H };
  }

  // ---------------------------------------------------------------- molde da marca
  function emPe(lab, W, comp, ang) {          // recorta a marca e gira para o naipe ficar embaixo do valor
    const [x, y, w, h] = comp.bbox, id = comp.i;
    const d = Math.floor(Math.hypot(w, h)) + 6, oy = (d - h) >> 1, ox = (d - w) >> 1;
    const out = new Float32Array(d * d), t = ang - Math.PI / 2, ca = Math.cos(t), sa = Math.sin(t), c = d / 2;
    const fonte = (sx, sy) => (sx >= 0 && sy >= 0 && sx < w && sy < h && lab[(y + sy) * W + x + sx] === id ? 255 : 0);
    for (let dy = 0; dy < d; dy++) for (let dx = 0; dx < d; dx++) {
      const fx = ca * (dx - c) - sa * (dy - c) + c - ox, fy = sa * (dx - c) + ca * (dy - c) + c - oy;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      if (x0 < -1 || y0 < -1 || x0 >= w || y0 >= h) continue;
      const ax = fx - x0, ay = fy - y0;
      const v = fonte(x0, y0) * (1 - ax) * (1 - ay) + fonte(x0 + 1, y0) * ax * (1 - ay) + fonte(x0, y0 + 1) * (1 - ax) * ay + fonte(x0 + 1, y0 + 1) * ax * ay;
      out[dy * d + dx] = Math.round(v);
    }
    return { data: out, d };
  }

  function redimensionar(src, sw, sh, dw, dh) {        // equivalente ao INTER_AREA do OpenCV
    const tmp = new Float32Array(dw * sh), out = new Float32Array(dw * dh);
    const eixo = (n, m, ler, gravar) => {              // n -> m amostras
      const esc = n / m;
      for (let d = 0; d < m; d++) {
        if (m < n) {                                   // encolhe: média ponderada da faixa
          const a = d * esc, b = (d + 1) * esc;
          let s = 0;
          for (let k = Math.floor(a); k < Math.min(n, Math.ceil(b)); k++) s += ler(k) * (Math.min(k + 1, b) - Math.max(k, a));
          gravar(d, s / esc);
        } else {                                       // amplia: linear com os pesos de área
          const sx = Math.floor(d * esc);
          let f = (d + 1) - (sx + 1) * (m / n);
          f = f <= 0 ? 0 : f - Math.floor(f);
          gravar(d, ler(Math.min(sx, n - 1)) * (1 - f) + ler(Math.min(sx + 1, n - 1)) * f);
        }
      }
    };
    for (let y = 0; y < sh; y++) eixo(sw, dw, k => src[y * sw + k], (d, v) => (tmp[y * dw + d] = v));
    for (let x = 0; x < dw; x++) eixo(sh, dh, k => tmp[k * dw + x], (d, v) => (out[d * dw + x] = v));
    return out;
  }

  const arred = x => { const r = Math.round(x); return Math.abs(x - Math.trunc(x)) === 0.5 && r % 2 ? r - 1 : r; };   // arredonda como o Python
  const tmpV = new Float32Array(N * N);
  function vetor(m) {                         // máscara em pé -> vetor N x N normalizado
    const { data, d } = m;
    let x0 = d, y0 = d, x1 = -1, y1 = -1;
    for (let y = 0; y < d; y++) for (let x = 0; x < d; x++) if (data[y * d + x] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, rec = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rec[y * w + x] = data[(y + y0) * d + x + x0];
    const f = (N - 2) / Math.max(w, h), nw = Math.max(1, arred(w * f)), nh = Math.max(1, arred(h * f));
    const r = redimensionar(rec, w, h, nw, nh), q = new Float32Array(N * N), py = (N - nh) >> 1, pxx = (N - nw) >> 1;
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) q[(y + py) * N + x + pxx] = Math.round(r[y * nw + x]);
    const ref = i => (i < 0 ? -i : i >= N ? 2 * N - 2 - i : i);      // borda refletida
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) tmpV[y * N + x] = 0.25 * q[y * N + ref(x - 1)] + 0.5 * q[y * N + x] + 0.25 * q[y * N + ref(x + 1)];
    const out = new Float32Array(N * N);
    let media = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = 0.25 * tmpV[ref(y - 1) * N + x] + 0.5 * tmpV[y * N + x] + 0.25 * tmpV[ref(y + 1) * N + x]; out[y * N + x] = v; media += v; }
    media /= N * N;
    let norma = 0;
    for (let i = 0; i < N * N; i++) { out[i] -= media; norma += out[i] * out[i]; }
    norma = Math.sqrt(norma) + 1e-6;
    for (let i = 0; i < N * N; i++) out[i] /= norma;
    return out;
  }

  // ---------------------------------------------------------------- cartas
  function detectar(img, lim = 0.55) {
    const { comps, lab, branco, W, H } = extrair(img);
    const cand = [];
    for (let a = 0; a < comps.length; a++) {
      const ca = comps[a], ta = ca.tam;
      for (let b = 0; b < comps.length; b++) {
        if (b === a) continue;
        const cb = comps[b];
        if (cb.vermelho !== ca.vermelho || cb.tam < 0.35 * ta || cb.tam > 1.3 * ta) continue;
        const dx = cb.c[0] - ca.c[0], dy = cb.c[1] - ca.c[1], d = Math.hypot(dx, dy);
        if (d <= 0.6 * ta || d >= 1.9 * ta) continue;
        const ang = Math.atan2(dy, dx);
        const vb = vetor(emPe(lab, W, cb, ang));
        if (!vb) continue;
        const [nai, sb] = classificar(vb);
        if (!NAIPES.includes(nai) || sb < lim || (nai === "♥" || nai === "♦") !== ca.vermelho) continue;
        const va = vetor(emPe(lab, W, ca, ang));
        if (!va) continue;
        const [val, sa] = classificar(va);
        if (!VALORES.includes(val) || sa < lim) continue;
        cand.push({ nota: sa * sb, a, b, val, nai, ang });
      }
    }
    cand.sort((p, q) => q.nota - p.nota);
    const usadoVal = new Set(), usadoNai = new Map(), dets = [];
    for (const c of cand) {
      if (usadoVal.has(c.a) || usadoNai.has(c.a) || usadoVal.has(c.b)) continue;
      if (usadoNai.has(c.b)) {                 // o "1" e o "0" do 10 dividem o mesmo naipe
        const outro = usadoNai.get(c.b);
        if ((c.val === "1" && outro.val === "0") || (c.val === "0" && outro.val === "1")) { outro.val = "10"; usadoVal.add(c.a); }
        continue;
      }
      const det = { val: c.val, nai: c.nai, pos: comps[c.a].c, ang: c.ang, tam: comps[c.a].tam, nota: c.nota };
      usadoVal.add(c.a); usadoNai.set(c.b, det); dets.push(det);
    }
    for (const d of dets) if (d.val === "1" || d.val === "0") d.val = "10";
    return { dets, branco, W, H };
  }

  // ---------------------------------------------------------------- grupos
  function manchas(branco, W, H) {            // rótulo de cada região branca contínua, em 1/3 da escala
    const F = CFG.F, w = Math.ceil(W / F), h = Math.ceil(H / F), n = w * h;
    let m = new Uint8Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, c = 0;
      for (let yy = y * F; yy < Math.min(H, y * F + F); yy++) for (let xx = x * F; xx < Math.min(W, x * F + F); xx++) { s += branco[yy * W + xx]; c++; }
      m[y * w + x] = 2 * s >= c ? 1 : 0;
    }
    const morf = (src, r, dilata) => {         // quadrado (2r+1), separável
      const t = new Uint8Array(n), o = new Uint8Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = dilata ? 0 : 1;
        for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) { if (dilata) { if (src[y * w + k]) { v = 1; break; } } else if (!src[y * w + k]) { v = 0; break; } }
        t[y * w + x] = v;
      }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let v = dilata ? 0 : 1;
        for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) { if (dilata) { if (t[k * w + x]) { v = 1; break; } } else if (!t[k * w + x]) { v = 0; break; } }
        o[y * w + x] = v;
      }
      return o;
    };
    if (CFG.fecha) m = morf(morf(m, CFG.fecha, true), CFG.fecha, false);
    // tapa os buracos: tudo que o fundo não alcança a partir da borda
    const fundo = new Uint8Array(n), pilha = [];
    const semente = p => { if (!m[p] && !fundo[p]) { fundo[p] = 1; pilha.push(p); } };
    for (let x = 0; x < w; x++) { semente(x); semente((h - 1) * w + x); }
    for (let y = 0; y < h; y++) { semente(y * w); semente(y * w + w - 1); }
    while (pilha.length) {
      const p = pilha.pop(), x = p % w;
      if (x > 0) semente(p - 1); if (x < w - 1) semente(p + 1); if (p >= w) semente(p - w); if (p < n - w) semente(p + w);
    }
    for (let p = 0; p < n; p++) m[p] = fundo[p] ? 0 : 1;
    const r1 = rotular(m, w, h), minimo = 0.0004 * n;
    for (let p = 0; p < n; p++) if (m[p] && r1.area[r1.lab[p]] <= minimo) m[p] = 0;
    m = morf(morf(m, CFG.abre, false), CFG.abre, true);
    return { rot: rotular(m, w, h).lab, w, h, F };
  }

  function agrupar(dets, branco, W, H) {
    if (!dets.length) return [];
    const { rot, w, h, F } = manchas(branco, W, H);
    for (const d of dets) {
      const x = Math.floor(d.pos[0] / F), y = Math.floor(d.pos[1] / F), r = Math.max(1, Math.floor(d.tam / F)), cont = new Map();
      for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(w - 1, x + r); xx++) {
        const l = rot[yy * w + xx]; if (l) cont.set(l, (cont.get(l) || 0) + 1);
      }
      d.mancha = -1; let mc = 0;
      for (const [l, c] of cont) if (c > mc) { mc = c; d.mancha = l; }
    }
    const n = dets.length, pai = Array.from({ length: n }, (_, i) => i);
    const raizDe = i => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
    const dist = (i, j) => Math.hypot(dets[i].pos[0] - dets[j].pos[0], dets[i].pos[1] - dets[j].pos[1]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++)
      if (dets[i].mancha === dets[j].mancha && dist(i, j) < 5 * Math.max(dets[i].tam, dets[j].tam)) pai[raizDe(i)] = raizDe(j);
    const grupos = () => { const g = new Map(); for (let i = 0; i < n; i++) { const r = raizDe(i); if (!g.has(r)) g.set(r, []); g.get(r).push(i); } return g; };
    const naipeDominante = ids => {
      const cont = {}; let melhor = null;
      for (const i of ids) if (dets[i].val !== "2") cont[dets[i].nai] = (cont[dets[i].nai] || 0) + 1;
      for (const k in cont) if (melhor === null || cont[k] > cont[melhor]) melhor = k;
      return melhor;
    };
    // pedaços do mesmo leque na mesma mancha: grupinho de 1 ou 2 cartas (o outro canto da carta de cima)
    // ou dois pedaços do mesmo naipe
    for (let mudou = true; mudou;) {
      mudou = false;
      const g = [...grupos().entries()].sort((a, b) => a[1].length - b[1].length);
      for (const [r, ids] of g) {
        let melhor = null, md = 1e9;
        for (const [r2, ids2] of g) {
          if (r2 === r || dets[ids2[0]].mancha !== dets[ids[0]].mancha) continue;
          const pequeno = ids.length <= 2 && ids2.length > ids.length;
          const nd = naipeDominante(ids);
          if (!(pequeno || (nd !== null && nd === naipeDominante(ids2)))) continue;
          let dmin = 1e9;
          for (const i of ids) for (const j of ids2) dmin = Math.min(dmin, dist(i, j));
          if (dmin < md) { melhor = r2; md = dmin; }
        }
        if (melhor !== null && md < 13 * Math.max(...ids.map(i => dets[i].tam))) { pai[raizDe(r)] = raizDe(melhor); mudou = true; break; }
      }
    }
    const saida = [];
    for (const ids of grupos().values()) {
      const ds = ids.map(i => dets[i]).sort((a, b) => b.nota - a.nota), fica = [];
      for (const d of ds) {                    // mesma carta lida nos dois cantos
        const rep = fica.filter(e => e.val === d.val && e.nai === d.nai);
        if (rep.length && d.val !== "2" && d.val !== "A") continue;
        let dup = false;
        for (const e of rep) {
          const dd = Math.hypot(e.pos[0] - d.pos[0], e.pos[1] - d.pos[1]), t = Math.max(e.tam, d.tam);
          if (dd < 1.2 * t || (Math.cos(e.ang - d.ang) < -0.4 && dd > 3 * t && dd < 18 * t)) dup = true;
        }
        if (!dup && rep.length < 2) fica.push(d);
      }
      fica.sort((a, b) => NAIPES.indexOf(a.nai) - NAIPES.indexOf(b.nai) || ORDEM[a.val] - ORDEM[b.val]);
      const xs = fica.map(d => d.pos[0]), ys = fica.map(d => d.pos[1]), t = Math.max(...fica.map(d => d.tam));
      const media = v => v.reduce((s, x) => s + x, 0) / v.length;
      saida.push({ cartas: fica.map(d => d.val + d.nai), centro: [media(xs), media(ys)],
                   caixa: [Math.max(0, (Math.min(...xs) - 5 * t) / W), Math.max(0, (Math.min(...ys) - 5 * t) / H),
                           Math.min(1, (Math.max(...xs) + 5 * t) / W), Math.min(1, (Math.max(...ys) + 5 * t) / H)] });
    }
    saida.sort((a, b) => Math.round(a.centro[1] / (H / 6)) - Math.round(b.centro[1] / (H / 6)) || a.centro[0] - b.centro[0]);
    saida.forEach(g => delete g.centro);
    return saida;
  }

  /* lê uma imagem já na escala de trabalho: [{cartas: ["K♠", ...], caixa: [x0, y0, x1, y1] de 0 a 1}] */
  function lerEscala(img) {
    const { dets, branco, W, H } = detectar(img);
    return agrupar(dets, branco, W, H);
  }

  const api = { ESCALAS, CFG, lerEscala, detectar, extrair, agrupar };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else raiz.Leitura = api;
})(typeof self !== "undefined" ? self : this);
