// Service worker dell'app clienti: tiene in memoria i file dell'app per aprirla anche con poca rete.
// Le chiamate alla funzione (altro dominio) non passano mai di qui: si intercettano solo i GET della stessa origine.
// A ogni modifica dei file si cambia VERSIONE, così la cache vecchia si butta. JS e CSS arrivano comunque prima dalla rete.
const VERSIONE = "baronessa-app-v30";
// le foto dei prodotti stanno in una cache a parte, che non si butta a ogni versione: sono tante e cambiano di rado
const CACHE_FOTO = "baronessa-foto-v1";
const FILE = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "api.js",
  "nativa.js",
  "notifiche.js",
  "carrello.js",
  "vetrina.js",
  "offerte.js",
  "negozio.js",
  "contenuti.js",
  "foto-prodotti.js",
  "scontrino.js",
  "tessera.js",
  "manifest.webmanifest",
  "fonts/bricolage.woff2",
  "fonts/figtree-400.woff2",
  "fonts/figtree-500.woff2",
  "fonts/figtree-700.woff2",
  "img/logo.png",
  "img/avatar/galatina.png",
  "img/banco.jpg",
  "img/cassetta.webp",
  "img/cachi.webp",
  "img/castagne.webp",
  "img/melagrana.webp",
  "img/zucca.webp",
  "img/basilico.webp",
  "img/ricette/orecchiette-cime-di-rapa.webp",
  "img/ricette/minestra-di-verdure.webp",
  "img/ricette/insalata-di-arance.webp",
  "img/ricette/pittule-al-cavolfiore.webp",
  "img/ricette/cavolfiore-in-padella.webp",
  "img/ricette/finocchi-gratinati.webp",
  "img/ricette/verza-e-patate.webp",
  "img/ricette/cicoria-ripassata.webp",
  "img/ricette/lampascioni-all-olio.webp",
  "img/ricette/vellutata-di-zucca.webp",
  "img/ricette/pasta-e-broccoli.webp",
  "img/ricette/macedonia-d-inverno.webp",
  "img/icona-180.png",
  "img/icona-192.png",
  "img/icona-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSIONE).then((c) => c.addAll(FILE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomi) => Promise.all(nomi.filter((n) => n.startsWith("baronessa-app-") && n !== VERSIONE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // pagina: prima la rete (per avere subito l'ultima versione), la copia in memoria se non c'è rete
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("index.html", { ignoreSearch: true })));
    return;
  }
  // codice e stili: prima la rete, così un aggiornamento arriva anche se VERSIONE non è cambiata;
  // la copia nuova sostituisce quella in memoria, che resta il ripiego senza rete
  const percorso = new URL(req.url).pathname;
  if (percorso.endsWith(".js") || percorso.endsWith(".css")) {
    e.respondWith(
      fetch(req)
        .then((r) => {
          if (r.ok) {
            const copia = r.clone();
            caches.open(VERSIONE).then((c) => c.put(req, copia)).catch(() => {});
          }
          return r;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r ?? Response.error())),
    );
    return;
  }
  // foto dei prodotti: dalla cache delle foto; se mancano, dalla rete e se ne tiene una copia
  if (percorso.includes("/img/prodotti/")) {
    e.respondWith(
      caches.open(CACHE_FOTO).then((c) =>
        c.match(req).then((r) =>
          r ?? fetch(req).then((n) => {
            if (n.ok) c.put(req, n.clone()).catch(() => {});
            return n;
          })
        )
      ),
    );
    return;
  }
  // immagini e font: dalla memoria, dalla rete solo se mancano
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((r) => r ?? fetch(req)));
});
