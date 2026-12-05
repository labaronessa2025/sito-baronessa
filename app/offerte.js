// Offerte nell'app clienti: le tre file della schermata «Offerte», l'etichetta delle schede, il testo del tasto e le
// regole del passo consegna con i prodotti antispreco. Funzioni pure, senza DOM né memoria (provate in offerte_test.ts).
// Prezzi e offerte li calcola il server (GET /catalogo: prezzoCent effettivo, prezzoPienoCent, offerta, arrivatoOggi):
// qui non si ricalcola nessun prezzo e non si guarda l'orologio del telefono.

/** Riga del passo consegna quando nel carrello c'è un prodotto antispreco. */
export const RIGA_ANTISPRECO = "I prodotti antispreco si ritirano in negozio oggi pomeriggio.";
/** Messaggio di blocco quando la fascia di oggi pomeriggio non c'è più. */
export const ANTISPRECO_SENZA_FASCIA =
  "La fascia di oggi pomeriggio non è più disponibile: tolga i prodotti antispreco dal carrello per ordinare.";

const tipo = (p) => p?.offerta?.tipo ?? null;
const perNome = (a, b) => String(a.nome).localeCompare(String(b.nome), "it");

/**
 * Fila di un prodotto, con la stessa precedenza dell'etichetta: ogni prodotto sta in una sola fila.
 * @returns {"antispreco" | "offerte" | "arrivati" | null}
 */
function fila(p) {
  if (tipo(p) === "antispreco") return "antispreco";
  if (tipo(p) === "offerta") return "offerte";
  if (p?.arrivatoOggi === true) return "arrivati";
  return null;
}

/**
 * Le tre file della schermata «Offerte»: solo prodotti disponibili, ordinati per nome.
 * @template {{ nome: string; disponibile: boolean; offerta?: { tipo: string } | null; arrivatoOggi?: boolean }} P
 * @param {P[]} prodotti
 * @returns {{ antispreco: P[]; offerte: P[]; arrivati: P[] }}
 */
export function sezioniOfferte(prodotti) {
  /** @type {{ antispreco: P[]; offerte: P[]; arrivati: P[] }} */
  const s = { antispreco: [], offerte: [], arrivati: [] };
  for (const p of prodotti) {
    const f = p.disponibile ? fila(p) : null;
    if (f) s[f].push(p);
  }
  s.antispreco.sort(perNome);
  s.offerte.sort(perNome);
  s.arrivati.sort(perNome);
  return s;
}

/**
 * Etichetta della scheda: «Antispreco», «Offerta», «Arrivato oggi» (in quest'ordine), altrimenti nessuna.
 * @param {{ offerta?: { tipo: string } | null; arrivatoOggi?: boolean }} p
 * @returns {string | null}
 */
export function etichettaScheda(p) {
  if (tipo(p) === "antispreco") return "Antispreco";
  if (tipo(p) === "offerta") return "Offerta";
  if (p?.arrivatoOggi === true) return "Arrivato oggi";
  return null;
}

/**
 * Prezzo pieno da mostrare barrato: il listino solo se il server lo manda ed è sopra il prezzo effettivo.
 * @param {{ prezzoCent: number; prezzoPienoCent?: number | null }} p
 * @returns {number | null}
 */
export function prezzoBarrato(p) {
  const pieno = p?.prezzoPienoCent;
  return typeof pieno === "number" && pieno > p.prezzoCent ? pieno : null;
}

/**
 * Testo sul tasto «Offerte» della pagina iniziale: le offerte (antispreco compresi) disponibili oggi.
 * @param {{ nome: string; disponibile: boolean; offerta?: { tipo: string } | null; arrivatoOggi?: boolean }[]} prodotti
 */
export function testoTasto(prodotti) {
  const s = sezioniOfferte(prodotti);
  const n = s.antispreco.length + s.offerte.length;
  if (n > 0) return `${n} ${n === 1 ? "offerta" : "offerte"} oggi`;
  if (s.arrivati.length > 0) return "Arrivi e offerte";
  return "Nessuna oggi";
}

/**
 * Nel carrello c'è almeno un prodotto che il catalogo dà in antispreco.
 * @param {Record<string, unknown>} carrello
 * @param {{ id: string; offerta?: { tipo: string } | null }[]} prodotti
 */
export function conAntispreco(carrello, prodotti) {
  return prodotti.some((p) => tipo(p) === "antispreco" && Object.hasOwn(carrello, p.id));
}

/** Giorno di Roma (AAAA-MM-GG) di un istante. */
function giornoRoma(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
}

/**
 * Fascia fissa per un carrello con antispreco: il pomeriggio del giorno dell'antispreco (il giorno di Roma della sua
 * fine, `offerta.al`, mandata dal server), purché sia ancora fra le fasce del catalogo. Altrimenti `null`.
 * @param {Record<string, unknown>} carrello
 * @param {{ id: string; offerta?: { tipo: string; al: string } | null }[]} prodotti
 * @param {{ id: string; data: string }[]} fasce
 * @returns {string | null} "AAAA-MM-GG|pomeriggio"
 */
export function fasciaAntispreco(carrello, prodotti, fasce) {
  const a = prodotti.find((p) => tipo(p) === "antispreco" && Object.hasOwn(carrello, p.id));
  if (!a) return null;
  const giorno = giornoRoma(a.offerta.al);
  const f = fasce.find((x) => x.id === "pomeriggio" && x.data === giorno);
  return f ? `${f.data}|${f.id}` : null;
}

/**
 * Modalità e fascia che valgono per l'ordine. Con un prodotto antispreco: ritiro e fascia di oggi pomeriggio (vuota se
 * non c'è più), come chiede il server; altrimenti quelle scelte dal cliente. Le scelte salvate non si toccano.
 * @param {{ modalita: string; fascia: string }} scelte
 * @param {Record<string, unknown>} carrello
 * @param {{ id: string; offerta?: { tipo: string; al: string } | null }[]} prodotti
 * @param {{ id: string; data: string }[]} fasce
 * @returns {{ antispreco: boolean; modalita: string; fascia: string }}
 */
export function scelteConsegna(scelte, carrello, prodotti, fasce) {
  if (!conAntispreco(carrello, prodotti)) return { antispreco: false, modalita: scelte.modalita, fascia: scelte.fascia };
  return { antispreco: true, modalita: "ritiro", fascia: fasciaAntispreco(carrello, prodotti, fasce) ?? "" };
}

/** Il 400 del server quando un prodotto antispreco non è col ritiro di oggi pomeriggio. */
const ERRORE_ANTISPRECO = "I prodotti antispreco si ritirano in negozio oggi pomeriggio: scelga il ritiro o tolga il prodotto.";

/**
 * Rifiuto dell'ordine dopo il quale si rilegge il catalogo: la fascia finita (409 con le fasce; alle 20:30 finisce
 * anche l'antispreco) o l'antispreco che l'app non conosceva (400 del server). I «cambiati» hanno il loro ramo.
 * @param {{ stato: number; errore?: string | null; extra?: Record<string, unknown> | null }} r
 */
export function rifiutoDaRileggere(r) {
  if (r.stato === 409 && Array.isArray(r.extra?.fasce)) return true;
  return r.stato === 400 && r.errore === ERRORE_ANTISPRECO;
}
