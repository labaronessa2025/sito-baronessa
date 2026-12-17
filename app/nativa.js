// Ponte tra l'app web e l'app iOS (Capacitor). È l'unico file che conosce Capacitor: legge `window.Capacitor`
// (iniettato dall'app prima degli script, con i plugin in `Capacitor.Plugins.*`) e non importa nulla da npm.
// Nel sito pubblicato `Capacitor` non esiste: ogni funzione qui resta inerte e il sito si comporta come sempre.
// Le chiamate ai plugin seguono ios-app/NOTE-PLUGIN.md.

const CHIAVE_MEMORIA = "baronessa.chiave"; // stessa stringa di api.js (non si importa per non creare un giro di import)
const API_LOCALE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const ATTESA_TOKEN_MS = 10000;

/** Vero solo dentro l'app iOS. @param {any} [win] */
export function nativa(win = globalThis) {
  try {
    return win?.Capacitor?.isNativePlatform?.() === true;
  } catch {
    return false;
  }
}

/** @param {any} win @param {string} nome */
const plugin = (win, nome) => win?.Capacitor?.Plugins?.[nome] ?? null;

/**
 * Indirizzo della funzione `app`. Nell'app: sempre produzione, ignorando ?api e ?demo; l'unica deroga è
 * `win.SVILUPPO_API` (scritto da ios-app/prepara-www.sh --sviluppo in www/sviluppo.js, mai presente nelle build normali).
 * Nel sito: ?api= vale solo con la pagina servita in locale e verso un server locale.
 * @param {any} win @param {{ hostname: string }} loc @param {URLSearchParams} qs @param {string} BASE_PRODUZIONE
 */
export function baseApi(win, loc, qs, BASE_PRODUZIONE) {
  if (nativa(win)) {
    const s = win.SVILUPPO_API;
    return typeof s === "string" && /^https?:\/\//.test(s) ? s : BASE_PRODUZIONE;
  }
  const locale = ["localhost", "127.0.0.1", "[::1]"].includes(loc.hostname);
  const p = locale ? qs.get("api") : null;
  return p && API_LOCALE.test(p) ? p : BASE_PRODUZIONE;
}

/** Il service worker serve solo al sito, e non in locale con ?api= (la cache confonderebbe le prove). */
/** @param {any} win @param {{ hostname: string }} loc @param {URLSearchParams} qs */
export function deveRegistrareSw(win, loc, qs) {
  if (nativa(win)) return false;
  const locale = ["localhost", "127.0.0.1", "[::1]"].includes(loc.hostname);
  return !(locale && qs.has("api"));
}

/**
 * Apre un indirizzo fuori dall'app. Nell'app: http(s) nel Browser di sistema, tel: e whatsapp: con location.href,
 * tutto il resto ignorato. Nel sito: nuova scheda, come i collegamenti di oggi.
 * @param {string} url @param {any} [win]
 */
export function apriFuori(url, win = globalThis) {
  if (typeof url !== "string" || !url) return;
  if (!nativa(win)) {
    win.open?.(url, "_blank", "noopener");
    return;
  }
  if (/^https?:\/\//i.test(url)) {
    const b = plugin(win, "Browser");
    if (b) Promise.resolve(b.open({ url })).catch(() => {});
    else win.open?.(url, "_blank", "noopener");
  } else if (/^(tel|whatsapp):/i.test(url)) {
    win.location.href = url;
  }
}

/**
 * Nell'app il WebView può perdere la memoria locale: la chiave del cliente ha una copia in Preferences.
 * Se in memoria non c'è e in Preferences sì, la rimette. Torna vero se l'ha rimessa.
 * @param {{ leggi(k: string): string | null; scrivi(k: string, v: string | null): void }} memoria @param {any} [win]
 */
export async function ripristinaChiave(memoria, win = globalThis) {
  if (!nativa(win)) return false;
  try {
    if (memoria.leggi(CHIAVE_MEMORIA)) return false;
    const pref = plugin(win, "Preferences");
    if (!pref) return false;
    const r = await pref.get({ key: CHIAVE_MEMORIA });
    if (typeof r?.value !== "string" || !r.value) return false;
    memoria.scrivi(CHIAVE_MEMORIA, r.value);
    return true;
  } catch {
    return false;
  }
}

/** Nell'app copia la chiave in Preferences (o la toglie con null). Nel sito non fa nulla. Mai eccezioni. @param {string | null} valore @param {any} [win] */
export async function copiaChiave(valore, win = globalThis) {
  if (!nativa(win)) return;
  try {
    const pref = plugin(win, "Preferences");
    if (!pref) return;
    if (typeof valore === "string" && valore) await pref.set({ key: CHIAVE_MEMORIA, value: valore });
    else await pref.remove({ key: CHIAVE_MEMORIA });
  } catch {
    // la copia è solo una rete di sicurezza
  }
}

/**
 * Chiede il permesso, ottiene il token APNs e lo registra sul server.
 * `addListener` può ritornare {remove} subito o una Promise: si fa sempre `await`. `register()` risolve senza token:
 * il token arriva dall'ascoltatore `registration`, quindi gli ascoltatori si attaccano PRIMA di chiamarlo.
 * @param {{ haChiave?(): boolean; iscriviApp(token: string): Promise<any> }} api @param {any} [win] @param {number} [attesaMs]
 * @returns {Promise<"ok" | "negato" | "non-nativa" | "errore">}
 */
export async function chiediNotifiche(api, win = globalThis, attesaMs = ATTESA_TOKEN_MS) {
  if (!nativa(win)) return "non-nativa";
  const push = plugin(win, "PushNotifications");
  if (!push) return "errore";
  const handles = [];
  try {
    const p = await push.requestPermissions();
    if (p?.receive !== "granted") return "negato";
    return await registra(push, api, handles, attesaMs);
  } catch {
    return "errore";
  } finally {
    await togli(handles);
  }
}

/**
 * Come chiediNotifiche ma senza mai far comparire la richiesta di permesso: se il permesso è già concesso rinnova il
 * token in silenzio (può cambiare; il server poi lo toglie con «Ho cambiato telefono»). Altrimenti non fa nulla.
 * @param {{ haChiave?(): boolean; iscriviApp(token: string): Promise<any> }} api @param {any} [win] @param {number} [attesaMs]
 * @returns {Promise<"ok" | "negato" | "non-nativa" | "errore">}
 */
export async function rinnovaNotifiche(api, win = globalThis, attesaMs = ATTESA_TOKEN_MS) {
  if (!nativa(win)) return "non-nativa";
  const push = plugin(win, "PushNotifications");
  if (!push) return "errore";
  if (api?.haChiave?.() === false) return "negato";
  const handles = [];
  try {
    const p = await push.checkPermissions();
    if (p?.receive !== "granted") return "negato";
    return await registra(push, api, handles, attesaMs);
  } catch {
    return "errore";
  } finally {
    await togli(handles);
  }
}

/** @param {any} push @param {any} api @param {any[]} handles @param {number} attesaMs */
async function registra(push, api, handles, attesaMs) {
  /** @type {(v: { token?: string } | null) => void} */
  let fine = () => {};
  /** @type {Promise<{ token?: string } | null>} */
  const esito = new Promise((r) => (fine = r));
  handles.push(await push.addListener("registration", (/** @type {any} */ t) => fine({ token: t?.value })));
  handles.push(await push.addListener("registrationError", () => fine(null)));
  const timer = setTimeout(() => fine(null), attesaMs);
  try {
    await push.register();
    const e = await esito;
    if (typeof e?.token !== "string" || !e.token) return "errore";
    const r = await api.iscriviApp(e.token);
    // 401 senza chiave, 409 «altro negozio» e rete assente: l'app resta zitta
    return r?.ok ? "ok" : "errore";
  } finally {
    clearTimeout(timer);
  }
}

/** @param {any[]} handles */
async function togli(handles) {
  for (const h of handles) {
    try {
      await h?.remove?.();
    } catch {
      // già tolto
    }
  }
}

/**
 * Nell'app: al tocco su una notifica chiama fn(url), con l'url che il server ha messo nel payload
 * (`event.notification.data.url`, es. "./#ordine"). Lo scorrimento via ("dismiss") non conta.
 * @param {(url: string) => void} fn @param {any} [win]
 */
export async function allaNotifica(fn, win = globalThis) {
  if (!nativa(win)) return;
  try {
    const push = plugin(win, "PushNotifications");
    if (!push) return;
    await push.addListener("pushNotificationActionPerformed", (/** @type {any} */ e) => {
      if (e?.actionId === "dismiss") return;
      const url = e?.notification?.data?.url;
      if (typeof url === "string" && url) fn(url);
    });
  } catch {
    // senza ascoltatore il tocco apre comunque l'app
  }
}

// Telefono stampato sullo scontrino: stessa regola di strumenti/ocr-righe.swift e del plugin (TEL, o un gruppo a sé di
// 9-10 cifre che inizia per 3). Il plugin scarta già queste righe; qui è una seconda rete, mai inoltrate oltre.
const RIGA_TELEFONO = /(^|\D)3\d{8,9}(\D|$)/;
/** @param {any} r */
const conTelefono = (r) => typeof r?.testo === "string" && (r.testo.toUpperCase().includes("TEL") || RIGA_TELEFONO.test(r.testo));

/**
 * Legge lo scontrino con il plugin LettoreScontrino (Apple Vision sul telefono, sulla foto piena col suo orientamento).
 * Torna le righe `{ testo, x, y, w, h, angoli }` come strumenti/ocr-righe.swift (angoli tl, tr, br, bl), senza le righe
 * col telefono. `null` fuori dall'app, senza plugin, senza foto, o se la lettura fallisce («illeggibile»): in tutti
 * questi casi lo scontrino si invia senza dati e va in verifica. Una foto senza testo dà `[]`. Mai eccezioni.
 * @param {string} jpegBase64 @param {any} [win] @returns {Promise<any[] | null>}
 */
export async function leggiScontrinoNativo(jpegBase64, win = globalThis) {
  if (!nativa(win) || typeof jpegBase64 !== "string" || !jpegBase64) return null;
  const p = plugin(win, "LettoreScontrino");
  if (!p) return null;
  try {
    const r = await p.leggi({ jpeg: jpegBase64 });
    return Array.isArray(r?.righe) ? r.righe.filter((/** @type {any} */ x) => !conTelefono(x)) : null;
  } catch {
    return null;
  }
}

/**
 * Nell'app porta la luminosità al massimo (true) o la rimette com'era (false), per mostrare il codice di un buono.
 * Nel sito non fa nulla. Mai eccezioni. @param {boolean} si @param {any} [win]
 */
export async function luminositaMassima(si, win = globalThis) {
  if (!nativa(win)) return;
  try {
    const p = plugin(win, "LettoreScontrino");
    if (p) await p.luminosita({ massima: si === true });
  } catch {
    // la luminosità è solo una comodità
  }
}
