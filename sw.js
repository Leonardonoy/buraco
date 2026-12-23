/* Guarda o app no aparelho para abrir sem internet. Mudou algum arquivo? Troque a versão. */
const VERSAO = "buraco-71c05cd";
const ARQUIVOS = ["./", "index.html", "regras.js", "leitura.js", "moldes.js", "manifest.webmanifest", "icone-192.png", "icone-512.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
