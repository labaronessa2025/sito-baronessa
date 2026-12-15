// Sezione Negozio dell'app clienti: cartellini del banco, contatti, storie e risposta a «Cosa vorrebbe trovare?».
// Funzioni pure, senza DOM né memoria del browser (provate in negozio_web_test.ts). Nome e prezzo dei cartellini vengono
// sempre dal catalogo che l'app ha già (offerte comprese): il cartellino porta solo il prodotto e la posizione.
import { aPezzi, formatoPrezzo, passoMilli } from "./carrello.js";

export const GRAZIE_RICHIESTA = "Grazie, l'abbiamo segnato.";

/** @param {unknown} v */
const numero = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : null);

/**
 * «Finito per oggi»: un solo predicato per cartellini, scheda del prodotto e lista di Ordina. Solo un `false` esplicito:
 * `vistaCatalogo` manda sempre un booleano.
 * @param {{ disponibile?: unknown } | null | undefined} p
 */
export const finito = (p) => p?.disponibile === false;

/**
 * Cartellini da mostrare sulla foto del banco, nell'ordine ricevuto. Un prodotto che non è nel catalogo (tolto dalla
 * vendita) o senza prezzo non ha cartellino; un prodotto finito sì, spento. Il prezzo è senza «€», come sui cartellini.
 * x e y sono il punto toccato dal titolare, in percentuale della foto (0..100): il cartellino si centra lì.
 * @param {unknown} cartellini
 * @param {unknown} prodotti
 * @returns {{ prodottoId: string; x: number; y: number; nome: string; prezzoTesto: string; finito: boolean }[]}
 */
export function cartelliniVisibili(cartellini, prodotti) {
  if (!Array.isArray(cartellini) || !Array.isArray(prodotti)) return [];
  /** @type {Map<string, any>} */
  const perId = new Map(prodotti.map((p) => [p?.id, p]));
  const out = [];
  for (const c of cartellini) {
    const p = perId.get(c?.prodottoId);
    const x = numero(c?.x);
    const y = numero(c?.y);
    if (!p || x === null || y === null) continue;
    if (!(typeof p.prezzoCent === "number" && p.prezzoCent > 0)) continue;
    out.push({
      prodottoId: String(p.id),
      x,
      y,
      nome: String(p.nome ?? ""),
      prezzoTesto: formatoPrezzo(p.prezzoCent).replace(" €", ""),
      finito: finito(p),
    });
  }
  return out;
}

/**
 * Classi che tengono dentro la foto un cartellino posato vicino al bordo (il punto resta quello del titolare): centrato sul
 * punto, ancorato al bordo per x < 12, x > 88, y < 8, y > 92. Il banco usa la stessa regola (banco/api.js, provata punto
 * per punto in banco_web_test.ts).
 * @param {{ x: number; y: number }} c
 */
export function bordiCartellino(c) {
  return `${c.x < 12 ? " a-sx" : c.x > 88 ? " a-dx" : ""}${c.y < 8 ? " in-alto" : c.y > 92 ? " in-basso" : ""}`;
}

/**
 * Cifre di un numero italiano con il prefisso 39 davanti: "+39 342…", "0039 342…", "342…" e "0836…" → "39…".
 * Un cellulare senza prefisso ha al massimo 10 cifre e comincia con 3 (anche 393…, che non è il prefisso).
 * @param {unknown} v
 * @returns {string | null}
 */
function cifreItaliane(v) {
  if (typeof v !== "string") return null;
  let c = v.trim().replace(/[^\d+]/g, "");
  if (c.startsWith("+")) c = c.slice(1);
  else if (c.startsWith("00")) c = c.slice(2);
  else if (c.startsWith("0") || (c.startsWith("3") && c.length <= 10)) c = `39${c}`;
  if (!/^\d+$/.test(c) || c.length < 8 || c.length > 15) return null;
  return c;
}

/**
 * Collegamenti dei tasti Chiama, WhatsApp e Indicazioni (Mappe di Apple). Un campo vuoto o non valido → null (il tasto
 * non si mostra). `telefono` può essere "" e `whatsapp` null.
 * @param {{ telefono?: unknown; whatsapp?: unknown; indirizzo?: unknown } | null | undefined} negozio
 * @returns {{ chiama: string | null; whatsapp: string | null; mappe: string | null }}
 */
export function linkContatti(negozio) {
  const tel = cifreItaliane(negozio?.telefono);
  const wa = cifreItaliane(negozio?.whatsapp);
  const indirizzo = typeof negozio?.indirizzo === "string" ? negozio.indirizzo.trim() : "";
  return {
    chiama: tel ? `tel:+${tel}` : null,
    whatsapp: wa ? `https://wa.me/${wa}` : null,
    mappe: indirizzo ? `https://maps.apple.com/?q=${encodeURIComponent(indirizzo)}` : null,
  };
}

/**
 * Storie di una categoria ("raffaele" o "laboratorio"), dalla più nuova. Non modifica l'elenco ricevuto.
 * @template {{ categoria?: unknown; creata?: unknown }} T
 * @param {T[] | null | undefined} storie
 * @param {string} categoria
 * @returns {T[]}
 */
export function storieDi(storie, categoria) {
  if (!Array.isArray(storie)) return [];
  const t = (/** @type {T} */ s) => Date.parse(String(s.creata ?? "")) || 0;
  return storie.filter((s) => s?.categoria === categoria).sort((a, b) => t(b) - t(a));
}

/**
 * Testo dopo l'invio di «Cosa vorresti trovare?»: riuscito → grazie; altrimenti il messaggio ricevuto (409 «già mandata
 * oggi», 400, rete assente: l'api dà sempre un testo).
 * @param {{ ok: boolean; stato?: number; errore?: string; dati?: unknown }} esito
 */
export function testoRichiesta(esito) {
  return esito.ok ? GRAZIE_RICHIESTA : String(esito.errore ?? "");
}

// ------------------------------------------------------------------ contenuti: ricette, stagione, provenienza, saluto
// I contenuti (web/contenuti.js) arrivano col sito; i prodotti sono quelli del catalogo (vistaCatalogo: il server manda
// solo gli attivi e non manda il campo `attivo`, che qui si controlla solo se c'è).

/**
 * In vendita adesso: attivo (o senza il campo), disponibile e con un prezzo.
 * @param {any} p
 */
const inVendita = (p) => !!p && p.attivo !== false && p.disponibile === true && typeof p.prezzoCent === "number" && p.prezzoCent > 0;

const PARTI_ROMA = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Rome", month: "numeric", hour: "numeric", hourCycle: "h23" });
/** @param {Date} adesso @param {"month" | "hour"} tipo */
const parteRoma = (adesso, tipo) => Number(PARTI_ROMA.formatToParts(adesso).find((x) => x.type === tipo)?.value);

/** Mese di Roma (1..12), non quello del telefono. @param {Date} adesso */
export function meseRoma(adesso) {
  return parteRoma(adesso, "month");
}

/**
 * Fascia del saluto dall'ora di Roma: mattina dalle 5:00 alle 12:59, pomeriggio dalle 13:00 alle 17:59, sera il resto.
 * @param {Date} adesso
 * @returns {"mattina" | "pomeriggio" | "sera"}
 */
export function fasciaSaluto(adesso) {
  const ora = parteRoma(adesso, "hour");
  if (ora >= 5 && ora < 13) return "mattina";
  if (ora >= 13 && ora < 18) return "pomeriggio";
  return "sera";
}

/**
 * Ricette del mese, nell'ordine del file.
 * @template {{ mesi?: unknown }} R
 * @param {R[] | null | undefined} ricette @param {number} mese
 * @returns {R[]}
 */
export function ricetteDelMese(ricette, mese) {
  if (!Array.isArray(ricette)) return [];
  return ricette.filter((r) => Array.isArray(r?.mesi) && r.mesi.includes(mese));
}

/**
 * Ingredienti della ricetta da mettere nel carrello: quelli del catalogo in vendita adesso, con la quantità in millesimi
 * (kg già in millesimi; le altre unità a pezzi, × 1000). `mancano` sono i nomi di quelli del catalogo che oggi non ci sono
 * (finiti, tolti dalla vendita, senza prezzo); gli ingredienti fuori catalogo (olio, sale) non sono né aggiunti né mancanti.
 * @param {{ ingredienti?: { prodottoId: string | null; testo: string; quantita: number | null }[] } | null | undefined} ricetta
 * @param {any[] | null | undefined} prodotti
 * @returns {{ daAggiungere: { prodotto: any; quantitaMilli: number }[]; mancano: string[] }}
 */
export function ingredientiDaAggiungere(ricetta, prodotti) {
  /** @type {{ prodotto: any; quantitaMilli: number }[]} */
  const daAggiungere = [];
  /** @type {string[]} */
  const mancano = [];
  if (!ricetta || !Array.isArray(ricetta.ingredienti)) return { daAggiungere, mancano };
  const perId = new Map((Array.isArray(prodotti) ? prodotti : []).map((p) => [p?.id, p]));
  for (const i of ricetta.ingredienti) {
    if (i?.prodottoId === null || i?.prodottoId === undefined) continue;
    const p = perId.get(i.prodottoId);
    const q = Number(i.quantita);
    if (!inVendita(p) || !(Number.isInteger(q) && q > 0)) {
      mancano.push(String(i.testo ?? ""));
      continue;
    }
    daAggiungere.push({ prodotto: p, quantitaMilli: p.unita === "kg" ? q : q * 1000 });
  }
  return { daAggiungere, mancano };
}

/**
 * Quanti tocchi di `cambia` danno la quantità voluta: per i prodotti a pezzi pagati al kg i pezzi più vicini ai kg
 * chiesti (almeno uno), per gli altri i passi del carrello (mezzo kg o un pezzo), almeno uno.
 * @param {{ unita: string; pesoMedioG?: number | null }} prodotto @param {number} quantitaMilli
 */
export function passiIngrediente(prodotto, quantitaMilli) {
  const passo = aPezzi(prodotto) ? /** @type {number} */ (prodotto.pesoMedioG) : passoMilli(prodotto.unita);
  return Math.max(1, Math.round(quantitaMilli / passo));
}

/**
 * Messaggio dopo «Aggiungi gli ingredienti».
 * @param {number} aggiunti @param {string[]} mancano
 */
export function testoAggiunti(aggiunti, mancano) {
  const prima = aggiunti === 0
    ? "Nessun prodotto aggiunto."
    : aggiunti === 1 ? "Aggiunto 1 prodotto." : `Aggiunti ${aggiunti} prodotti.`;
  return mancano.length ? `${prima} Oggi non c'è: ${mancano.join(", ")}.` : prima;
}

/**
 * Cosa fare con il catalogo riletto in sottofondo (all'apertura di Negozio e al ritorno in primo piano), perché prezzo e
 * «Finito» dei cartellini non siano mai vecchi:
 * - "ignora": errore di rete o del server, restano i dati di prima (nessuna schermata d'errore al posto di quella buona);
 * - "ricarica": è cambiato il negozio, o il server chiede di sceglierlo: si rifà il caricamento completo;
 * - "uguale": nulla di nuovo, non si ridisegna (il testo che il cliente sta scrivendo resta);
 * - "aggiorna": prezzi, offerte o disponibilità cambiati.
 * @param {{ negozio?: { id?: unknown } } | null | undefined} attuale il catalogo che l'app mostra
 * @param {{ ok: boolean; dati?: any } | null | undefined} risposta di GET /catalogo
 * @param {boolean} chiedeScelta la risposta d'errore chiede di scegliere il negozio
 * @returns {"ignora" | "ricarica" | "uguale" | "aggiorna"}
 */
export function esitoRilettura(attuale, risposta, chiedeScelta) {
  if (!risposta?.ok) return chiedeScelta ? "ricarica" : "ignora";
  if (!attuale || !risposta.dati || risposta.dati.negozio?.id !== attuale.negozio?.id) return "ricarica";
  return JSON.stringify(risposta.dati) === JSON.stringify(attuale) ? "uguale" : "aggiorna";
}

const CATEGORIA_LABORATORIO = "Laboratorio (pronti)";

/**
 * Prodotti di stagione nel mese, fra quelli in vendita, nell'ordine del catalogo, col consiglio di conservazione.
 * Mai quelli che ci sono tutto l'anno (12 mesi) né i pronti del laboratorio: non sono «di stagione», e il loro consiglio
 * di conservazione resta nella scheda del prodotto.
 * @param {Record<string, { mesi: number[]; conservazione: string }> | null | undefined} stagioni
 * @param {any[] | null | undefined} prodotti @param {number} mese
 * @returns {{ prodotto: any; conservazione: string }[]}
 */
export function diStagione(stagioni, prodotti, mese) {
  if (!stagioni || !Array.isArray(prodotti)) return [];
  const out = [];
  for (const p of prodotti) {
    const s = inVendita(p) && p.categoria !== CATEGORIA_LABORATORIO && Object.hasOwn(stagioni, p.id) ? stagioni[p.id] : null;
    if (s && Array.isArray(s.mesi) && new Set(s.mesi).size < 12 && s.mesi.includes(mese)) out.push({ prodotto: p, conservazione: s.conservazione });
  }
  return out;
}

/**
 * Consiglio di conservazione per la scheda del prodotto (anche per quelli di tutto l'anno e del laboratorio); "" se manca.
 * @param {Record<string, { mesi: number[]; conservazione: string }> | null | undefined} stagioni @param {string} id
 */
export function conservazioneDi(stagioni, id) {
  const s = stagioni && Object.hasOwn(stagioni, id) ? stagioni[id] : null;
  return typeof s?.conservazione === "string" ? s.conservazione.trim() : "";
}

/**
 * Prodotti in vendita con la provenienza scritta dal titolare, nell'ordine del catalogo.
 * @template P
 * @param {P[] | null | undefined} prodotti
 * @returns {P[]}
 */
export function conProvenienza(prodotti) {
  if (!Array.isArray(prodotti)) return [];
  return prodotti.filter((p) => inVendita(p) && typeof (/** @type {any} */ (p)).provenienza === "string" && (/** @type {any} */ (p)).provenienza.trim() !== "");
}

/**
 * Saluto del negozio per la fascia dell'ora di Roma, scelto con `casuale` (0 ≤ x < 1). Col nome prende il posto di
 * «{nome}»; senza nome si toglie «, {nome}» (i saluti hanno la virgola solo lì). Fascia vuota → "".
 * @param {{ mattina: string[]; pomeriggio: string[]; sera: string[] }} saluti
 * @param {Date} adesso @param {string | null | undefined} nome @param {() => number} casuale
 */
export function saluto(saluti, adesso, nome, casuale) {
  const lista = saluti?.[fasciaSaluto(adesso)];
  if (!Array.isArray(lista) || lista.length === 0) return "";
  const k = Math.min(lista.length - 1, Math.max(0, Math.floor(casuale() * lista.length)));
  const frase = String(lista[k]);
  const n = typeof nome === "string" ? nome.trim() : "";
  if (n) return frase.replaceAll("{nome}", n);
  const senza = frase.replace(/\s*,\s*\{nome\}/g, "").replace(/\{nome\}[,\s]*/g, "").trim();
  return senza.charAt(0).toUpperCase() + senza.slice(1);
}

// ------------------------------------------------------------------ pallini del banco (15/12/2026)
// Sulla foto ogni prodotto è un pallino piccolo; toccandolo compare un fumetto con prezzo e nome. Toccando la foto si apre
// a tutto schermo, già ingrandita, e si sposta e ingrandisce con le dita: pallini e fumetto restano della stessa misura.

/** Margine minimo del fumetto dai bordi, in pixel. */
const MARGINE_FUMETTO = 8;
/** Ingrandimento massimo a tutto schermo. */
export const ZOOM_MAX = 5;

/**
 * Dove sta il fumetto largo `larghezza` sopra un pallino in `cx` di un contenitore largo `W`: centrato, ma mai oltre 8
 * pixel dai bordi. `sposta` va aggiunto al centro (translateX), `freccia` è la distanza della freccia dal bordo sinistro.
 * @param {number} cx @param {number} larghezza @param {number} W
 * @returns {{ sposta: number; freccia: number }}
 */
export function posaFumetto(cx, larghezza, W) {
  const sx = Math.max(MARGINE_FUMETTO, Math.min(cx - larghezza / 2, W - larghezza - MARGINE_FUMETTO));
  return { sposta: sx - cx, freccia: cx - sx };
}

/**
 * Tiene la foto ingrandita dentro lo schermo: se è più piccola dello schermo sta al centro, altrimenti nessun bordo nero.
 * @param {{ k: number; x: number; y: number }} z @param {{ w: number; h: number }} base @param {number} W @param {number} H
 */
function limitaVista(z, base, W, H) {
  const w = base.w * z.k, h = base.h * z.k;
  return {
    k: z.k,
    x: w <= W ? (W - w) / 2 : Math.min(0, Math.max(W - w, z.x)),
    y: h <= H ? (H - h) / 2 : Math.min(0, Math.max(H - h, z.y)),
  };
}

/**
 * Vista di partenza a tutto schermo: la foto (larghezza/altezza = `rapporto`) entra intera nello schermo W×H (`base`),
 * poi si ingrandisce fino a riempire l'altezza (al massimo 5) e si centra sul punto toccato `px` (0..1 della larghezza).
 * @param {number} W @param {number} H @param {number} rapporto @param {number} px
 */
export function vistaIniziale(W, H, rapporto, px) {
  let w = W, h = W / rapporto;
  if (h > H) { h = H; w = H * rapporto; }
  const k = Math.min(ZOOM_MAX, Math.max(1, H / h));
  return { base: { w, h }, z: limitaVista({ k, x: W / 2 - px * w * k, y: (H - h * k) / 2 }, { w, h }, W, H) };
}

/**
 * Ingrandimento `k` (limitato a 1..5) attorno al punto (cx, cy) dello schermo: quel punto resta sotto le dita.
 * @param {{ k: number; x: number; y: number }} z @param {number} k @param {number} cx @param {number} cy
 * @param {{ w: number; h: number }} base @param {number} W @param {number} H
 */
export function zoomVerso(z, k, cx, cy, base, W, H) {
  const n = Math.min(ZOOM_MAX, Math.max(1, k));
  return limitaVista({ k: n, x: cx - (cx - z.x) * (n / z.k), y: cy - (cy - z.y) * (n / z.k) }, base, W, H);
}

/**
 * Anta toccata sulla foto intera: le ante occupano la foto in parti uguali, da sinistra (`px` da 0 a 1 della larghezza).
 * @param {number} px @param {number} quante
 */
export function anteToccata(px, quante) {
  if (!(quante > 0)) return 0;
  const x = Number.isFinite(px) ? px : 0;
  return Math.min(quante - 1, Math.max(0, Math.floor(x * quante)));
}

const PAROLE_VUOTE = new Set(["con", "il", "lo", "la", "le", "gli", "di", "del", "della", "dei", "delle", "al", "alla", "allo", "ai", "alle", "in", "per", "da", "un", "una", "e", "ed", "d"]);
/** Parole utili di un testo: minuscole, senza accenti, senza parole vuote; ognuna ridotta alla radice (senza l'ultima vocale). */
function radici(testo) {
  return String(testo ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z]+/g, " ")
    .split(" ")
    .filter((p) => p.length >= 3 && !PAROLE_VUOTE.has(p))
    .map((p) => p.replace(/[aeiou]$/, ""));
}

/**
 * La ricetta di cui parla il testo di una storia (per il tasto «Vedi la ricetta»), oppure null. Una ricetta vale se il testo
 * contiene tutte le parole utili del titolo, o almeno due («orecchiette con cime di rapa» → «Orecchiette con le cime di
 * rapa»); singolare e plurale contano uguale (cima/cime). A parità vince quella con più parole trovate, poi la prima.
 * @template {{ titolo: string }} R
 * @param {unknown} testo
 * @param {R[] | null | undefined} ricette
 * @returns {R | null}
 */
export function ricettaNelTesto(testo, ricette) {
  if (!Array.isArray(ricette) || typeof testo !== "string" || !testo.trim()) return null;
  const nelTesto = new Set(radici(testo));
  let meglio = null;
  let punti = 0;
  for (const r of ricette) {
    const chiavi = [...new Set(radici(r?.titolo))];
    if (!chiavi.length) continue;
    const trovate = chiavi.filter((c) => nelTesto.has(c)).length;
    if ((trovate === chiavi.length || trovate >= 2) && trovate > punti) {
      meglio = r;
      punti = trovate;
    }
  }
  return meglio;
}
