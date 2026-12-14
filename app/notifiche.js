// Notifiche scelte dal cliente nell'app: testi, regole di visibilità e «consenso da salvare». Nessun accesso al DOM.
// Interruttori e «Avvisami» esistono solo nell'app nativa e solo con il profilo riconosciuto: nel sito non compaiono.
import { ERRORE_GENERICO } from "./api.js";

/** Segno in memoria: il cliente ha detto sì ma le preferenze non sono ancora arrivate al server. */
export const CHIAVE_CONSENSO = "baronessa.consenso-da-salvare";
export const PREFERENZE_TUTTE = Object.freeze({ offerte: true, ordine: true, avvisami: true });
export const TESTO_ERRORE_PUSH = "Non siamo riusciti ad attivare gli avvisi su questo telefono. Riprovi più tardi.";
export const TESTO_BLOCCATE = "Le notifiche sono bloccate su questo telefono. Le riattivi nelle Impostazioni.";

export const TESTO_RIQUADRO = Object.freeze({
  titolo: "Vuole ricevere i nostri avvisi?",
  testo: "Le diremo quando il suo ordine è pronto e le manderemo le offerte del giorno e gli arrivi (al massimo due a settimana). Potrà spegnerli dal profilo.",
  annulla: "Non ora",
  conferma: "Sì, avvisatemi",
  fatto: "Va bene: la avviseremo noi.",
  negato: "Nessun problema. Potrà attivare gli avvisi dalle Impostazioni del telefono.",
});

const VOCI = [
  ["offerte", "Offerte e arrivi (al massimo due a settimana)"],
  ["ordine", "Il mio ordine"],
  ["avvisami", "Avvisami"],
];

/** @param {boolean} nativa @param {boolean} riconosciuta */
export const mostraInterruttori = (nativa, riconosciuta) => nativa === true && riconosciuta === true;

/** «Avvisami» sta solo sulla scheda di un prodotto finito. @param {boolean} nativa @param {boolean} riconosciuta @param {{ disponibile: boolean }} p */
export const mostraAvvisami = (nativa, riconosciuta, p) => mostraInterruttori(nativa, riconosciuta) && p?.disponibile === false;

/**
 * Valori di GET /io. Senza `notifiche` (un /io vecchio, o S.io rifatto in locale) le preferenze sono sconosciute: `null`,
 * mai «spento», così nessun salvataggio parte da valori inventati (vedi `preferenzeAttuali`). @param {any} io
 */
export function preferenzeDaIo(io) {
  const n = io?.notifiche;
  if (typeof n !== "object" || n === null) return null;
  return { offerte: n.offerte === true, ordine: n.ordine === true, avvisami: n.avvisami === true };
}

/**
 * Le preferenze che valgono adesso: quelle di /io se ci sono, altrimenti riletti dal server (GET /notifiche/preferenze).
 * Mai eccezioni; se non si sa, `ok: false` con il testo da mostrare.
 * @param {any} io @param {{ preferenze(): Promise<any> }} api
 * @returns {Promise<{ ok: true; preferenze: { offerte: boolean; ordine: boolean; avvisami: boolean } } | { ok: false; errore: string }>}
 */
export async function preferenzeAttuali(io, api) {
  const note = preferenzeDaIo(io);
  if (note) return { ok: true, preferenze: note };
  try {
    const r = await api.preferenze();
    if (!r?.ok) return { ok: false, errore: typeof r?.errore === "string" && r.errore ? r.errore : ERRORE_GENERICO };
    const lette = preferenzeDaIo({ notifiche: r.dati?.preferenze });
    return lette ? { ok: true, preferenze: lette } : { ok: false, errore: ERRORE_GENERICO };
  } catch {
    return { ok: false, errore: ERRORE_GENERICO };
  }
}

/** S.io dopo un ordine accettato: l'ordine in cima, tutto il resto (notifiche, avvisami, negozio) com'era. @param {any} io @param {{ id: string }} ordine */
export function ioConOrdine(io, ordine) {
  const altri = (io?.ordini ?? []).filter((/** @type {{ id: string }} */ o) => o.id !== ordine.id);
  return { ...io, cliente: io?.cliente ?? null, ordini: [ordine, ...altri] };
}

/** S.io dopo la registrazione col primo ordine: il cliente nuovo, tutto il resto com'era. @param {any} io @param {any} cliente */
export function ioConCliente(io, cliente) {
  return { ...io, cliente, ordini: io?.ordini ?? [] };
}

/** @param {{ offerte: boolean; ordine: boolean; avvisami: boolean }} p */
export const interruttori = (p) => VOCI.map(([chiave, testo]) => ({ chiave, testo, acceso: p[/** @type {"offerte"} */ (chiave)] === true }));

/** Le tre preferenze dopo un cambio, per mostrarle (al server va solo la scelta toccata). @param {{ offerte: boolean; ordine: boolean; avvisami: boolean }} p @param {string} chiave @param {boolean} valore */
export const cambiaPreferenza = (p, chiave, valore) => ({ ...p, [chiave]: valore });

/** @param {any} io @param {string} prodottoId */
export const avvisoAttivo = (io, prodottoId) => Array.isArray(io?.avvisami) && io.avvisami.includes(prodottoId);

/**
 * Il sì del cliente: il segno si scrive PRIMA della chiamata e si toglie solo se riesce. Mai eccezioni.
 * @param {{ salvaPreferenze(p: any): Promise<any> }} api @param {{ leggi(k: string): string | null; scrivi(k: string, v: string | null): void }} memoria
 */
export async function registraConsenso(api, memoria) {
  try {
    memoria.scrivi(CHIAVE_CONSENSO, "1");
  } catch {
    // memoria vietata: si prova comunque a salvare
  }
  try {
    const r = await api.salvaPreferenze({ ...PREFERENZE_TUTTE });
    if (r?.ok !== true) return false;
    memoria.scrivi(CHIAVE_CONSENSO, null);
    return true;
  } catch {
    return false;
  }
}

/**
 * A ogni apertura dell'app e del profilo: se il segno c'è, riprova. Non chiede mai il permesso del telefono.
 * @param {{ haChiave?(): boolean; salvaPreferenze(p: any): Promise<any> }} api @param {{ leggi(k: string): string | null; scrivi(k: string, v: string | null): void }} memoria
 */
export async function riprovaConsenso(api, memoria) {
  let segno = null;
  try {
    segno = memoria.leggi(CHIAVE_CONSENSO);
  } catch {
    segno = null;
  }
  if (segno !== "1" || api?.haChiave?.() === false) return false;
  return await registraConsenso(api, memoria);
}

/** Il tocco su una notifica porta alla sezione dell'url ("./#offerte", "./#ordina", "./#ordine"); sconosciuti → ordine. @param {string} url @param {Record<string, unknown>} schermi */
export function schermoDaNotifica(url, schermi) {
  if (typeof url !== "string" || !url.startsWith("./")) return "ordine";
  const nome = String(url).split("#")[1] ?? "";
  return Object.hasOwn(schermi, nome) ? nome : "ordine";
}

/**
 * Nota fissa sotto «Avviso attivo»: dipende dallo stato di questo telefono, non da un messaggio una tantum.
 * @param {"ok" | "negato" | "errore" | null} esitoPush ultimo esito di chiediNotifiche in questa sessione @param {boolean} iscritto
 */
export function notaPush(esitoPush, iscritto) {
  if (iscritto) return null;
  if (esitoPush === "negato") return TESTO_BLOCCATE;
  if (esitoPush === "errore") return TESTO_ERRORE_PUSH;
  return null;
}

/**
 * Il tocco su «Avvisami» è una richiesta esplicita: se la preferenza è spenta si manda solo `avvisami: true` (il server
 * tiene le altre due com'erano); già accesa: `null`, nulla da salvare. `p` sono le preferenze note (`preferenzeAttuali`).
 * @param {{ offerte: boolean; ordine: boolean; avvisami: boolean }} p
 */
export function preferenzeConAvvisami(p) {
  return p.avvisami ? null : { avvisami: true };
}
