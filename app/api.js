// Chiamate dell'app clienti alla funzione `app`. Nessun accesso al DOM.
// Ogni metodo restituisce { ok: true, dati } oppure { ok: false, stato, errore, extra }; senza rete stato 0.
// La chiave del cliente vive in una variabile (vale per la sessione anche se la memoria del browser non scrive)
// e si copia in memoria per le visite successive.
import { normalizzaCodiceAmico } from "./tessera.js";

export const BASE_PRODUZIONE = "https://wbcszvjszruatmpigncd.supabase.co/functions/v1/app";
export const ERRORE_RETE = "Non c'è rete. Il carrello è al sicuro: riprovi fra poco.";
export const ERRORE_GENERICO = "Qualcosa non ha funzionato. Riprovi fra poco.";
export const CHIAVE_MEMORIA = "baronessa.chiave";
// negozio scelto da chi non ha ancora la chiave (con la chiave il negozio lo decide il server)
export const CHIAVE_NEGOZIO = "baronessa.negozio";
const ATTESA_MS = 15000;
// la foto dello scontrino pesa fino a 3 MB: col segnale del negozio l'invio può durare più di 15 secondi
const ATTESA_SCONTRINO_MS = 60000;
// senza risposta lo scontrino potrebbe essere arrivato lo stesso: niente «carrello» e niente invito a ripetere subito
export const ERRORE_RETE_SCONTRINO = "Non abbiamo ricevuto risposta. Fra poco guardi la tessera: se i timbri non ci sono, riprovi.";

/**
 * Esito di GET /io. Solo un 403 vuol dire profilo sconosciuto (si chiedono nome e telefono);
 * rete assente, 5xx o tempo scaduto non dicono nulla sul profilo e non portano mai alla registrazione.
 * @returns {"riconosciuta" | "sconosciuta" | "irraggiungibile"}
 */
export function esitoIo(r) {
  if (r.ok) return "riconosciuta";
  if (r.stato === 403) return "sconosciuta";
  return "irraggiungibile";
}

/**
 * Indirizzo e comune del profilo da mettere nella consegna: valgono insieme e solo se l'indirizzo è ancora vuoto
 * (dopo un cambio di telefono o con la memoria cancellata), così il comune non resta quello predefinito.
 * @param {{ indirizzo: string; comune?: string }} consegna @param {{ indirizzo?: string | null; comune?: string | null } | null} cliente
 * @returns {{ indirizzo?: string; comune?: string }}
 */
export function consegnaDalProfilo(consegna, cliente) {
  if (consegna.indirizzo || !cliente) return {};
  /** @type {{ indirizzo?: string; comune?: string }} */
  const out = {};
  if (cliente.indirizzo) out.indirizzo = cliente.indirizzo;
  if (cliente.comune) out.comune = cliente.comune;
  return out;
}

/**
 * `copia` (nell'app: copiaChiave di nativa.js) riceve ogni chiave scritta o cancellata, per tenerne una copia fuori dal WebView.
 * @param {{ base: string; memoria: { leggi(k: string): string | null; scrivi(k: string, v: string | null): void };
 *   fetch: (url: string, init?: RequestInit) => Promise<Response>; copia?: (chiave: string | null) => unknown }} opz
 */
export function crea({ base, memoria, fetch, copia }) {
  /** @type {string | null} */
  let chiave = null;
  try {
    chiave = memoria.leggi(CHIAVE_MEMORIA) || null;
  } catch {
    chiave = null;
  }

  /** @type {string | null} */
  let negozio = null;
  try {
    negozio = memoria.leggi(CHIAVE_NEGOZIO) || null;
  } catch {
    negozio = null;
  }

  // la chiave in memoria non vale più (/io 403 o catalogo che chiede la scelta): per il catalogo si fa come senza
  // chiave, ma la chiave non si cancella (un 403 può anche essere il servizio spento)
  let rifiutata = false;

  /** @param {string | null} k */
  function salvaChiave(k) {
    chiave = k;
    rifiutata = false;
    try {
      memoria.scrivi(CHIAVE_MEMORIA, k);
    } catch {
      // memoria del browser piena o vietata: la chiave resta valida per questa sessione
    }
    try {
      Promise.resolve(copia?.(k)).catch(() => {});
    } catch {
      // la copia è una rete di sicurezza: mai un errore
    }
  }

  /**
   * @param {string} metodo @param {string} percorso @param {unknown} [corpo]
   * @param {{ attesaMs?: number; erroreRete?: string }} [opz] attesa e testo senza rete diversi dal solito
   * @returns {Promise<any>}
   */
  async function chiama(metodo, percorso, corpo, opz = {}) {
    /** @type {Record<string, string>} */
    const headers = {};
    if (chiave) headers["x-app-chiave"] = chiave;
    if (corpo !== undefined) headers["content-type"] = "application/json";
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), opz.attesaMs ?? ATTESA_MS) : null;
    /** @type {Response} */
    let r;
    try {
      r = await fetch(base + percorso, {
        method: metodo,
        headers,
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        cache: "no-store",
        signal: ctrl ? ctrl.signal : undefined,
      });
    } catch {
      return { ok: false, stato: 0, errore: opz.erroreRete ?? ERRORE_RETE };
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
    /** @type {any} */
    let dati = null;
    try {
      dati = await r.json();
    } catch {
      dati = null;
    }
    if (r.ok && dati && typeof dati === "object") return { ok: true, dati };
    const { errore, ...extra } = dati && typeof dati === "object" ? dati : {};
    return { ok: false, stato: r.status, errore: typeof errore === "string" && errore ? errore : ERRORE_GENERICO, extra };
  }

  /** @param {any} r */
  function conChiave(r) {
    if (r.ok && typeof r.dati.chiave === "string") salvaChiave(r.dati.chiave);
    return r;
  }

  /**
   * Aggiunge il negozio al corpo solo se c'è (senza, il server usa l'unico negozio acceso).
   * @param {Record<string, unknown>} corpo @param {string | null | undefined} n
   */
  const conNegozio = (corpo, n) => (typeof n === "string" && n ? { ...corpo, negozio: n } : corpo);

  return {
    negozi: () => chiama("GET", "/negozi"),
    // con una chiave riconosciuta il negozio è quello della chiave: il parametro si manda solo senza chiave (o con
    // una chiave rifiutata) e con un negozio scelto
    catalogo: () => chiama("GET", (!chiave || rifiutata) && negozio ? `/catalogo?negozio=${encodeURIComponent(negozio)}` : "/catalogo"),
    // sezione Negozio (contatti, apertura, banco in foto, storie): stesse regole del catalogo per il negozio
    negozio: () => chiama("GET", (!chiave || rifiutata) && negozio ? `/negozio?negozio=${encodeURIComponent(negozio)}` : "/negozio"),
    /** «Cosa vorresti trovare?»: una al giorno, serve la chiave (anche di un profilo provvisorio). @param {string} testo */
    richiesta: (testo) => chiama("POST", "/richiesta", { testo }),
    // provvisorio: true = «ordino lo stesso» senza codice; il campo si manda solo allora (senza, il server risponde come sempre).
    // codiceAmico facoltativo, già sistemato (spazi tolti, maiuscolo): si manda solo se scritto; l'esito torna in `amico`
    // («ok», «non_valido», «non_nuovo») e un codice sbagliato non blocca mai la registrazione
    /** @param {string} nome @param {string} telefono @param {string | null} [n] @param {boolean} [provvisorio] @param {string} [codiceAmico] */
    registra: async (nome, telefono, n, provvisorio = false, codiceAmico = "") => {
      const corpo = provvisorio ? { nome, telefono, provvisorio: true } : { nome, telefono };
      const codice = normalizzaCodiceAmico(codiceAmico);
      return conChiave(await chiama("POST", "/registra", conNegozio(codice ? { ...corpo, codiceAmico: codice } : corpo, n)));
    },
    /** @param {string} telefono @param {string} codice @param {string | null} [n] */
    ricollega: async (telefono, codice, n) => conChiave(await chiama("POST", "/ricollega", conNegozio({ telefono, codice }, n))),
    io: () => chiama("GET", "/io"),
    /** App iOS: registra il token APNs di questo telefono per le notifiche dell'ordine (401 senza chiave, 409 altro negozio). @param {string} token */
    iscriviApp: (token) => chiama("POST", "/notifiche/app", { token }),
    // notifiche scelte dal cliente (solo app): tre booleani sempre insieme; «Avvisami» per un prodotto finito
    preferenze: () => chiama("GET", "/notifiche/preferenze"),
    /** @param {{ offerte: boolean; ordine: boolean; avvisami: boolean }} p */
    salvaPreferenze: (p) => chiama("POST", "/notifiche/preferenze", p),
    /** @param {string} prodottoId */
    avvisami: (prodottoId) => chiama("POST", "/avvisami", { prodottoId }),
    /** @param {string} prodottoId */
    togliAvvisami: (prodottoId) => chiama("DELETE", "/avvisami", { prodottoId }),
    /** @param {unknown} corpo */
    ordina: (corpo) => chiama("POST", "/ordine", corpo),
    /** @param {string} id */
    annulla: (id) => chiama("POST", "/ordine/annulla", { id }),
    elimina: async () => {
      const r = await chiama("POST", "/profilo/elimina", {});
      if (r.ok) salvaChiave(null);
      return r;
    },
    // tessera: timbri, buoni, amico, livello, compleanno e movimenti del cliente (403 senza profilo)
    tessera: () => chiama("GET", "/tessera"),
    /** Giorno e mese del compleanno, una volta sola (409 se già segnato). @param {number} giorno @param {number} mese */
    compleanno: (giorno, mese) => chiama("POST", "/compleanno", { giorno: Number(giorno), mese: Number(mese) }),
    /**
     * Scontrino in foto: il corpo di corpoScontrino (tessera.js), mai le righe lette. Esiti 200: accettato, verifica,
     * rifiutato, troppo_poco; 403 provvisorio, 429 troppi tentativi, 400 foto non valida.
     * @param {{ dati: Record<string, unknown>; daTelefono: boolean; jpeg: string }} corpo
     */
    scontrino: (corpo) => chiama("POST", "/scontrino", corpo, { attesaMs: ATTESA_SCONTRINO_MS, erroreRete: ERRORE_RETE_SCONTRINO }),
    haChiave: () => chiave !== null,
    /** La chiave non è più riconosciuta: il catalogo si chiede come senza chiave (finché non arriva una chiave nuova). */
    trattaDaSenzaChiave: () => {
      rifiutata = true;
    },
    chiaveRifiutata: () => rifiutata,
    /** @returns {string | null} */
    negozioScelto: () => negozio,
    /** @param {string} id */
    scegliNegozio: (id) => {
      negozio = id;
      try {
        memoria.scrivi(CHIAVE_NEGOZIO, id);
      } catch {
        // memoria del browser piena o vietata: la scelta vale per questa sessione
      }
    },
  };
}
