// App del cliente La Baronessa: otto schermate su un'unica pagina, una per frammento (#inizio, #ordina, ...),
// più la scelta del negozio quando ce n'è più di uno acceso e il cliente non ha ancora la chiave.
// I testi del server e del cliente entrano solo come testo (textContent), mai come HTML.
// Il negozio (nome, paese, volto, firma) è sempre quello mandato dal server: catalogo.negozio o io.negozio.
// La sezione Negozio (#negozio: contatti, storie, banco in foto) si legge da GET /negozio a ogni apertura.
import { BASE_PRODUZIONE, CHIAVE_MEMORIA, consegnaDalProfilo, crea, ERRORE_GENERICO, ERRORE_RETE, esitoIo } from "./api.js";
import {
  avvisoAttivo, CHIAVE_CONSENSO, cambiaPreferenza, interruttori, mostraAvvisami, mostraInterruttori, preferenzeDaIo, registraConsenso, riprovaConsenso,
  notaPush, preferenzeConAvvisami, schermoDaNotifica, TESTO_BLOCCATE, TESTO_RIQUADRO, preferenzeAttuali, ioConOrdine, ioConCliente,
} from "./notifiche.js";
import {
  allaNotifica, apriFuori, baseApi, chiediNotifiche, copiaChiave, deveRegistrareSw, leggiScontrinoNativo, luminositaMassima, nativa, rinnovaNotifiche,
  ripristinaChiave,
} from "./nativa.js";
import {
  aPezzi, cambia, corpoOrdine, costoConsegna, formatoPrezzo, importoCent, kgCirca, mancaAlMinimo, pezziTesto, quantitaRigaTesto,
  quantitaTesto, regolaConsegna, riconcilia, testoMinimo, totaleCent,
} from "./carrello.js";
import { FOTO_PRODOTTI } from "./foto-prodotti.js";
import {
  ANTISPRECO_SENZA_FASCIA,
  etichettaScheda,
  prezzoBarrato,
  RIGA_ANTISPRECO,
  rifiutoDaRileggere,
  scelteConsegna,
  sezioniOfferte,
  testoTasto,
} from "./offerte.js";
import { firmaSaluto, fotoBanco, indirizzoPrivacy, percorsoFoto, rispostaChiedeScelta, sceltaNegozio, testoRitiro, voltoNegozio } from "./vetrina.js";
import {
  cartelliniVisibili, conProvenienza, conservazioneDi, diStagione, esitoRilettura, finito as eFinito, ingredientiDaAggiungere, linkContatti, meseRoma, passiIngrediente, ricetteDelMese,
  anteToccata, posaFumetto, ricettaNelTesto, saluto, storieDi, testoAggiunti, testoRichiesta, vistaIniziale, zoomVerso,
} from "./negozio.js";
import { LABORATORIO, RICETTE, SALUTI, STAGIONI } from "./contenuti.js";
import {
  anteprimaLettura, buoniUsabili, cartaDalServer, caselleNuove, corpoScontrino, dataBreve, dettaglioBuono, euro, linkInvito, normalizzaCodiceAmico, scontoMostrato,
  negozioConTessera, senzaExif, sottoDifferenza, TESSERA, tesseraAccesa, testoAmico, testoDifferenza, testoEsito, testoMovimento, testoOmaggio, testoPremiati, testoProssimo,
  testoSpese, titoloBuono, unaVolta, valoreBuono,
} from "./tessera.js";
import { leggiScontrino } from "./scontrino.js";

// ------------------------------------------------------------------ ambiente
const qs = new URLSearchParams(location.search);
const LOCALE = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
// dentro l'app iOS (Capacitor) la pagina si serve da capacitor://localhost: ?api= e ?demo=1 non valgono mai
const NATIVA = nativa();
// ?api= e ?demo=1 valgono solo con la pagina servita in locale e verso un server locale
const BASE = baseApi(globalThis, location, qs, BASE_PRODUZIONE);
const DEMO = !NATIVA && LOCALE && BASE !== BASE_PRODUZIONE && qs.get("demo") === "1";

const memoria = {
  /** @param {string} k */
  leggi(k) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  /** @param {string} k @param {string | null} v */
  scrivi(k, v) {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      // memoria piena o vietata: si continua per questa sessione
    }
  },
};
const K = {
  carrello: "baronessa.carrello", idem: "baronessa.idem", consegna: "baronessa.consegna", ultimo: "baronessa.ultimo", semplice: "baronessa.semplice",
  // ultimo negozio visto dal server: serve solo a disegnare subito il saluto alla prossima apertura
  vista: "baronessa.vistaNegozio",
  // app iOS: il riquadro delle notifiche si propone una volta sola
  notificheChieste: "baronessa.notifiche-chieste",
  // app iOS: il cliente ha detto sì ma le preferenze non sono ancora arrivate al server (si riprova a ogni apertura)
  consenso: CHIAVE_CONSENSO,
  // saldo dei timbri all'ultimo sguardo alla carta: le caselle riempite dopo si animano alla prossima apertura
  saldoVisto: "baronessa.saldoVisto",
};
function leggiJson(k, pred) {
  try {
    const v = JSON.parse(memoria.leggi(k) ?? "null");
    return v ?? pred;
  } catch {
    return pred;
  }
}
const scriviJson = (k, v) => memoria.scrivi(k, v === null ? null : JSON.stringify(v));

// ------------------------------------------------------------------ stato
const S = {
  catalogo: null, // { negozio, prodotti, pausa, pausaMessaggio, fasce, consegne: [{ comune, minimoCent, costoCent }] }
  negozio: null, // { id, nome, paese, indirizzo, whatsapp, titolareNome, avatar } dal server; null finché non si sa
  negozi: null, // negozi accesi da GET /negozi (id, nome, paese); null se non ha risposto
  scelta: null, // negozi fra cui scegliere: la schermata «Scelga il negozio» copre tutte le altre
  erroreCatalogo: null,
  io: null, // { cliente, ordini }
  riconosciuta: false,
  // ultimo esito di GET /io con la chiave: null (non ancora chiesto), "riconosciuta", "sconosciuta" (403), "irraggiungibile"
  esitoIo: null,
  carrello: leggiJson(K.carrello, {}),
  idem: memoria.leggi(K.idem),
  consegna: Object.assign(
    { nome: "", telefono: "", modalita: "consegna", comune: "", indirizzo: "", fascia: "", pagamento: "contanti", note: "" },
    leggiJson(K.consegna, {}),
  ),
  ultimo: leggiJson(K.ultimo, null), // { ordine, whatsapp } dell'ultimo invio riuscito
  ordineId: null,
  avviso: null, // { titolo, righe: string[] } mostrato nel carrello
  inviando: false,
  erroreConsegna: null,
  ricollega: null, // { telefono } se il numero ha già un profilo
  filtro: { testo: "", categoria: "Tutti" },
  esitoPush: null, // ultimo esito di chiediNotifiche in questa sessione: "ok", "negato", "errore" o null
  iscritto: false, // app iOS: il token di questo telefono è registrato sul server (in questa sessione)
  sezione: null, // GET /negozio: { negozio, apertura, banco, storie }; null finché non risponde
  erroreSezione: null,
  bancoIndice: 0, // foto del banco in vista: resta allo stesso punto quando lo schermo si ridisegna
  tessera: null, // GET /tessera; null finché non risponde
  erroreTessera: null, // { stato, errore } dell'ultima lettura fallita
  caselleNuove: [], // caselle della carta da animare (segnaCaselleNuove)
  buonoScelto: null, // id del buono della tessera scelto per l'ordine («Usa un buono»): vale solo se è fra gli usabili
  codiceAmico: "", // «Codice di un amico» scritto in registrazione (solo per questa sessione)
  esitoAmico: null, // riga gentile con l'esito del codice amico, mostrata nella consegna
};
if (typeof S.carrello !== "object" || Array.isArray(S.carrello)) S.carrello = {};

if (qs.get("semplice") === "1") memoria.scrivi(K.semplice, "1");
if (qs.get("semplice") === "0") memoria.scrivi(K.semplice, null);
document.body.classList.toggle("semplice", memoria.leggi(K.semplice) === "1");

const nuovaApi = () => crea({ base: BASE, memoria, fetch: (u, i) => fetch(u, i), copia: copiaChiave });
let api = nuovaApi();

// il saluto si disegna subito col negozio visto l'ultima volta solo se è sicuramente quello del cliente (la sua chiave o
// il negozio che ha scelto); senza scelta si aspetta /negozi e intanto si vede il logo. Il server poi conferma.
{
  const v = leggiJson(K.vista, null);
  if (v && typeof v === "object" && typeof v.id === "string" && (api.haChiave() || api.negozioScelto() === v.id)) S.negozio = v;
}
/** Senza chiave, o con una chiave che il server non riconosce più: il negozio si sceglie e si manda col catalogo. */
const senzaChiave = () => !api.haChiave() || api.chiaveRifiutata();
/** La Tessera è accesa nel negozio che il cliente sta usando (Task 19): senza, nulla della Tessera si vede né si manda. */
const tesseraQui = () => tesseraAccesa(S.negozio);

const salvaCarrello = () => scriviJson(K.carrello, S.carrello);
const salvaConsegna = () => {
  const { nome, telefono, modalita, comune, indirizzo, fascia, pagamento, note } = S.consegna;
  scriviJson(K.consegna, { nome, telefono, modalita, comune, indirizzo, fascia, pagamento, note });
};
function nuovoIdem() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}

// ------------------------------------------------------------------ attrezzi DOM
const PROPRIETA = new Set(["value", "disabled", "checked", "selected", "maxLength", "hidden"]);
/** Crea un elemento; i figli stringa diventano nodi di testo. */
function h(tag, props, ...figli) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (PROPRIETA.has(k)) el[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const f of figli.flat(Infinity)) {
    if (f === null || f === undefined || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}
/** Icone fisse scritte qui (nessun dato esterno). */
function icona(svg) {
  const s = document.createElement("span");
  s.setAttribute("aria-hidden", "true");
  s.style.display = "contents";
  s.innerHTML = svg;
  return s;
}
const SVG = {
  goccia: '<svg viewBox="0 0 24 24"><path d="M12 3c2 3 6 4 6 9a6 6 0 0 1-12 0c0-5 4-6 6-9z" fill="#0b2a13"/></svg>',
  fotocamera: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  medaglia: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="14" r="6"/><path d="M8.5 9 6 3h4l2 4 2-4h4l-2.5 6"/></svg>',
  lente: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M11 8v6M8 11h6"/></svg>',
  persona: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  cerca: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  spunta: '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#10300f" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  tessera: '<svg class="frutto" style="right:10px;top:46px;transform:rotate(8deg)" width="112" height="84" viewBox="0 0 112 84"><rect x="2" y="2" width="108" height="72" rx="14" fill="#123f20"/><rect x="2" y="2" width="108" height="72" rx="14" fill="none" stroke="#ffffff55"/><path d="M18 34l6-12 8 9 8-13 8 13 8-9 6 12z" fill="#c6ec4f"/><rect x="18" y="38" width="44" height="5" rx="2.5" fill="#c6ec4f"/><rect x="18" y="54" width="60" height="5" rx="2.5" fill="#ffffff55"/><rect x="82" y="46" width="18" height="18" rx="4" fill="#fff"/></svg>',
  telefono: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5h3.2l1.6 4.3-2.1 1.4a11.5 11.5 0 0 0 7.1 7.1l1.4-2.1 4.3 1.6V19a1.8 1.8 0 0 1-1.9 1.8C10.6 20.3 3.7 13.4 3.2 5.4A1.8 1.8 0 0 1 5 3.5z"/></svg>',
  chat: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.5L3.5 20.5l1.4-4.5a8.4 8.4 0 1 1 15.6-4.4z"/><path d="M9 9.5c.3 2.3 2.2 4.4 5 5.2"/></svg>',
  mappa: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  foglia: '<svg class="foglia" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 19c0-8 6-14 15-14 0 9-6 15-14 15"/><path d="M5 19l8-8"/></svg>',
};

// ------------------------------------------------------------------ formati
const UNITA_PREZZO = { kg: "al kg", pezzo: "al pezzo", mazzo: "al mazzo", vaschetta: "a vaschetta", busta: "a busta", bicchiere: "a bicchiere" };
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
const APERTI = ["inviato", "in_preparazione", "pronto", "in_consegna"];
const plurale = (n, uno, molti) => `${n} ${n === 1 ? uno : molti}`;
const senzaAccenti = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function classeCategoria(c) {
  const x = senzaAccenti(c ?? "");
  if (x.startsWith("frutta")) return "c-frutta";
  if (x.startsWith("erbe")) return "c-erbe";
  if (x.startsWith("laboratorio")) return "c-lab";
  return "c-verdura";
}
function dataRoma(d) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}
/** "oggi, mattina", "domani, pomeriggio" o "venerdì 04/12, mattina". */
function fasciaTesto(data, fascia) {
  const oggi = dataRoma(new Date());
  const domani = dataRoma(new Date(Date.now() + 86400000));
  if (data === oggi) return `oggi, ${fascia}`;
  if (data === domani) return `domani, ${fascia}`;
  const [a, m, g] = data.split("-").map(Number);
  return `${GIORNI[new Date(Date.UTC(a, m - 1, g)).getUTCDay()]} ${data.slice(8, 10)}/${data.slice(5, 7)}, ${fascia}`;
}
const nomeBreve = (nome) => String(nome ?? "").trim().split(/\s+/)[0] ?? "";
/** "2,49 € al kg", e per i prodotti a pezzi "2,49 € al kg · circa 2,2 kg l'uno". */
function prezzoUnita(p) {
  const base = `${formatoPrezzo(p.prezzoCent)} ${UNITA_PREZZO[p.unita] ?? ""}`.trim();
  return aPezzi(p) ? `${base} · circa ${kgCirca(p.pesoMedioG)} kg l'uno` : base;
}
/** Quantità di una voce del carrello: "2 pezzi" per i prodotti a pezzi, altrimenti "1,5 kg", "2 mazzi". */
const quantitaVoce = (v, p) => (aPezzi(p) && Number.isInteger(v.pezzi) ? pezziTesto(v.pezzi) : quantitaTesto(v.qtaMilli, p.unita));

// ------------------------------------------------------------------ dati
const prodotti = () => S.catalogo?.prodotti ?? [];
const prodotto = (id) => prodotti().find((p) => p.id === id);
/** Prezzi del catalogo se c'è, altrimenti quelli visti quando il prodotto è entrato nel carrello: soli prodotti. */
function totaleCarrello() {
  const noti = S.catalogo
    ? prodotti()
    : Object.entries(S.carrello).map(([id, v]) => ({ id, prezzoCent: v.prezzoVistoCent }));
  return totaleCent(S.carrello, noti);
}
const consegne = () => (Array.isArray(S.catalogo?.consegne) ? S.catalogo.consegne : []);
/**
 * Modalità e fascia che valgono per l'ordine: con un prodotto antispreco nel carrello ritiro e fascia di oggi
 * pomeriggio (vuota se non c'è più), come chiede il server; le scelte salvate del cliente restano com'erano.
 */
const scelte = () => scelteConsegna(S.consegna, S.carrello, prodotti(), S.catalogo?.fasce ?? []);
/** Regola del comune scelto, solo con la consegna. */
const regolaScelta = () => (scelte().modalita === "consegna" ? regolaConsegna(consegne(), S.consegna.comune) : null);
const costoScelto = () => costoConsegna(scelte().modalita, regolaScelta());
/**
 * Buoni della tessera che si possono usare in questo ordine (stesse regole di POST /ordine); vuoto senza tessera letta.
 * La scelta vale solo se il buono è ancora fra questi: un id vecchio non arriva mai al server.
 */
const buoniDisponibili = () =>
  S.tessera && tesseraQui() ? buoniUsabili(S.tessera.buoni, totaleCarrello(), new Date(), S.tessera.haSpese === true) : [];
const buonoInUso = () => (S.buonoScelto ? buoniDisponibili().find((b) => b.id === S.buonoScelto) ?? null : null);
/** Sconto del buono scelto sulla merce stimata (l'omaggio non sconta). */
const scontoScelto = () => scontoMostrato(buonoInUso(), totaleCarrello());
/** Totale stimato: prodotti più il costo di consegna del comune scelto, meno il buono (il minimo resta sui soli prodotti). */
const totaleStimato = () => totaleCarrello() + costoScelto() - scontoScelto();
/** Spesa che conta per i timbri: la merce meno il buono, mai la consegna. */
const spesaTimbri = () => totaleCarrello() - scontoScelto();

/** Il comune salvato deve essere fra quelli del negozio; un negozio senza comuni fa solo ritiro. */
function allineaConsegna() {
  if (!S.catalogo) return;
  const c = S.consegna;
  const lista = consegne();
  if (lista.length === 0) {
    if (c.modalita === "consegna") c.modalita = "ritiro";
  } else if (!regolaConsegna(lista, c.comune)) c.comune = lista[0].comune;
  salvaConsegna();
}

/** Negozio mandato dal server (catalogo, io, registra, ricollega): l'unico da cui nascono volto, firma e paese. */
function impostaNegozio(n) {
  if (!n || typeof n !== "object" || typeof n.id !== "string") return;
  // un negozio arrivato senza `tessera` (ripiego del server) tiene quella già nota dello stesso negozio (Task 19)
  S.negozio = negozioConTessera(S.negozio, n);
  scriviJson(K.vista, S.negozio);
  // con la chiave il negozio è quello della chiave: lo si ricorda anche come scelta
  if (!senzaChiave()) api.scegliNegozio(n.id);
}
const quanti = () => Object.keys(S.carrello).length;
const ordineAperto = () => (S.io?.ordini ?? []).find((o) => APERTI.includes(o.stato)) ?? null;

/** Allinea il carrello al catalogo e prepara l'avviso con i nomi di ciò che è cambiato. */
function allineaCarrello(titolo) {
  const prima = S.carrello;
  const r = riconcilia(prima, prodotti());
  S.carrello = r.carrello;
  salvaCarrello();
  if (r.rimossi.length === 0 && r.cambiati.length === 0 && (r.convertiti ?? []).length === 0) return false;
  const righe = [];
  for (const id of r.rimossi) {
    const p = prodotto(id);
    righe.push(p ? `${p.nome}: finito per oggi, tolto dal carrello` : "Un prodotto non è più in catalogo: tolto dal carrello");
  }
  for (const id of r.cambiati) {
    const p = prodotto(id);
    if (p) righe.push(`${p.nome}: prezzo aggiornato da ${formatoPrezzo(prima[id].prezzoVistoCent)} a ${formatoPrezzo(p.prezzoCent)}`);
  }
  for (const id of r.convertiti ?? []) {
    const p = prodotto(id);
    const v = S.carrello[id];
    if (p && v) righe.push(`${p.nome}: ora si ordina ${aPezzi(p) ? "a pezzi" : "a peso"}, controlli la quantità (${quantitaVoce(v, p)})`);
  }
  S.avviso = { titolo, righe };
  return true;
}

/** GET /negozi: i negozi accesi (servono alla scelta e al nome in alto). Senza risposta: null. */
async function caricaNegozi() {
  const g = await api.negozi();
  S.negozi = g.ok && Array.isArray(g.dati?.negozi) ? g.dati.negozi : null;
  return S.negozi;
}

/**
 * Catalogo del negozio. Con la chiave il negozio lo decide il server. Senza chiave: uno solo acceso → quello,
 * altrimenti il negozio scelto se è ancora acceso, altrimenti la schermata di scelta.
 */
async function caricaCatalogo(ripetuto = false) {
  S.erroreCatalogo = null;
  let r;
  if (!senzaChiave()) {
    [, r] = await Promise.all([caricaNegozi(), api.catalogo()]);
  } else {
    const lista = await caricaNegozi();
    if (lista) {
      const salvato = api.negozioScelto();
      const s = sceltaNegozio(lista, salvato);
      if (s.chiedi) {
        S.scelta = lista;
        return ridisegna();
      }
      // un negozio salvato che ora è spento lascia il posto all'unico acceso
      if (s.negozio && salvato !== null && s.negozio !== salvato) api.scegliNegozio(s.negozio);
    }
    // senza risposta da /negozi si prova comunque (col negozio salvato, se c'è)
    r = await api.catalogo();
  }
  if (r.ok) {
    S.scelta = null;
    // banco e storie sono del negozio: con un negozio diverso (ricollegamento, chiave di un altro negozio) si rileggono
    if (S.sezione && S.sezione.negozio?.id !== r.dati.negozio?.id) {
      S.sezione = null;
      S.erroreSezione = null;
      if (schermoCorrente() === "negozio") caricaSezione();
    }
    S.catalogo = r.dati;
    impostaNegozio(r.dati.negozio);
    allineaCarrello("Il carrello è stato aggiornato");
    scegliFasciaValida();
    allineaConsegna();
  } else if (rispostaChiedeScelta(r)) {
    // si è acceso un altro negozio nel frattempo, o la chiave non è più riconosciuta (il server l'ha trattata da
    // anonima): si sceglie il negozio e il catalogo lo manda; la chiave resta in memoria
    if (api.haChiave()) api.trattaDaSenzaChiave();
    const s = sceltaNegozio(r.extra.negozi, api.negozioScelto());
    // il negozio già scelto (o quello della chiave di prima) è ancora acceso: si riprova una volta con quello
    if (!s.chiedi && s.negozio && !ripetuto) {
      api.scegliNegozio(s.negozio);
      return caricaCatalogo(true);
    }
    S.scelta = r.extra.negozi;
  } else {
    S.erroreCatalogo = r.errore;
  }
  ridisegna();
}

/**
 * Rilettura del catalogo in sottofondo, all'apertura di Negozio e al ritorno in primo piano: i cartellini prendono prezzo e
 * «Finito» dal catalogo, che non deve restare quello dell'avvio. Solo con un catalogo già caricato (il primo caricamento
 * è di caricaCatalogo), una alla volta; un errore lascia i dati di prima, e si ridisegna solo se qualcosa è cambiato.
 */
let riletturaInCorso = null;
function rileggiCatalogo() {
  if (!S.catalogo || S.scelta || riletturaInCorso) return riletturaInCorso;
  riletturaInCorso = (async () => {
    const r = await api.catalogo();
    const esito = esitoRilettura(S.catalogo, r, !r.ok && rispostaChiedeScelta(r));
    if (esito === "ricarica") return caricaCatalogo();
    if (esito !== "aggiorna") return;
    S.catalogo = r.dati;
    impostaNegozio(r.dati.negozio);
    allineaCarrello("Il carrello è stato aggiornato");
    scegliFasciaValida();
    allineaConsegna();
    ridisegna();
  })().catch(() => {}).finally(() => (riletturaInCorso = null));
  return riletturaInCorso;
}

/**
 * Chiede GET /io. Solo un 403 rende il profilo sconosciuto: rete assente, 5xx o tempo scaduto
 * lasciano la cliente com'era (con la chiave non le si chiedono di nuovo nome e telefono).
 * @returns {Promise<{ esito: string | null; errore?: string }>}
 */
let ioInCorso = null;
function caricaIo() {
  if (!ioInCorso) ioInCorso = chiediIo().finally(() => (ioInCorso = null));
  return ioInCorso;
}
async function chiediIo() {
  if (!api.haChiave()) {
    S.io = null;
    S.riconosciuta = false;
    S.esitoIo = null;
    return { esito: null };
  }
  const r = await api.io();
  const esito = esitoIo(r);
  S.esitoIo = esito;
  if (esito === "riconosciuta") {
    S.io = r.dati;
    S.riconosciuta = true;
    impostaNegozio(r.dati.negozio);
    const c = r.dati.cliente ?? {};
    // indirizzo e comune insieme: prima il comune restava il predefinito perché l'indirizzo era già stato riempito
    Object.assign(S.consegna, consegnaDalProfilo(S.consegna, c));
    // il nome resta per il saluto quando /io non risponde (era già fra i dati di consegna salvati)
    if (c.nome && S.consegna.nome !== c.nome) {
      S.consegna.nome = c.nome;
      salvaConsegna();
    }
  } else if (esito === "sconosciuta") {
    S.io = null;
    S.riconosciuta = false;
    // la chiave non vale più: il catalogo si chiede come senza chiave (la chiave non si cancella)
    api.trattaDaSenzaChiave();
  }
  return { esito, errore: r.errore };
}
/** Nome e telefono si chiedono solo senza chiave o quando /io ha risposto 403. */
const chiediDati = () => !S.riconosciuta && (!api.haChiave() || S.esitoIo === "sconosciuta");
/** Con la chiave ma senza risposta da /io: alla consegna e al profilo si riprova. */
async function riprovaProfilo() {
  const prima = `${S.riconosciuta}|${S.esitoIo}`;
  await caricaIo();
  if (["consegna", "profilo"].includes(schermoCorrente()) && `${S.riconosciuta}|${S.esitoIo}` !== prima) ridisegna();
}

function scegliFasciaValida() {
  const f = S.catalogo?.fasce ?? [];
  if (!f.some((x) => `${x.data}|${x.id}` === S.consegna.fascia)) S.consegna.fascia = f[0] ? `${f[0].data}|${f[0].id}` : "";
}

// ------------------------------------------------------------------ navigazione
const main = document.getElementById("schermo");
const sovra = document.getElementById("sovra");
let timer = null;
const vai = (nome) => {
  if (location.hash === `#${nome}`) disegna();
  else location.hash = nome;
};
function schermoCorrente() {
  const n = location.hash.slice(1);
  return SCHERMI[n] ? n : "inizio";
}
/**
 * Lo schermo da disegnare: `#tessera` in un negozio con la Tessera spenta porta alla home (Task 19). Finché il negozio non
 * si sa (prima apertura, cambio negozio) si resta: arriva col catalogo, che poi ridisegna.
 */
function schermoVero(nome) {
  if (nome === "tessera" && S.negozio && !tesseraQui()) {
    history.replaceState(null, "", "#inizio");
    return "inizio";
  }
  return nome;
}
function disegna() {
  if (timer) clearInterval(timer);
  timer = null;
  chiudiFoglio();
  const nome = schermoVero(schermoCorrente());
  if (nome === "consegna" && !S.idem && quanti() > 0) {
    // l'idem nasce all'apertura della consegna e resta finché l'ordine non è accettato
    S.idem = nuovoIdem();
    memoria.scrivi(K.idem, S.idem);
  }
  if ((nome === "consegna" || nome === "profilo") && api.haChiave() && !S.riconosciuta && S.esitoIo !== "sconosciuta") riprovaProfilo();
  // la sezione Negozio si rilegge a ogni apertura (storie e banco cambiano durante il giorno), e con lei il catalogo da
  // cui i cartellini prendono prezzo e «Finito»
  if (nome === "negozio") {
    S.bancoIndice = 0;
    caricaSezione();
    rileggiCatalogo();
  }
  // la tessera si rilegge a ogni apertura: timbri e buoni cambiano con le spese; carrello e consegna la leggono per
  // «Usa un buono»
  if (tesseraQui() && (nome === "tessera" || ((nome === "carrello" || nome === "consegna") && !senzaChiave()))) caricaTessera();
  const el = schermo(nome);
  el.classList.add("entra");
  main.replaceChildren(el);
  window.scrollTo(0, 0);
  if (nome === "ordine") timer = setInterval(aggiornaOrdine, 30000);
}
/** Ridisegna lo schermo corrente senza animazione e senza perdere lo scorrimento. */
function ridisegna() {
  const y = window.scrollY;
  const el = schermo(schermoVero(schermoCorrente()));
  main.replaceChildren(el);
  window.scrollTo(0, y);
}
window.addEventListener("hashchange", disegna);
/** Senza chiave, finché il negozio non è scelto, ogni indirizzo mostra la scelta. */
const schermo = (nome) => (S.scelta && senzaChiave() ? sceltaSchermo() : SCHERMI[nome]());

function testa(titolo, indietro, destra) {
  return h(
    "header",
    { class: "testa" },
    indietro
      ? h("a", { class: "indietro vetro", href: `#${indietro}`, "aria-label": "Indietro" }, "‹")
      : h("span", { class: "indietro vuoto" }),
    h("h2", null, titolo),
    destra ?? h("span", { class: "indietro vuoto" }),
  );
}

// ------------------------------------------------------------------ livello sopra lo schermo (fogli, storie, buono)
// ciò che il livello sopra lo schermo lascia acceso (il tempo delle storie, i tasti freccia): si spegne alla chiusura
let pulisciSovra = null;
function chiudiFoglio() {
  const pulisci = pulisciSovra;
  pulisciSovra = null;
  pulisci?.();
  sovra.replaceChildren();
}
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") chiudiFoglio();
});

// ------------------------------------------------------------------ 1. inizio
const STATO_FRASE = {
  inviato: "Il suo ordine è stato ricevuto",
  in_preparazione: "Il suo ordine è in preparazione",
  pronto: "Il suo ordine è pronto",
  in_consegna: "Il suo ordine è in consegna",
};
const STATO_BARRA = { inviato: 14, in_preparazione: 42, pronto: 70, in_consegna: 88 };

/** Nome breve del cliente per il saluto: dal profilo, o dai dati di consegna se la chiave c'è; altrimenti "". */
function nomeCliente() {
  return S.riconosciuta
    ? nomeBreve(S.io?.cliente?.nome)
    : api.haChiave() && S.esitoIo !== "sconosciuta" ? nomeBreve(S.consegna.nome) : "";
}

function inizio() {
  const nome = nomeCliente();
  const o = ordineAperto();
  const n = prodotti().length;
  const tasto = (cls, titolo, sotto, pill, extra, azione) =>
    h("button", { class: `tasto ${cls}`, onclick: azione }, pill, extra, h("h3", null, titolo), h("p", null, sotto));
  return h(
    "section",
    { class: "inizio", "aria-label": "Inizio" },
    h("img", { class: "frutto sfoc", src: "img/melagrana.webp", alt: "", style: "width:150px;right:-52px;top:176px;transform:rotate(18deg)" }),
    h("img", { class: "frutto sfoc", src: "img/basilico.webp", alt: "", style: "width:130px;left:-58px;top:640px;transform:rotate(-24deg)" }),
    h(
      "header",
      { class: "testa" },
      marchio(),
      h("a", { class: "campana vetro", href: "#profilo", "aria-label": "Profilo" }, icona(SVG.persona)),
    ),
    h(
      "div",
      { class: "saluto" },
      volto(),
      h(
        "div",
        { class: "fumetto vetro" },
        nome ? ["Buongiorno ", h("b", null, nome), ". "] : [h("b", null, "Benvenuto."), " "],
        nome ? "Cosa le prepariamo oggi?" : invito(),
        h("small", null, S.negozio ? firmaSaluto(S.negozio) : "La Baronessa"),
      ),
    ),
    h(
      "div",
      { class: "griglia" },
      tasto("t1", "Ordina", S.catalogo && consegne().length === 0 ? "Ritiro in negozio" : "Consegna o ritiro", h("span", { class: "pill vetro" }, n ? `${n} prodotti` : "Frutta e verdura"),
        h("img", { class: "frutto", src: "img/cassetta.webp", alt: "", style: "width:178px;right:-34px;top:44px;transform:rotate(-6deg)" }),
        () => vai("ordina")),
      // finché il catalogo non arriva la pastiglia non dice «Nessuna oggi»
      tasto("t2", "Offerte", "Le offerte del giorno",
        S.catalogo ? h("span", { class: "pill", style: "background:#fff;color:#c2470f" }, testoTasto(prodotti())) : null,
        h("img", { class: "frutto", src: "img/cachi.webp", alt: "", style: "width:150px;right:-30px;top:40px;transform:rotate(10deg)" }),
        () => vai("offerte")),
      // la Tessera solo dove è accesa (Task 19); senza, il Negozio prende tutta la riga
      tesseraQui() ? tasto("t3", "Tessera", "Timbri e premi", null, icona(SVG.tessera), () => vai("tessera")) : null,
      // la foto del banco è di un solo negozio: altrove la scheda resta senza foto, con un frutto come le altre
      fotoBanco(S.negozio)
        ? tasto(`t4 banco${tesseraQui() ? "" : " largo"}`, "Negozio", "Il banco in foto", null,
          h("div", { class: "cerchio", "aria-hidden": "true" }, "›"), () => vai("negozio"))
        : tasto(`t4${tesseraQui() ? "" : " largo"}`, "Negozio", "Il negozio in foto", null,
          [h("img", { class: "frutto", src: "img/zucca.webp", alt: "", style: "width:150px;right:-26px;top:46px;transform:rotate(-8deg)" }),
            h("div", { class: "cerchio", "aria-hidden": "true" }, "›")], () => vai("negozio")),
    ),
    o ? fasciaOrdine(o) : null,
  );
}

/** Logo dell'app e, solo quando i negozi accesi sono più di uno, il paese del negozio accanto. */
function marchio() {
  const targa = h("div", { class: "targa" }, h("img", { src: "img/logo.png", alt: "La Baronessa", width: 114, height: 34 }));
  if (!S.negozio || !(S.negozi?.length > 1)) return targa;
  return h("div", { class: "marchio" }, targa, h("span", { class: "paese vetro" }, h("i", { "aria-hidden": "true" }), S.negozio.paese));
}

/** Volto del saluto: l'avatar del negozio o, se non c'è (o il negozio non si sa ancora), il logo. Mai un volto nel CSS. */
function volto() {
  const n = S.negozio;
  const v = voltoNegozio(n);
  const etichetta = v.tipo === "avatar" ? `${n.titolareNome} de La Baronessa` : "La Baronessa";
  return h(
    "div",
    { class: `volto${v.tipo === "logo" ? " logo" : ""}`, role: "img", "aria-label": etichetta },
    h("img", { src: v.src, alt: "", width: 96, height: 96, decoding: "async" }),
  );
}

/** Invito per chi non ha nome: «a casa» solo se il negozio consegna (o non si sa ancora). */
function invito() {
  return S.catalogo && consegne().length === 0
    ? "Scelga frutta e verdura: la prepariamo noi e la ritira in negozio."
    : "Scelga frutta e verdura: gliela portiamo a casa o la ritira in negozio.";
}

// ------------------------------------------------------------------ scelta del negozio
function sceltaSchermo() {
  const lista = S.scelta ?? [];
  const FRUTTI = [
    ["img/cassetta.webp", "width:170px;right:-30px;top:30px;transform:rotate(-6deg)", "t1"],
    ["img/cachi.webp", "width:146px;right:-26px;top:34px;transform:rotate(10deg)", "t2"],
  ];
  const scegli = (n) => {
    api.scegliNegozio(n.id);
    S.scelta = null;
    S.negozio = null; // il volto e la firma arrivano col catalogo del negozio scelto
    S.catalogo = null;
    S.sezione = null; // banco e storie sono del negozio scelto
    S.erroreSezione = null;
    S.tessera = null; // la tessera è del negozio
    S.buonoScelto = null;
    memoria.scrivi(K.saldoVisto, null);
    vai("inizio");
    caricaCatalogo();
  };
  return h(
    "section",
    { class: "inizio scelta", "aria-label": "Scelga il negozio" },
    h("img", { class: "frutto sfoc", src: "img/melagrana.webp", alt: "", style: "width:150px;right:-52px;top:120px;transform:rotate(18deg)" }),
    h("img", { class: "frutto sfoc", src: "img/basilico.webp", alt: "", style: "width:130px;left:-58px;top:640px;transform:rotate(-24deg)" }),
    h("header", { class: "testa" }, h("div", { class: "targa" }, h("img", { src: "img/logo.png", alt: "La Baronessa", width: 114, height: 34 }))),
    h(
      "div",
      { class: "eroe" },
      h("div", { class: "et" }, "Benvenuto"),
      h("h1", null, "Scelga il negozio"),
      h("p", null, "Prodotti, prezzi e consegne sono quelli del negozio che sceglie."),
    ),
    h(
      "div",
      { class: "negozi" },
      lista.map((n, i) => {
        const [src, stile, cls] = FRUTTI[i % FRUTTI.length];
        return h(
          "button",
          { class: `tasto ${cls}`, onclick: () => scegli(n) },
          h("span", { class: "pill vetro" }, h("i", { class: "punto", "aria-hidden": "true" }), n.paese),
          h("img", { class: "frutto", src, alt: "", style: stile }),
          h("h3", null, n.nome),
          h("p", null, `Frutta e verdura a ${n.paese}`),
        );
      }),
    ),
  );
}

function fasciaOrdine(o) {
  const frase = o.stato === "pronto" && o.modalita === "ritiro" ? "Il suo ordine è pronto da ritirare" : STATO_FRASE[o.stato];
  const dove = o.modalita === "ritiro" ? "Ritiro" : "Consegna";
  return h(
    "button",
    { class: "ordine vetro", onclick: () => { S.ordineId = o.id; vai("ordine"); } },
    h("div", { class: "ico lime" }, `n.${o.numero}`),
    h(
      "div",
      { style: "flex:1;min-width:0" },
      h("strong", null, frase),
      h("span", null, `${dove} ${fasciaTesto(o.data, o.fascia)} · ${plurale(o.righe.length, "prodotto", "prodotti")}`),
      h("div", { class: "barra" }, h("i", { style: `width:${STATO_BARRA[o.stato] ?? 10}%` })),
    ),
    h("span", { class: "freccia", "aria-hidden": "true" }, "›"),
  );
}

// ------------------------------------------------------------------ 2. ordina
function foto(p, cls) {
  const src = percorsoFoto(p.id, FOTO_PRODOTTI);
  return h(
    "div",
    { class: `${cls} ${classeCategoria(p.categoria)}`, "aria-hidden": "true" },
    src ? h("img", { src, alt: "", loading: "lazy" }) : [h("span", { class: "lettera" }, p.nome.trim().charAt(0).toUpperCase()), cls === "foto" ? icona(SVG.foglia) : null],
  );
}

function scheda(p, nota) {
  const voce = S.carrello[p.id];
  const finito = eFinito(p);
  const conAvvisami = mostraAvvisami(NATIVA, S.riconosciuta, p);
  let comando;
  if (finito) {
    comando = [h("span", { class: "finito-et" }, "Finito per oggi")];
    if (conAvvisami) {
      const attivo = avvisoAttivo(S.io, p.id);
      comando.push(
        h("button", {
          class: `avvisami${attivo ? " on" : ""}`,
          type: "button",
          "aria-pressed": attivo ? "true" : "false",
          onclick: (e) => toccaAvvisami(p, e.currentTarget),
        }, attivo ? "Avviso attivo" : "Avvisami"),
        nota || (attivo ? notaPush(S.esitoPush, S.iscritto) : null)
          ? h("small", { class: "avv-nota", role: "status" }, nota || notaPush(S.esitoPush, S.iscritto))
          : null,
      );
    }
  }
  else if (voce) {
    comando = h(
      "div",
      { class: "conta" },
      h("button", { "aria-label": `Tolga ${p.nome}`, onclick: () => toccaScheda(p, -1) }, "−"),
      h("span", { "aria-live": "polite" }, quantitaVoce(voce, p)),
      h("button", { "aria-label": `Aggiunga ${p.nome}`, onclick: () => toccaScheda(p, 1) }, "+"),
    );
  } else comando = h("button", { class: "piu", "aria-label": `Aggiunga ${p.nome}`, onclick: () => toccaScheda(p, 1) }, "+");
  const et = etichettaScheda(p);
  const pieno = prezzoBarrato(p);
  return h(
    "article",
    { class: `scheda${finito ? " finito" : ""}${conAvvisami ? " con-avv" : ""}`, "data-id": p.id },
    foto(p, "foto"),
    et ? h("span", { class: `et-off ${ET_CLASSE[et]}` }, et) : null,
    h("h4", null, p.nome),
    h(
      "div",
      { class: "pz" },
      formatoPrezzo(p.prezzoCent),
      pieno !== null ? [" ", h("s", { class: "pieno" }, h("span", { class: "nascosto" }, "invece di "), formatoPrezzo(pieno))] : null,
      h("small", null, aPezzi(p) ? `${UNITA_PREZZO[p.unita]} · circa ${kgCirca(p.pesoMedioG)} kg l'uno` : (UNITA_PREZZO[p.unita] ?? "")),
    ),
    comando,
  );
}

/**
 * Solo nell'app: «Avvisami» sulla scheda di un prodotto finito. La richiesta si registra anche se il permesso è negato.
 * `dopo(nota)` ridisegna chi ha il tasto (la scheda in basso del banco); senza, si ridisegna la scheda di Ordina.
 */
async function toccaAvvisami(p, tasto, dopo) {
  tasto.disabled = true;
  let nota = null;
  try {
    if (avvisoAttivo(S.io, p.id)) {
      const r = await api.togliAvvisami(p.id);
      if (r.ok) S.io.avvisami = S.io.avvisami.filter((id) => id !== p.id);
      else nota = r.errore;
    } else {
      // un tocco su «Avvisami» è una richiesta esplicita: se la preferenza è spenta si accende (le altre due restano,
      // il server le tiene). Se /io non le portava si rileggono prima: mai un salvataggio da valori inventati.
      const attuali = await preferenzeAttuali(S.io, api);
      let salvato = attuali.ok;
      if (!attuali.ok) nota = attuali.errore;
      else if (S.io) S.io.notifiche = attuali.preferenze;
      const nuove = attuali.ok ? preferenzeConAvvisami(attuali.preferenze) : null;
      if (nuove) {
        memoria.scrivi(K.consenso, null); // la scelta di adesso vale più di un consenso vecchio ancora da salvare
        const r = await api.salvaPreferenze(nuove);
        if (r.ok) S.io.notifiche = r.dati?.preferenze ?? { ...attuali.preferenze, ...nuove };
        else {
          salvato = false;
          nota = r.errore;
        }
      }
      if (salvato) {
        if (!S.iscritto) {
          const esito = await chiediNotifiche(api);
          S.esitoPush = esito;
          if (esito === "ok") S.iscritto = true;
        }
        // la richiesta si registra comunque: l'avviso parte appena il permesso c'è (la nota fissa dice perché non ancora)
        const r = await api.avvisami(p.id);
        if (r.ok) S.io.avvisami = [...new Set([...(S.io.avvisami ?? []), p.id])];
        else nota = r.errore;
      }
    }
  } finally {
    if (dopo) dopo(nota);
    else {
      const vecchia = main.querySelector(`.scheda[data-id="${CSS.escape(p.id)}"]`);
      if (vecchia) vecchia.replaceWith(scheda(p, nota));
    }
  }
}

const ET_CLASSE = { Antispreco: "antispreco", Offerta: "offerta", "Arrivato oggi": "arrivato" };

function toccaScheda(p, direzione) {
  S.carrello = cambia(S.carrello, p, direzione);
  salvaCarrello();
  const vecchia = main.querySelector(`.scheda[data-id="${CSS.escape(p.id)}"]`);
  if (vecchia) {
    const nuova = scheda(p);
    vecchia.replaceWith(nuova);
    nuova.querySelector(".conta button:last-child, .piu")?.focus({ preventScroll: true });
  }
  aggiornaBarra();
}

/** Rimette la barra del carrello in fondo allo schermo dopo un cambio di quantità (senza ridisegnare). */
function aggiornaBarra() {
  main.querySelector(".carrello")?.remove();
  const barra = barraCarrello();
  if (barra) main.firstElementChild?.append(barra);
}

function barraCarrello() {
  const n = quanti();
  if (n === 0) return null;
  return h(
    "a",
    { class: "carrello", href: "#carrello" },
    h("div", null, h("strong", null, `circa ${formatoPrezzo(totaleStimato())}`), h("span", null, `${plurale(n, "prodotto", "prodotti")} · si paga alla consegna`)),
    h("span", { class: "pill lime" }, "Vedi il carrello"),
  );
}

function filtrati() {
  const t = senzaAccenti(S.filtro.testo.trim());
  return prodotti().filter((p) =>
    (S.filtro.categoria === "Tutti" || p.categoria === S.filtro.categoria) && (t === "" || senzaAccenti(p.nome).includes(t))
  );
}

function grigliaProdotti() {
  const lista = filtrati();
  if (lista.length === 0) return h("p", { class: "vuoto-msg" }, "Nessun prodotto con questo nome. Provi con un'altra parola.");
  return h("div", { class: "prod" }, lista.map((p) => scheda(p)));
}

function ordina() {
  const categorie = ["Tutti", ...new Set(prodotti().map((p) => p.categoria))];
  let contenuto;
  if (S.catalogo) {
    const griglia = h("div", { id: "griglia" }, grigliaProdotti());
    const chips = h(
      "div",
      { class: "chips", role: "toolbar", "aria-label": "Categorie" },
      categorie.map((c) =>
        h("button", {
          class: `chip${c === S.filtro.categoria ? " on" : ""}`,
          "aria-pressed": c === S.filtro.categoria ? "true" : "false",
          onclick: (e) => {
            S.filtro.categoria = c;
            chips.querySelectorAll(".chip").forEach((x) => {
              x.classList.toggle("on", x === e.currentTarget);
              x.setAttribute("aria-pressed", x === e.currentTarget ? "true" : "false");
            });
            griglia.replaceChildren(grigliaProdotti());
          },
        }, c)
      ),
    );
    contenuto = [chips, griglia];
  } else contenuto = statoCatalogo();
  const campo = h("input", {
    type: "search",
    placeholder: S.catalogo ? `Cerchi fra ${prodotti().length} prodotti` : "Cerchi un prodotto",
    "aria-label": "Cerchi un prodotto",
    value: S.filtro.testo,
    autocomplete: "off",
    enterkeyhint: "search",
    oninput: (e) => {
      S.filtro.testo = e.target.value;
      main.querySelector("#griglia")?.replaceChildren(grigliaProdotti());
    },
  });
  return h(
    "section",
    { "aria-label": "Ordina" },
    testa("Ordina", "inizio"),
    h("label", { class: "cerca vetro" }, icona(SVG.cerca), campo),
    h("div", { class: "foglio" }, contenuto),
    barraCarrello(),
  );
}

// ------------------------------------------------------------------ 2b. offerte
function offerte() {
  let contenuto;
  if (!S.catalogo) contenuto = statoCatalogo();
  else {
    const s = sezioniOfferte(prodotti());
    const fila = (titolo, sotto, lista, vuoto) =>
      h(
        "div",
        { class: "fila-off" },
        h("h5", { class: "sez-t" }, titolo),
        sotto ? h("p", { class: "fila-sotto" }, sotto) : null,
        lista.length ? h("div", { class: "prod" }, lista.map((p) => scheda(p))) : h("p", { class: "fila-vuota" }, vuoto),
      );
    contenuto = [
      s.antispreco.length ? fila("Antispreco di stasera", "Da ritirare in negozio oggi pomeriggio.", s.antispreco, "") : null,
      fila("Offerte del giorno", null, s.offerte, "Oggi non ci sono offerte."),
      fila("Arrivato oggi", null, s.arrivati, "Oggi non è ancora arrivato niente di nuovo."),
      h("a", { class: "bott c fila-tutti", href: "#ordina" }, "Vedi tutti i prodotti"),
    ];
  }
  return h(
    "section",
    { "aria-label": "Offerte" },
    testa("Offerte", "inizio"),
    h("div", { class: "foglio" }, contenuto),
    barraCarrello(),
  );
}

function statoCatalogo() {
  if (S.erroreCatalogo) {
    return h(
      "div",
      { class: "dentro" },
      h("p", { class: "errore", role: "alert" }, S.erroreCatalogo),
      h("button", { class: "bott s", onclick: () => { S.erroreCatalogo = null; ridisegna(); caricaCatalogo(); } }, "Riprovi"),
    );
  }
  return h("p", { class: "vuoto-msg" }, "Carico il catalogo…");
}

// ------------------------------------------------------------------ 3. carrello
function carrello() {
  const ids = Object.keys(S.carrello);
  let corpo;
  if (!S.catalogo) corpo = statoCatalogo();
  else if (ids.length === 0) {
    corpo = h(
      "div",
      { class: "dentro" },
      avvisoCarrello(),
      h("p", { class: "vuoto-msg" }, "Il carrello è vuoto."),
      h("a", { class: "bott p", href: "#ordina" }, "Scelga i prodotti"),
    );
  } else {
    corpo = h(
      "div",
      { class: "dentro" },
      avvisoCarrello(),
      ids.map((id) => rigaCarrello(id)).filter(Boolean),
      avvisoTimbro(),
      rigaConsegna(),
      h(
        "div",
        { class: "totale" },
        h("small", null, "Totale stimato"),
        h("b", null, `circa ${formatoPrezzo(totaleStimato())}`),
        h("span", null, "Il totale esatto arriva dopo la pesata"),
      ),
      h("a", { class: "bott p", href: "#consegna", onclick: () => { S.avviso = null; } }, "Continui"),
      h("a", { class: "bott c", href: "#ordina" }, "Aggiunga altri prodotti"),
    );
  }
  return h("section", { "aria-label": "Carrello" }, testa("Carrello", "ordina"), h("div", { class: "foglio" }, corpo));
}

/**
 * Prodotti, costo di consegna del comune scelto e buono scelto: solo se la consegna costa qualcosa o c'è un buono (come
 * nei messaggi del negozio). L'omaggio non sconta: si mostra la riga da preparare.
 */
function rigaConsegna() {
  const costo = costoScelto();
  const buono = buonoInUso();
  if (costo <= 0 && !buono) return null;
  const dato = (a, b) => h("div", { class: "dato" }, h("span", null, a), h("span", null, b));
  return h(
    "div",
    { class: "conferma-box costi" },
    dato("Prodotti", `circa ${formatoPrezzo(totaleCarrello())}`),
    costo > 0 ? dato(`Consegna a ${S.consegna.comune}`, formatoPrezzo(costo)) : null,
    buono
      ? typeof buono.valoreCent === "number"
        ? dato(titoloBuono(buono), `− ${formatoPrezzo(scontoScelto())}`)
        : dato(testoOmaggio(buono.descrizione), "in regalo")
      : null,
  );
}

/**
 * «Spenda la differenza» (anteprima approvata): con 5 € o più oltre la decina, quanto manca al timbro successivo. La spesa
 * è la merce meno il buono, mai la consegna. Si ridisegna a ogni cambio del carrello e del buono.
 */
function avvisoTimbro() {
  if (!tesseraQui()) return null;
  const spesa = spesaTimbri();
  const testo = testoDifferenza(spesa);
  if (!testo) return null;
  return h(
    "div",
    { class: "avv-timbro", role: "status" },
    h("span", { class: "mini" }, icona(SVG.goccia)),
    h("span", null, h("b", null, testo), h("small", null, sottoDifferenza(spesa))),
  );
}

/** Buoni attivi e liberi che non si possono ancora usare solo perché la merce è sotto il loro minimo. */
function buoniSottoMinimo() {
  if (!S.tessera || !tesseraQui()) return [];
  const adesso = new Date();
  const tutti = buoniUsabili(S.tessera.buoni, Number.MAX_SAFE_INTEGER, adesso, S.tessera.haSpese === true);
  const ora = new Set(buoniDisponibili().map((b) => b.id));
  return tutti.filter((b) => !ora.has(b.id));
}

/**
 * «Usa un buono»: uno solo per ordine, scelto fra quelli usabili adesso; il buono in euro scala il totale stimato,
 * l'omaggio aggiunge la sua riga. Niente sezione se il cliente non ha buoni.
 */
function sceltaBuono() {
  const usabili = buoniDisponibili();
  const sotto = buoniSottoMinimo();
  if (usabili.length === 0 && sotto.length === 0) return null;
  const scelto = buonoInUso()?.id ?? "";
  const scegli = (id) => {
    S.buonoScelto = id || null;
    ridisegna();
  };
  const voce = (id, titolo, sottotitolo) =>
    h(
      "button",
      { type: "button", role: "radio", "aria-checked": id === scelto ? "true" : "false", class: `fascia${id === scelto ? " on" : ""}`, onclick: () => scegli(id) },
      h("div", null, h("b", null, titolo), sottotitolo ? h("span", null, sottotitolo) : null),
      h("i"),
    );
  const adesso = new Date();
  return h(
    "div",
    { class: "scelta-buono" },
    h("h5", { class: "sez-t" }, "Usa un buono"),
    usabili.length
      ? h(
        "div",
        { class: "fasce", role: "radiogroup", "aria-label": "Usa un buono" },
        usabili.map((b) =>
          voce(
            b.id,
            typeof b.valoreCent === "number" ? `${titoloBuono(b)} · ${valoreBuono(b)}` : testoOmaggio(b.descrizione),
            dettaglioBuono(b, adesso),
          )
        ),
        voce("", "Nessun buono", null),
      )
      : null,
    sotto.length ? h("p", { class: "riga-anti" }, `I buoni della tessera valgono da ${euro(TESSERA.minimoBuonoCent)} di spesa.`) : null,
  );
}

function avvisoCarrello() {
  if (!S.avviso) return null;
  return h(
    "div",
    { class: "avv", role: "status" },
    h("i", { class: "ic" }, "!"),
    h(
      "div",
      { style: "flex:1;min-width:0" },
      h("strong", null, S.avviso.titolo),
      S.avviso.righe.map((r) => h("span", null, r)),
      h("button", { class: "link", style: "margin-top:6px", onclick: () => { S.avviso = null; ridisegna(); } }, "Ho capito"),
    ),
  );
}

function rigaCarrello(id) {
  const p = prodotto(id);
  const v = S.carrello[id];
  if (!p || !v) return null;
  const tocca = (dir) => {
    S.carrello = cambia(S.carrello, p, dir);
    salvaCarrello();
    ridisegna();
  };
  const leva = h("span", { class: `leva${v.accettaSostituzione ? "" : " no"}` });
  return h(
    "article",
    { class: "riga-c" },
    h(
      "div",
      { class: "su" },
      foto(p, "mini"),
      h("div", { class: "nome" }, h("strong", null, p.nome), h("span", null, prezzoUnita(p))),
    ),
    h(
      "div",
      { class: "giu" },
      h(
        "div",
        { class: "contatore" },
        h("button", { "aria-label": `Tolga ${p.nome}`, onclick: () => tocca(-1) }, "−"),
        h("span", null, quantitaVoce(v, p)),
        h("button", { class: "p", "aria-label": `Aggiunga ${p.nome}`, onclick: () => tocca(1) }, "+"),
      ),
      aPezzi(p) ? h("span", { class: "stima-kg" }, `circa ${kgCirca(v.qtaMilli)} kg`) : null,
      h("div", { class: "imp", style: "margin-left:auto" }, h("small", null, "circa"), formatoPrezzo(importoCent(p.prezzoCent, v.qtaMilli))),
    ),
    h(
      "label",
      { class: "campo" },
      h("span", null, "Nota per questo prodotto"),
      h("input", {
        type: "text",
        maxLength: 200,
        value: v.nota ?? "",
        placeholder: "Per esempio: ben maturi",
        oninput: (e) => {
          if (S.carrello[id]) S.carrello[id] = { ...S.carrello[id], nota: e.target.value.slice(0, 200) };
          salvaCarrello();
        },
      }),
    ),
    h(
      "button",
      {
        class: "leva-r",
        role: "switch",
        "aria-checked": v.accettaSostituzione ? "true" : "false",
        onclick: (e) => {
          const si = !S.carrello[id].accettaSostituzione;
          S.carrello[id] = { ...S.carrello[id], accettaSostituzione: si };
          salvaCarrello();
          e.currentTarget.setAttribute("aria-checked", si ? "true" : "false");
          leva.classList.toggle("no", !si);
        },
      },
      h("span", null, "Se manca, va bene un prodotto simile allo stesso prezzo o al massimo 0,50 € in più"),
      leva,
    ),
  );
}

// ------------------------------------------------------------------ 4. consegna
const PAUSA_PREDEFINITA = "Al momento non prendiamo ordini dall'app.";

function blocco() {
  if (!S.catalogo) return "Carico il catalogo…";
  if (quanti() === 0) return "Il carrello è vuoto.";
  if (S.catalogo.pausa) return S.catalogo.pausaMessaggio?.trim() || PAUSA_PREDEFINITA;
  // antispreco: solo ritiro oggi pomeriggio; se quella fascia non c'è più l'ordine non parte
  const s = scelte();
  if (s.antispreco && !s.fascia) return ANTISPRECO_SENZA_FASCIA;
  // minimo del comune, sui soli prodotti: stesso testo del server
  const r = regolaScelta();
  const manca = r ? mancaAlMinimo(totaleCarrello(), r) : 0;
  return manca > 0 ? testoMinimo(r.comune, r.minimoCent, manca) : null;
}

function seg(etichetta, valori, scelto, cambiaValore, spenti = []) {
  return h(
    "div",
    { class: "seg", role: "radiogroup", "aria-label": etichetta },
    valori.map(([v, testo]) =>
      h("button", {
        type: "button", role: "radio", "aria-checked": v === scelto ? "true" : "false", class: v === scelto ? "on" : "",
        disabled: spenti.includes(v), onclick: () => cambiaValore(v),
      }, testo)
    ),
  );
}

function campoTesto(etichetta, chiave, opz = {}) {
  const tag = opz.area ? "textarea" : "input";
  return h(
    "label",
    { class: "campo" },
    h("span", null, etichetta),
    h(tag, {
      type: opz.area ? undefined : (opz.tipo ?? "text"),
      value: S.consegna[chiave] ?? "",
      maxLength: opz.max ?? 120,
      autocomplete: opz.auto ?? "off",
      inputmode: opz.modo,
      placeholder: opz.esempio,
      oninput: (e) => {
        S.consegna[chiave] = e.target.value;
        salvaConsegna();
      },
    }),
  );
}

/** Nell'app il collegamento esterno si apre col Browser di sistema; nel sito resta il collegamento di sempre. */
const apriNellApp = (url) => NATIVA ? (e) => { e.preventDefault(); apriFuori(url); } : null;

/**
 * Collegamento all'informativa del negozio, dove si chiedono o si mostrano i dati personali. Ogni negozio ha la sua
 * (`indirizzoPrivacy`): senza indirizzo valido il collegamento non c'è (`null`), mai l'informativa di un altro negozio.
 */
function linkPrivacy() {
  const url = indirizzoPrivacy(S.negozio ?? S.catalogo?.negozio);
  if (!url) return null;
  return h("p", { class: "privacy" }, h("a", { class: "link", href: url, target: "_blank", rel: "noopener noreferrer", onclick: apriNellApp(url) }, "Informativa sulla privacy"));
}

/** Aggiunge il collegamento all'informativa, se il negozio ne ha una. */
function conPrivacy(dentro) {
  const p = linkPrivacy();
  if (p) dentro.append(p);
}

function consegna() {
  const c = S.consegna;
  const sezione = h("section", { "aria-label": "Consegna" }, testa("Consegna", "carrello"));
  const dentro = h("div", { class: "dentro" });
  sezione.append(h("div", { class: "foglio" }, dentro));
  if (!S.catalogo) {
    dentro.append(statoCatalogo());
    return sezione;
  }
  if (quanti() === 0) {
    dentro.append(h("p", { class: "vuoto-msg" }, "Il carrello è vuoto."), h("a", { class: "bott p", href: "#ordina" }, "Scelga i prodotti"));
    return sezione;
  }
  if (S.catalogo.pausa) {
    dentro.append(h("div", { class: "avv", role: "status" }, h("i", { class: "ic" }, "!"), h("div", null, h("strong", null, "Ordini in pausa"), h("span", null, S.catalogo.pausaMessaggio?.trim() || PAUSA_PREDEFINITA))));
  }

  if (!S.riconosciuta && !chiediDati() && S.esitoIo === "irraggiungibile") {
    dentro.append(h("p", { style: "font:500 12.5px Figtree;color:var(--muto)" }, "Il suo profilo non risponde in questo momento: può preparare l'ordine e inviarlo fra poco."));
  }
  if (chiediDati()) {
    if (S.ricollega) {
      dentro.append(
        h("h5", { class: "sez-t" }, "Ho cambiato telefono"),
        moduloRicollega({
          spiegazione: "Questo numero ha già un profilo: lo ricolleghiamo in cassa in un minuto",
          telefono: S.ricollega.telefono,
          dopo: () => {
            S.ricollega = null;
            S.erroreConsegna = null;
            ridisegna();
          },
        }),
        h("button", { class: "bott s", type: "button", id: "senza-codice", onclick: (e) => ordinaSenzaCodice(e.currentTarget) }, "Non ho il codice: ordino lo stesso"),
        h("p", { class: "riga-anti" }, RIGA_SENZA_CODICE),
        h("button", { class: "link", onclick: () => { S.ricollega = null; ridisegna(); } }, "Torni ai dati per l'ordine"),
      );
      return sezione;
    }
    dentro.append(
      h("h5", { class: "sez-t" }, "I suoi dati"),
      campoTesto("Nome e cognome", "nome", { max: 60, auto: "name", esempio: "Maria Rossi" }),
      campoTesto("Telefono", "telefono", { max: 20, tipo: "tel", auto: "tel", modo: "tel", esempio: "333 123 4567" }),
      campoCodiceAmico(),
    );
  }

  const cambiaEDisegna = (k) => (v) => {
    c[k] = v;
    salvaConsegna();
    ridisegna();
  };
  allineaConsegna();
  const lista = consegne();
  // con l'antispreco valgono ritiro e fascia di oggi pomeriggio (le scelte salvate non cambiano)
  const s = scelte();
  dentro.append(h("h5", { class: "sez-t" }, "Come lo vuole"));
  // un negozio senza comuni di consegna fa solo ritiro: nessuna scelta da fare
  if (lista.length > 0) {
    dentro.append(seg("Modalità", [["consegna", "Consegna a domicilio"], ["ritiro", "Ritiro in negozio"]], s.modalita, cambiaEDisegna("modalita"), s.antispreco ? ["consegna"] : []));
  }
  if (s.antispreco) dentro.append(h("p", { class: "riga-anti" }, RIGA_ANTISPRECO));
  if (s.modalita === "consegna") {
    const r = regolaScelta();
    const info = [r?.costoCent > 0 ? `Consegna ${formatoPrezzo(r.costoCent)}` : null, r?.minimoCent > 0 ? `spesa minima ${formatoPrezzo(r.minimoCent)}` : null]
      .filter(Boolean).join(" · ");
    dentro.append(
      h(
        "label",
        { class: "campo" },
        h("span", null, "Comune"),
        h(
          "select",
          { onchange: (e) => { c.comune = e.target.value; salvaConsegna(); ridisegna(); } },
          lista.map((x) => h("option", { value: x.comune, selected: x.comune === c.comune }, x.comune)),
        ),
        info ? h("small", { class: "regola" }, info.charAt(0).toUpperCase() + info.slice(1)) : null,
      ),
      campoTesto("Indirizzo", "indirizzo", { max: 120, auto: "street-address", esempio: "Via Roma 12, citofono Rossi" }),
    );
  } else {
    const n = S.negozio ?? S.catalogo.negozio;
    dentro.append(h("p", { class: "ok-msg" }, n ? testoRitiro(n) : "Lo prepariamo noi: passi in negozio nella fascia scelta."));
  }
  if (chiediDati() || s.modalita === "consegna") conPrivacy(dentro);

  // con l'antispreco la fascia è fissa: si mostra solo quella di oggi pomeriggio (se non c'è più lo dice blocco())
  const fasce = (S.catalogo.fasce ?? []).filter((f) => !s.antispreco || `${f.data}|${f.id}` === s.fascia);
  dentro.append(
    h("h5", { class: "sez-t" }, "Quando"),
    fasce.length
      ? h(
        "div",
        { class: "fasce", role: "radiogroup", "aria-label": "Fascia" },
        fasce.map((f) => {
          const v = `${f.data}|${f.id}`;
          return h(
            "button",
            { type: "button", role: "radio", "aria-checked": v === s.fascia ? "true" : "false", class: `fascia${v === s.fascia ? " on" : ""}`, onclick: () => cambiaEDisegna("fascia")(v) },
            h("div", null, h("b", null, f.etichetta.charAt(0).toUpperCase() + f.etichetta.slice(1)), h("span", null, f.orario)),
            h("i"),
          );
        }),
      )
      : s.antispreco ? "" : h("p", { class: "errore" }, "Nessuna fascia disponibile in questo momento."),
    h("h5", { class: "sez-t" }, "Pagamento"),
    seg("Pagamento", [["contanti", "Contanti"], ["pos", "POS"]], c.pagamento, cambiaEDisegna("pagamento")),
    h("p", { style: "font:500 12.5px Figtree;color:var(--muto)" }, s.modalita === "ritiro" ? "Si paga al ritiro." : "Si paga alla consegna."),
    campoTesto("Note per il negozio (facoltative)", "note", { area: true, max: 200, esempio: "Per esempio: citofono rotto, chiamare" }),
    // append del DOM: un null diventerebbe il testo «null»
    sceltaBuono() ?? "",
    S.esitoAmico ? h("p", { class: "ok-msg", role: "status" }, S.esitoAmico) : "",
    avvisoTimbro() ?? "",
    rigaConsegna() ?? "",
    h(
      "div",
      { class: "totale" },
      h("small", null, `${plurale(quanti(), "prodotto", "prodotti")}`),
      h("b", null, `circa ${formatoPrezzo(totaleStimato())}`),
      h("span", null, "Il totale esatto arriva dopo la pesata"),
    ),
    h("div", { id: "msg-invio", role: "alert" }),
    h("button", { class: "bott p", id: "invia", onclick: invia }, "Invii l'ordine"),
  );
  // il messaggio e lo stato del tasto si aggiornano anche senza ridisegnare (mentre si invia)
  queueMicrotask(aggiornaInvio);
  return sezione;
}

/**
 * «Codice di un amico» (facoltativo), solo in registrazione: spazi tolti e maiuscolo mentre scrive. Un codice sbagliato
 * non blocca mai: l'esito arriva come riga gentile.
 */
function campoCodiceAmico() {
  if (!tesseraQui()) return ""; // dentro un append: "" e non null
  return h(
    "label",
    { class: "campo" },
    h("span", null, "Codice di un amico (facoltativo)"),
    h("input", {
      type: "text",
      value: S.codiceAmico,
      maxLength: 12,
      autocomplete: "off",
      autocapitalize: "characters",
      spellcheck: false,
      placeholder: "Per esempio: K7P4MN",
      oninput: (e) => {
        const v = normalizzaCodiceAmico(e.target.value);
        S.codiceAmico = v;
        if (e.target.value !== v) e.target.value = v;
      },
    }),
  );
}

function aggiornaInvio() {
  const tasto = main.querySelector("#invia");
  const msg = main.querySelector("#msg-invio");
  if (!tasto || !msg) return;
  const b = blocco();
  tasto.disabled = S.inviando || b !== null;
  tasto.textContent = S.inviando ? "Invio in corso…" : "Invii l'ordine";
  const testo = S.erroreConsegna ?? b;
  msg.replaceChildren(testo ? h("p", { class: "errore" }, testo) : "");
}

function controllaCampi() {
  const c = S.consegna;
  if (chiediDati()) {
    if (c.nome.trim().length < 2) return "Scriva nome e cognome.";
    if (c.telefono.replace(/\D/g, "").length < 9) return "Scriva un numero di cellulare valido.";
  }
  const s = scelte();
  if (s.modalita === "consegna" && c.indirizzo.trim().length < 4) return "Scriva l'indirizzo per la consegna.";
  if (!s.fascia) return "Scelga una fascia.";
  return null;
}

const RIGA_SENZA_CODICE =
  "L'ordine arriva al negozio come sempre. I suoi ordini precedenti e gli indirizzi salvati tornano quando inserisce il codice, che può chiedere in cassa quando vuole.";
const AVVISO_DA_VERIFICARE =
  "Numero da verificare. Per ritrovare i suoi ordini precedenti e gli indirizzi salvati, chieda in cassa il codice e lo inserisca qui.";

/** «Non ho il codice»: registra un profilo provvisorio con gli stessi dati e invia l'ordine come dopo una registrazione normale. */
function ordinaSenzaCodice(tasto) {
  if (S.inviando) return;
  tasto.disabled = true; // un secondo clic non parte: l'idem dell'ordine resta uno solo
  S.ricollega = null;
  S.erroreConsegna = null;
  ridisegna();
  return invia(true);
}

async function invia(provvisorio = false) {
  if (S.inviando || blocco() !== null) return;
  S.erroreConsegna = controllaCampi();
  if (S.erroreConsegna) return aggiornaInvio();
  S.inviando = true;
  aggiornaInvio();
  try {
    const c = S.consegna;
    if (!S.riconosciuta && api.haChiave() && S.esitoIo !== "sconosciuta") {
      // con la chiave si riprova /io una volta; la registrazione resta solo per il 403
      const p = await caricaIo();
      if (p.esito === "irraggiungibile") {
        // carrello e idem restano intatti
        S.erroreConsegna = ERRORE_RETE;
        return;
      }
      if (p.esito === "sconosciuta") {
        S.erroreConsegna = p.errore ?? "Scriva nome e telefono, poi invii di nuovo l'ordine.";
        return ridisegna();
      }
    }
    if (chiediDati()) {
      // il negozio è quello del catalogo che sta guardando
      const r = await api.registra(c.nome.trim(), c.telefono.trim(), negozioDelCatalogo(), provvisorio === true, tesseraQui() ? S.codiceAmico : "");
      if (!r.ok) {
        if (r.stato === 409 && r.extra?.ricollega) {
          S.ricollega = { telefono: c.telefono.trim() };
          S.erroreConsegna = null;
          S.inviando = false;
          return ridisegna();
        }
        S.erroreConsegna = r.errore;
        return;
      }
      S.riconosciuta = true;
      S.esitoIo = "riconosciuta";
      S.io = ioConCliente(S.io, r.dati.cliente);
      impostaNegozio(r.dati.negozio);
      S.codiceAmico = "";
      if (r.dati.amico === "ok") {
        // il buono di benvenuto vale solo sulla prima spesa, cioè questo ordine: ci si ferma prima dell'invio, così il
        // cliente lo vede (già scelto, se la spesa basta) e invia di nuovo (stesso idem, carrello intatto)
        await caricaTessera();
        const benvenuto = buoniDisponibili().find((b) => b.soloPrimaSpesa === true);
        if (benvenuto) S.buonoScelto = benvenuto.id;
        S.esitoAmico = benvenuto
          ? `Codice amico valido: il buono da ${euro(TESSERA.amicoCent)} è già scelto qui sopra. Controlli e invii l'ordine.`
          : `Codice amico valido: il buono da ${euro(TESSERA.amicoCent)} vale solo su questo primo ordine, da ${euro(TESSERA.minimoBuonoCent)} di spesa. Aggiunga prodotti per usarlo, o invii l'ordine così.`;
        S.erroreConsegna = null;
        S.inviando = false;
        return ridisegna();
      }
      // codice sbagliato o numero già visto: l'ordine parte lo stesso, la riga gentile si vede nella conferma
      esitoAmicoConferma = testoAmico(r.dati.amico);
    }
    // modalità e fascia che valgono (con l'antispreco: ritiro oggi pomeriggio)
    const s = scelte();
    const [data, fascia] = s.fascia.split("|");
    if (!S.idem) {
      S.idem = nuovoIdem();
      memoria.scrivi(K.idem, S.idem);
    }
    // il buono si decide adesso, fra quelli usabili: un id vecchio non parte mai
    const buonoId = buonoInUso()?.id ?? null;
    const r = await api.ordina(corpoOrdine(S.carrello, {
      idem: S.idem, modalita: s.modalita, data, fascia, indirizzo: c.indirizzo, comune: c.comune, pagamento: c.pagamento, note: c.note,
      buonoId,
    }));
    if (r.ok) return ordineAccettato(r.dati);
    await ordineRifiutato(r, buonoId !== null);
  } finally {
    S.inviando = false;
    aggiornaInvio();
  }
}

/** Riga dell'esito del codice amico da mostrare nella conferma dell'ordine che segue la registrazione. */
let esitoAmicoConferma = null;

/** Sigla del negozio del catalogo mostrato (per registra e ricollega senza chiave). */
const negozioDelCatalogo = () => S.catalogo?.negozio?.id ?? api.negozioScelto();

function ordineAccettato(dati) {
  // solo con 200/201 si svuotano carrello e idem
  // `amico`: la riga sull'esito del codice amico della registrazione appena fatta (solo per questo ordine)
  S.ultimo = { ordine: dati.ordine, whatsapp: dati.whatsapp, ...(esitoAmicoConferma ? { amico: esitoAmicoConferma } : {}) };
  scriviJson(K.ultimo, S.ultimo);
  // il buono scelto ora è impegnato nell'ordine; l'esito del codice amico è già stato mostrato
  S.buonoScelto = null;
  S.esitoAmico = null;
  esitoAmicoConferma = null;
  S.carrello = {};
  salvaCarrello();
  S.idem = null;
  memoria.scrivi(K.idem, null);
  S.erroreConsegna = null;
  S.ordineId = dati.ordine.id;
  // notifiche e avvisami restano: un S.io senza notifiche farebbe credere spente le preferenze
  S.io = ioConOrdine(S.io, dati.ordine);
  vai("conferma");
}

/** @param {any} r @param {boolean} [conBuono] l'ordine portava un buono della tessera */
async function ordineRifiutato(r, conBuono = false) {
  if (r.stato === 409 && Array.isArray(r.extra?.cambiati)) {
    const g = await api.catalogo();
    if (g.ok) S.catalogo = g.dati;
    else {
      // senza catalogo nuovo si applicano i cambi indicati dal server
      for (const x of r.extra.cambiati) {
        const p = prodotto(x.prodottoId);
        if (p) Object.assign(p, { disponibile: x.disponibile && x.prezzoCent !== null, prezzoCent: x.prezzoCent ?? p.prezzoCent });
        else S.catalogo.prodotti = prodotti().filter((y) => y.id !== x.prodottoId);
      }
    }
    allineaCarrello("Qualcosa è cambiato mentre sceglieva: controlli il carrello");
    if (!S.avviso) S.avviso = { titolo: "Qualcosa è cambiato mentre sceglieva: controlli il carrello", righe: [] };
    S.erroreConsegna = null;
    return vai("carrello");
  }
  if (rifiutoDaRileggere(r)) {
    // fascia finita (alle 20:30 finisce anche l'antispreco) o antispreco che l'app non conosceva: si rilegge il
    // catalogo, così schede, prezzi e passo consegna (ritiro forzato con l'antispreco) sono quelli di adesso
    const g = await api.catalogo();
    if (g.ok) S.catalogo = g.dati;
    if (Array.isArray(r.extra?.fasce)) S.catalogo.fasce = r.extra.fasce;
    scegliFasciaValida();
    salvaConsegna();
    // il testo del rifiuto resta per il passo consegna anche se prima si passa dal carrello
    S.erroreConsegna = r.errore;
    if (g.ok && allineaCarrello("Qualcosa è cambiato mentre sceglieva: controlli il carrello")) return vai("carrello");
    return ridisegna();
  }
  if (conBuono && r.stato === 409) {
    // il buono non vale più (scaduto, usato al banco, scelto in un altro ordine) o la spesa è sotto il suo minimo: si
    // rileggono i buoni, la scelta si toglie, carrello e idem restano; il cliente invia di nuovo
    S.buonoScelto = null;
    await caricaTessera();
    S.erroreConsegna = `${r.errore} L'ordine non è partito: lo invii di nuovo, con un altro buono o senza.`;
    return ridisegna();
  }
  if (r.stato === 423) {
    S.catalogo.pausa = true;
    S.catalogo.pausaMessaggio = r.errore;
    S.erroreConsegna = null;
    return ridisegna();
  }
  if (r.stato === 400 && /^Richiesta non valida: (pezzi|quantità)/.test(r.errore ?? "")) {
    // un prodotto è passato da «a peso» ad «a pezzi» (o viceversa) mentre sceglieva: si rilegge il catalogo e il
    // carrello si converte; se qualcosa è cambiato lo si mostra nel carrello
    const g = await api.catalogo();
    if (g.ok) {
      S.catalogo = g.dati;
      if (allineaCarrello("Qualcosa è cambiato mentre sceglieva: controlli il carrello")) {
        S.erroreConsegna = null;
        return vai("carrello");
      }
    }
  }
  if (r.stato === 403) {
    // la chiave non vale più: si chiedono di nuovo nome e telefono, carrello e idem restano
    S.riconosciuta = false;
    S.esitoIo = "sconosciuta";
    S.erroreConsegna = r.errore;
    return ridisegna();
  }
  S.erroreConsegna = r.errore;
}

// ------------------------------------------------------------------ ricollegamento (consegna e profilo)
function moduloRicollega({ spiegazione, telefono, dopo }) {
  const stato = { telefono: telefono ?? "", codice: "", inviando: false };
  const msg = h("div", { role: "alert" });
  const tasto = h("button", { class: "bott s", type: "submit" }, "Ricolleghi il profilo");
  const modulo = h(
    "form",
    {
      class: "conferma-box",
      onsubmit: async (e) => {
        e.preventDefault();
        if (stato.inviando) return;
        if (!/^\d{6}$/.test(stato.codice.trim())) {
          msg.replaceChildren(h("p", { class: "errore" }, "Il codice ha 6 cifre: lo trova sul foglietto della cassa."));
          return;
        }
        stato.inviando = true;
        tasto.disabled = true;
        const r = await api.ricollega(stato.telefono.trim(), stato.codice.trim(), negozioDelCatalogo());
        stato.inviando = false;
        tasto.disabled = false;
        if (!r.ok) {
          msg.replaceChildren(h("p", { class: "errore" }, r.errore));
          return;
        }
        S.riconosciuta = true;
        S.esitoIo = "riconosciuta";
        S.io = { cliente: r.dati.cliente, ordini: [] };
        S.tessera = null; // tessera del profilo ritrovato
        S.buonoScelto = null;
        memoria.scrivi(K.saldoVisto, null);
        impostaNegozio(r.dati.negozio);
        // «Ho cambiato telefono» toglie al server tutte le iscrizioni alle notifiche, anche quella di questo telefono
        rinnovaNotifiche(api).then((e) => { if (e === "ok") S.iscritto = true; }).catch(() => {});
        await caricaIo();
        // con la chiave il catalogo è quello del negozio della chiave
        if (r.dati.negozio?.id && r.dati.negozio.id !== S.catalogo?.negozio?.id) await caricaCatalogo();
        dopo();
      },
    },
    h("p", null, spiegazione),
    h("label", { class: "campo" }, h("span", null, "Telefono"), h("input", { type: "tel", autocomplete: "tel", inputmode: "tel", value: stato.telefono, maxLength: 20, oninput: (e) => (stato.telefono = e.target.value) })),
    h("label", { class: "campo" }, h("span", null, "Codice a 6 cifre avuto in cassa"), h("input", { type: "text", inputmode: "numeric", autocomplete: "one-time-code", maxLength: 6, placeholder: "123456", oninput: (e) => (stato.codice = e.target.value) })),
    msg,
    tasto,
  );
  return modulo;
}

// ------------------------------------------------------------------ 5. conferma
function righeOrdine(o) {
  return o.righe.map((r) =>
    h(
      "div",
      { class: "voce" },
      h(
        "span",
        null,
        `${r.nome} · ${quantitaRigaTesto(r.qtaMilli, r.unita, r.pezzi)}`,
        r.esito === "mancante" ? [h("br"), h("span", { class: "tag manca" }, "Mancante")] : null,
        r.esito === "sostituita" ? [h("br"), h("span", { class: "tag sost" }, `Sostituito con ${r.sostitutoNome ?? "un prodotto simile"}`)] : null,
        r.esito === "pronta" && r.qtaRealeMilli !== null && r.qtaRealeMilli !== r.qtaMilli
          ? [h("br"), h("span", { class: "tag sost" }, `Pesato: ${quantitaTesto(r.qtaRealeMilli, r.unita)}`)]
          : null,
      ),
      h("span", null, `circa ${formatoPrezzo(importoCent(r.prezzoCent, r.qtaMilli))}`),
    )
  ).concat(vociConsegna(o), vociBuono(o));
}

/** Buono dell'ordine: lo sconto (già dentro il totale del server) o la riga dell'omaggio da preparare. */
function vociBuono(o) {
  const voci = [];
  if (o.scontoBuonoCent > 0) voci.push(h("div", { class: "voce consegna" }, h("span", null, "Buono della tessera"), h("span", null, `− ${formatoPrezzo(o.scontoBuonoCent)}`)));
  if (typeof o.omaggio === "string" && o.omaggio) voci.push(h("div", { class: "voce consegna" }, h("span", null, o.omaggio), h("span", null, "in regalo")));
  return voci;
}

/** Costo di consegna dell'ordine (già dentro il totale del server), solo se c'è. */
function vociConsegna(o) {
  const costo = o.costoConsegnaCent ?? 0;
  if (o.modalita !== "consegna" || !(costo > 0)) return [];
  return [h("div", { class: "voce consegna" }, h("span", null, o.comune ? `Consegna a ${o.comune}` : "Consegna"), h("span", null, formatoPrezzo(costo)))];
}

function datiOrdine(o) {
  const dato = (a, b) => h("div", { class: "dato" }, h("span", null, a), h("span", null, b));
  return [
    dato(o.modalita === "ritiro" ? "Ritiro in negozio" : "Consegna", fasciaTesto(o.data, o.fascia)),
    o.modalita === "consegna" ? dato("Indirizzo", [o.indirizzo, o.comune].filter(Boolean).join(", ")) : null,
    dato("Pagamento", o.pagamento === "pos" ? "POS" : "Contanti"),
    o.note ? dato("Note", o.note) : null,
  ];
}

function conferma() {
  if (!S.ultimo?.ordine) return inizio();
  const o = S.ultimo.ordine;
  const wa = typeof S.ultimo.whatsapp === "string" && S.ultimo.whatsapp.startsWith("https://wa.me/") ? S.ultimo.whatsapp : null;
  return h(
    "section",
    { "aria-label": "Conferma" },
    testa("Conferma", "inizio"),
    h("img", { class: "frutto sfoc", src: "img/cachi.webp", alt: "", style: "width:170px;right:-60px;top:70px;transform:rotate(14deg)" }),
    h(
      "div",
      { class: "eroe" },
      h("div", { class: "spunta lime" }, icona(SVG.spunta)),
      h("div", { class: "et" }, "Fatto"),
      h("h1", null, `Ordine n. ${o.numero} inviato`),
      h("p", null, "Il negozio lo ha già ricevuto. Lo stato si segue da qui."),
    ),
    h(
      "div",
      { class: "foglio" },
      h(
        "div",
        { class: "dentro" },
        typeof S.ultimo.amico === "string" && S.ultimo.amico ? h("p", { class: "ok-msg", role: "status" }, S.ultimo.amico) : null,
        NATIVA && memoria.leggi(K.notificheChieste) !== "1" ? riquadroNotifiche() : null,
        wa ? h("a", { class: "bott p", href: wa, target: "_blank", rel: "noopener", onclick: apriNellApp(wa) }, "Invii il riepilogo su WhatsApp") : null,
        h("a", { class: "bott s", href: "#ordine", onclick: () => { S.ordineId = o.id; } }, "Segua l'ordine"),
        h("div", { class: "conferma-box" }, h("h5", null, "Riepilogo", h("span", { style: "font:700 12.5px Figtree;color:var(--verde)" }, plurale(o.righe.length, "prodotto", "prodotti"))), righeOrdine(o)),
        h("div", { class: "totale" }, h("small", null, "Totale stimato"), h("b", null, `circa ${formatoPrezzo(o.totaleStimatoCent)}`), h("span", null, "Il totale esatto arriva dopo la pesata")),
        h("div", { class: "conferma-box" }, datiOrdine(o)),
      ),
    ),
  );
}

/**
 * Solo nell'app, una volta sola dopo il primo ordine accettato: chiede se avvisare (ordine pronto, offerte e arrivi).
 * Al sì le preferenze si salvano tutte accese; il segno «consenso da salvare» non si perde se la rete manca.
 */
function riquadroNotifiche() {
  const riquadro = h("div", { class: "conferma-box", role: "group", "aria-label": "Notifiche" });
  const chiudi = (testo) => riquadro.replaceChildren(h("p", { role: "status" }, testo));
  const sceglie = () => memoria.scrivi(K.notificheChieste, "1");
  riquadro.append(
    h("h5", null, TESTO_RIQUADRO.titolo),
    h("p", null, TESTO_RIQUADRO.testo),
    h(
      "div",
      { class: "confronta" },
      h("button", { class: "bott c", type: "button", onclick: () => { sceglie(); riquadro.remove(); } }, TESTO_RIQUADRO.annulla),
      h("button", {
        class: "bott p",
        type: "button",
        onclick: async (e) => {
          e.currentTarget.disabled = true;
          sceglie();
          const esito = await chiediNotifiche(api);
          S.esitoPush = esito;
          if (esito === "ok") {
            S.iscritto = true;
            chiudi(TESTO_RIQUADRO.fatto);
            // il segno resta se la rete non c'è: si riprova a ogni apertura
            if (await registraConsenso(api, memoria) && S.io) S.io.notifiche = { offerte: true, ordine: true, avvisami: true };
          } else if (esito === "negato") chiudi(TESTO_RIQUADRO.negato);
          else riquadro.remove(); // errore (rete, altro negozio...): l'app resta in silenzio
        },
      }, TESTO_RIQUADRO.conferma),
    ),
  );
  return riquadro;
}

/** Riprova il consenso rimasto da salvare (mai il permesso del telefono); a riuscita rilegge /io e, nel profilo, ridisegna. */
async function riprovaConsensoSalvato() {
  if (!NATIVA || !api.haChiave()) return;
  if (!(await riprovaConsenso(api, memoria))) return;
  await caricaIo();
  if (schermoCorrente() === "profilo") ridisegna();
}

// ------------------------------------------------------------------ 6. il mio ordine
const ETICHETTE = { inviato: "Ricevuto", in_preparazione: "In preparazione", pronto: "Pronto", in_consegna: "In consegna" };

function passiOrdine(o) {
  const percorso = o.modalita === "ritiro"
    ? ["inviato", "in_preparazione", "pronto", "consegnato"]
    : ["inviato", "in_preparazione", "pronto", "in_consegna", "consegnato"];
  const i = percorso.indexOf(o.stato);
  const fine = o.modalita === "ritiro" ? "Ritirato" : "Consegnato";
  return h(
    "ol",
    { class: "passi vetro", "aria-label": "Stato dell'ordine" },
    percorso.map((s, k) => {
      const ultimo = o.stato === "consegnato" && k === i;
      const cls = k < i || ultimo ? "fatto" : k === i ? "ora" : "";
      return h(
        "li",
        { class: cls, "aria-current": k === i ? "step" : null },
        h("i"),
        s === "consegnato" ? fine : ETICHETTE[s],
        cls === "ora" ? h("b", null, "Adesso") : null,
      );
    }),
  );
}

function ordineScelto() {
  const ordini = S.io?.ordini ?? [];
  return ordini.find((o) => o.id === S.ordineId) ?? ordini.find((o) => APERTI.includes(o.stato)) ?? ordini[0] ?? null;
}

function ordine() {
  const sezione = h("section", { "aria-label": "Il mio ordine" }, testa("Il mio ordine", "inizio"));
  const o = ordineScelto();
  if (!o) {
    sezione.append(h("div", { class: "foglio" }, h("div", { class: "dentro" },
      h("p", { class: "vuoto-msg" }, S.io ? "Non ha ordini in corso." : "Carico i suoi ordini…"),
      h("a", { class: "bott p", href: "#ordina" }, "Ordini ora"))));
    return sezione;
  }
  S.ordineId = o.id;
  const titolo = o.stato === "annullato" ? "Annullato"
    : o.stato === "consegnato" ? (o.modalita === "ritiro" ? "Ritirato" : "Consegnato")
    : ETICHETTE[o.stato];
  const dentro = h("div", { class: "dentro" });
  if (o.totaleFinaleCent !== null && o.totaleFinaleCent !== undefined) {
    dentro.append(h("div", { class: "totale" }, h("small", null, "Totale finale"), h("b", null, `Totale: ${formatoPrezzo(o.totaleFinaleCent)}`), h("span", null, `Stima iniziale: circa ${formatoPrezzo(o.totaleStimatoCent)}`)));
  } else {
    dentro.append(h("div", { class: "totale" }, h("small", null, "Totale stimato"), h("b", null, `circa ${formatoPrezzo(o.totaleStimatoCent)}`), h("span", null, "Il totale esatto arriva dopo la pesata")));
  }
  const mancanti = o.righe.filter((r) => r.esito === "mancante" || r.esito === "sostituita").length;
  if (mancanti > 0) {
    dentro.append(h("div", { class: "avv" }, h("i", { class: "ic" }, "!"), h("div", null, h("strong", null, mancanti === 1 ? "Un prodotto è cambiato" : `${mancanti} prodotti sono cambiati`), h("span", null, mancanti === 1 ? "Lo trova segnato qui sotto." : "Li trova segnati qui sotto."))));
  }
  dentro.append(
    h("div", { class: "conferma-box" }, h("h5", null, "Prodotti"), righeOrdine(o)),
    h("div", { class: "conferma-box" }, datiOrdine(o)),
  );
  if (o.stato === "inviato") dentro.append(zonaAnnulla(o));
  sezione.append(
    h(
      "div",
      { class: "eroe" },
      h("div", { class: "et" }, `Ordine n. ${o.numero}`),
      h("h1", null, titolo),
      h("p", null, `${o.modalita === "ritiro" ? "Ritiro in negozio" : "Consegna"} ${fasciaTesto(o.data, o.fascia)}`),
    ),
    o.stato === "annullato" ? null : passiOrdine(o),
    h("div", { class: "foglio" }, dentro),
  );
  return sezione;
}

function zonaAnnulla(o) {
  const zona = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const msg = h("div", { role: "alert" });
  const primo = () => zona.replaceChildren(h("button", { class: "bott c", onclick: secondo }, "Annulli l'ordine"), msg);
  const secondo = () =>
    zona.replaceChildren(
      h(
        "div",
        { class: "conferma-box" },
        h("p", null, `Annullare l'ordine n. ${o.numero}? Il negozio non lo preparerà.`),
        h(
          "div",
          { class: "confronta" },
          h("button", { class: "bott c", onclick: primo }, "No, lo tengo"),
          h("button", {
            class: "bott a",
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              const r = await api.annulla(o.id);
              if (r.ok) {
                S.io.ordini = S.io.ordini.map((x) => (x.id === o.id ? r.dati.ordine : x));
                return ridisegna();
              }
              primo();
              msg.replaceChildren(h("p", { class: "errore" }, r.errore));
            },
          }, "Sì, annulli"),
        ),
      ),
      msg,
    );
  primo();
  return zona;
}

async function aggiornaOrdine() {
  await caricaIo();
  if (schermoCorrente() === "ordine" && !main.querySelector(".conferma-box .confronta")) ridisegna();
}

// ------------------------------------------------------------------ 7. profilo
function profilo() {
  const sezione = h("section", { "aria-label": "Profilo" }, testa("Profilo", "inizio"));
  const dentro = h("div", { class: "dentro" });
  if (S.riconosciuta && S.io?.cliente) {
    const c = S.io.cliente;
    const dato = (a, b) => h("div", { class: "dato" }, h("span", null, a), h("span", null, b || "—"));
    dentro.append(
      h("h5", { class: "sez-t" }, "I suoi dati"),
      h("div", { class: "conferma-box" }, dato("Nome", c.nome), dato("Telefono", c.telefono), dato("Indirizzo", c.indirizzo), dato("Comune", c.comune)),
    );
    if (c.daVerificare) dentro.append(h("div", { class: "avv", role: "status" }, h("i", { class: "ic" }, "!"), h("div", null, h("span", null, AVVISO_DA_VERIFICARE))));
  } else if (!chiediDati()) {
    if (S.esitoIo === "irraggiungibile") dentro.append(h("p", { class: "errore" }, "Non riusciamo a raggiungere il suo profilo. Riprovi fra poco."));
  } else {
    dentro.append(h("p", { class: "ok-msg" }, "Non ha ancora un profilo su questo telefono: si crea da solo con il primo ordine."));
  }
  conPrivacy(dentro);
  dentro.append(
    h("h5", { class: "sez-t" }, "Ho cambiato telefono"),
    moduloRicollega({
      spiegazione: "Ha già ordinato da un altro telefono? Chieda in cassa il codice a 6 cifre e lo scriva qui con il suo numero.",
      telefono: S.riconosciuta && S.io?.cliente?.daVerificare ? S.io.cliente.telefono ?? "" : "",
      dopo: () => {
        ridisegna();
      },
    }),
    ...(mostraInterruttori(NATIVA, S.riconosciuta) ? [h("h5", { class: "sez-t" }, "Notifiche"), sezioneNotifiche()] : []),
    h("h5", { class: "sez-t" }, "Lettura"),
    levaSemplice(),
  );
  if (mostraInterruttori(NATIVA, S.riconosciuta)) riprovaConsensoSalvato();
  if (S.riconosciuta) dentro.append(h("h5", { class: "sez-t" }, "Il mio profilo"), zonaElimina());
  sezione.append(h("div", { class: "foglio" }, dentro));
  return sezione;
}

/**
 * Tre interruttori (app e profilo riconosciuto): ogni cambio manda solo la scelta toccata (il server tiene le altre). Se
 * /io non portava le preferenze si leggono prima di disegnarli: mai interruttori su valori inventati.
 */
function sezioneNotifiche() {
  const note = preferenzeDaIo(S.io);
  if (note) return interruttoriNotifiche(note);
  const posto = h("div", null, h("p", { class: "vuoto-msg" }, "Carico le sue notifiche…"));
  preferenzeAttuali(S.io, api).then((a) => {
    if (!a.ok) return posto.replaceChildren(h("p", { class: "errore" }, a.errore));
    if (S.io) S.io.notifiche = a.preferenze;
    posto.replaceChildren(interruttoriNotifiche(a.preferenze));
  });
  return posto;
}

/** @param {{ offerte: boolean; ordine: boolean; avvisami: boolean }} iniziali */
function interruttoriNotifiche(iniziali) {
  let p = iniziali;
  const msg = h("div", { role: "alert" });
  const righe = interruttori(p).map((v) => {
    const leva = h("span", { class: `leva${v.acceso ? "" : " no"}` });
    const tasto = h(
      "button",
      {
        class: "leva-r conferma-box",
        style: "flex-direction:row",
        role: "switch",
        "aria-checked": v.acceso ? "true" : "false",
        onclick: async () => {
          const ora = tasto.getAttribute("aria-checked") !== "true";
          const metti = (x) => {
            tasto.setAttribute("aria-checked", x ? "true" : "false");
            leva.classList.toggle("no", !x);
          };
          msg.replaceChildren();
          tasto.disabled = true;
          try {
            if (ora && !S.iscritto) {
              const esito = await chiediNotifiche(api);
              S.esitoPush = esito;
              if (esito === "ok") S.iscritto = true;
              else {
                msg.replaceChildren(h("p", { class: "errore" }, esito === "negato" ? TESTO_BLOCCATE : ERRORE_GENERICO));
                return; // l'interruttore resta spento
              }
            }
            const nuove = cambiaPreferenza(p, v.chiave, ora);
            metti(ora);
            // il segno si toglie all'inizio del salvataggio: un tentativo lento non può sovrascrivere questa scelta
            memoria.scrivi(K.consenso, null);
            const r = await api.salvaPreferenze({ [v.chiave]: ora });
            if (!r.ok) {
              metti(!ora);
              msg.replaceChildren(h("p", { class: "errore" }, r.errore));
              return;
            }
            p = r.dati?.preferenze ?? nuove;
            if (S.io) S.io.notifiche = p;
          } finally {
            tasto.disabled = false;
          }
        },
      },
      h("span", null, v.testo),
      leva,
    );
    return tasto;
  });
  return h("div", { style: "display:flex;flex-direction:column;gap:8px" }, righe, msg);
}

function levaSemplice() {
  const si = document.body.classList.contains("semplice");
  const leva = h("span", { class: `leva${si ? "" : " no"}` });
  return h(
    "button",
    {
      class: "leva-r conferma-box",
      style: "flex-direction:row",
      role: "switch",
      "aria-checked": si ? "true" : "false",
      onclick: (e) => {
        const ora = !document.body.classList.contains("semplice");
        document.body.classList.toggle("semplice", ora);
        memoria.scrivi(K.semplice, ora ? "1" : null);
        e.currentTarget.setAttribute("aria-checked", ora ? "true" : "false");
        leva.classList.toggle("no", !ora);
      },
    },
    h("span", null, "Modalità semplice: caratteri più grandi, niente effetti"),
    leva,
  );
}

function zonaElimina() {
  const zona = h("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const msg = h("div", { role: "alert" });
  const primo = () => zona.replaceChildren(h("button", { class: "bott c", onclick: secondo }, "Elimini il mio profilo"), msg);
  const secondo = () =>
    zona.replaceChildren(
      h(
        "div",
        { class: "conferma-box" },
        h("p", null, "Il suo nome resta sugli ordini già fatti; telefono, indirizzo e note vengono cancellati. Non si può tornare indietro."),
        h(
          "div",
          { class: "confronta" },
          h("button", { class: "bott c", onclick: primo }, "No, lo tengo"),
          h("button", {
            class: "bott a",
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              const r = await api.elimina();
              if (!r.ok) {
                primo();
                msg.replaceChildren(h("p", { class: "errore" }, r.errore));
                return;
              }
              S.riconosciuta = false;
              S.esitoIo = null;
              S.io = null;
              S.tessera = null;
              S.buonoScelto = null;
              memoria.scrivi(K.saldoVisto, null);
              S.consegna.nome = "";
              S.consegna.telefono = "";
              S.consegna.indirizzo = "";
              salvaConsegna();
              S.ultimo = null;
              scriviJson(K.ultimo, null);
              ridisegna();
            },
          }, "Sì, elimini"),
        ),
      ),
      msg,
    );
  primo();
  return zona;
}

// ------------------------------------------------------------------ 8. negozio
/**
 * GET /negozio, una richiesta alla volta. Se risponde con un errore restano i dati di prima (se ci sono). Si ridisegna solo
 * se qualcosa è cambiato: così una riapertura non cancella ciò che il cliente sta scrivendo e le foto non lampeggiano.
 */
let sezioneInCorso = null;
function caricaSezione() {
  if (!sezioneInCorso) sezioneInCorso = chiediSezione().finally(() => (sezioneInCorso = null));
  return sezioneInCorso;
}
async function chiediSezione() {
  const prima = JSON.stringify([S.sezione, S.erroreSezione]);
  S.erroreSezione = null;
  const r = await api.negozio();
  if (r.ok) S.sezione = r.dati;
  else if (!S.sezione) S.erroreSezione = r.errore;
  if (schermoCorrente() === "negozio" && JSON.stringify([S.sezione, S.erroreSezione]) !== prima) ridisegna();
}

const FOTO_SERVER = /^https?:\/\/[^\s]+$/i;
/** Foto del banco con indirizzo e misure valide; la proporzione è quella della foto, così i cartellini restano al loro posto. */
function fotoDelBanco() {
  const b = S.sezione?.banco;
  if (!Array.isArray(b)) return [];
  return b
    .filter((f) => f && typeof f.url === "string" && FOTO_SERVER.test(f.url))
    .map((f) => ({ ...f, larghezza: f.larghezza > 0 ? f.larghezza : 4, altezza: f.altezza > 0 ? f.altezza : 3 }));
}
/** Storie con una foto valida, dalla più nuova. */
const storieValide = (categoria) => storieDi(S.sezione?.storie, categoria).filter((s) => typeof s?.url === "string" && FOTO_SERVER.test(s.url));

const IMMAGINE_LAB = "img/prodotti/insalata-mista-pronta.webp";
const IMMAGINE_RICETTE = "img/prodotti/minestrone-pulito-e-tagliato.webp";

function schermoNegozio() {
  const foto = fotoDelBanco();
  const indice = Math.min(S.bancoIndice, Math.max(0, foto.length - 1));
  const contatore = foto.length
    ? h("span", { class: "pill vetro banco-n", "aria-live": "polite" }, `Banco ${indice + 1} di ${foto.length}`)
    : null;
  let corpo;
  if (S.sezione) corpo = [riquadroContatti(), foto.length ? bancoInFoto(foto, indice, contatore) : null, riquadroRichiesta()];
  else if (S.erroreSezione) {
    corpo = h(
      "div",
      { class: "neg-stato" },
      h("p", { class: "errore", role: "alert" }, S.erroreSezione),
      h("button", { class: "bott p", onclick: () => { S.erroreSezione = null; ridisegna(); caricaSezione(); } }, "Riprovi"),
    );
  } else corpo = h("p", { class: "neg-stato carica" }, "Carico il negozio…");
  return h(
    "section",
    { class: "negozio", "aria-label": "Negozio" },
    testa("Negozio", "inizio", contatore),
    cerchiNegozio(),
    corpo,
    barraCarrello(),
  );
}

/**
 * Riga dei cerchi: il titolare apre il saluto e poi le sue storie; il laboratorio le sue storie e poi la scheda fissa;
 * Ricette, Di stagione e Da dove viene aprono i loro elenchi.
 */
function cerchiNegozio() {
  const n = S.sezione?.negozio ?? S.negozio;
  const v = voltoNegozio(n);
  const titolare = storieValide("raffaele");
  const lab = storieValide("laboratorio");
  const cerchio = (testo, src, { vivo = false, logo = false, bianco = false } = {}, azione) =>
    h(
      "button",
      { class: `cerchio-s${vivo ? " vivo" : ""}`, type: "button", onclick: azione, "aria-label": vivo ? `${testo}: storie di oggi` : testo },
      h("span", { class: `anello${logo ? " logo" : ""}${bianco ? " bianco" : ""}`, "aria-hidden": "true" }, h("img", { src, alt: "", decoding: "async" })),
      h("span", { class: "nome-c" }, testo),
    );
  const nomeTitolare = typeof n?.titolareNome === "string" && n.titolareNome ? n.titolareNome : "Il negozio";
  return h(
    "div",
    { class: "cerchi" },
    cerchio(nomeTitolare, v.src, { vivo: titolare.length > 0, logo: v.tipo === "logo" },
      () => apriSaluto(titolare, nomeTitolare, v)),
    cerchio("Laboratorio", lab[0]?.url ?? IMMAGINE_LAB, { vivo: lab.length > 0, bianco: lab.length === 0 },
      () => (lab.length ? apriStorie(lab, "Laboratorio", { tipo: "foto", src: lab[0].url }, apriLaboratorio) : apriLaboratorio())),
    cerchio("Ricette", IMMAGINE_RICETTE, { bianco: true }, () => apriRicette()),
    cerchio("Di stagione", "img/zucca.webp", { bianco: true }, () => apriStagione()),
    cerchio("Da dove viene", "img/melagrana.webp", { bianco: true }, () => apriProvenienza()),
  );
}

/** Nell'app i collegamenti esterni passano da apriFuori; nel sito il telefono resta nella stessa scheda, il resto in una nuova. */
function tastoFuori(url, testo, cls, svg) {
  const esterno = /^https?:/i.test(url);
  return h("a", {
    class: `t-cont ${cls}`,
    href: url,
    target: esterno ? "_blank" : null,
    rel: esterno ? "noopener noreferrer" : null,
    onclick: apriNellApp(url),
  }, icona(svg), testo);
}

function riquadroContatti() {
  const n = S.sezione?.negozio ?? S.negozio;
  if (!n) return null;
  const a = S.sezione?.apertura;
  const l = linkContatti(n);
  const tasti = [
    l.chiama ? tastoFuori(l.chiama, "Chiama", "chiama", SVG.telefono) : null,
    l.whatsapp ? tastoFuori(l.whatsapp, "WhatsApp", "wa", SVG.chat) : null,
    l.mappe ? tastoFuori(l.mappe, "Indicazioni", "mappe", SVG.mappa) : null,
  ].filter(Boolean);
  return h(
    "div",
    { class: "contatti vetro" },
    h("h3", null, n.nome),
    n.indirizzo ? h("p", { class: "indirizzo" }, n.indirizzo) : null,
    a && typeof a.testo === "string" && a.testo
      ? h("p", { class: `apertura${a.aperto ? " aperto" : ""}` }, h("i", { "aria-hidden": "true" }), a.testo)
      : null,
    tasti.length ? h("div", { class: "tasti-cont" }, tasti) : null,
  );
}

/** Testo del fumetto e del pallino: prezzo con l'unità, o «Finito» se il prodotto è finito per oggi. */
function contenutoFumetto(c) {
  const u = UNITA_PREZZO[prodotto(c.prodottoId)?.unita] ?? "";
  return [
    h("span", { class: "fum-testo" },
      c.finito ? h("b", { class: "fum-finito" }, "Finito per oggi") : h("b", null, `${c.prezzoTesto} €`, u ? h("small", null, ` ${u}`) : null),
      h("span", { class: "fum-nome" }, c.nome)),
    c.finito ? null : h("i", { class: "fum-piu", "aria-hidden": "true" }, "+"),
  ];
}

/**
 * Fumetto sopra (o sotto, vicino al bordo alto) il punto (cx, cy) di `dentro`, largo `W`; toccandolo si apre la scheda.
 * Resta dentro i bordi e la freccia resta sul pallino (posaFumetto).
 */
function mostraFumetto(dentro, c, cx, cy, W, pallino) {
  const f = h("button", {
    class: `fumetto${cy < 110 ? " sotto" : ""}${c.finito ? " finito" : ""}`,
    type: "button",
    style: `left:${cx}px;top:${cy}px`,
    "aria-label": c.finito ? `${c.nome}: finito per oggi. Apri la scheda` : `${c.nome}, ${c.prezzoTesto} euro. Apri la scheda`,
    onclick: (e) => {
      e.stopPropagation();
      const p = prodotto(c.prodottoId);
      if (p) apriSchedaBanco(p, pallino);
    },
  }, contenutoFumetto(c));
  f.addEventListener("pointerdown", (e) => e.stopPropagation());
  dentro.append(f);
  const pos = posaFumetto(cx, f.offsetWidth, W);
  f.style.setProperty("--sposta", `${pos.sposta}px`);
  f.style.setProperty("--freccia", `${pos.freccia}px`);
  return f;
}

function pallinoDi(c, i, scegli) {
  return h("button", {
    class: `pallino${c.finito ? " finito" : ""}`,
    type: "button",
    style: `left:${c.x}%;top:${c.y}%;animation-delay:${(0.1 + i * 0.05).toFixed(2)}s`,
    "data-id": c.prodottoId,
    "aria-label": c.finito ? `${c.nome}: finito per oggi` : `${c.nome}, ${c.prezzoTesto} euro`,
    onclick: (e) => { e.stopPropagation(); scegli(); },
  }, h("i"));
}

/** Ante valide di una foto intera (indirizzo e misure), nell'ordine dell'anta. */
function anteDi(f) {
  return (Array.isArray(f.ante) ? f.ante : [])
    .filter((a) => a && typeof a.url === "string" && FOTO_SERVER.test(a.url))
    .map((a) => ({ ...a, larghezza: a.larghezza > 0 ? a.larghezza : 3, altezza: a.altezza > 0 ? a.altezza : 4 }))
    .sort((x, y) => (x.posizione ?? 0) - (y.posizione ?? 0));
}

/**
 * Il banco in foto. Una foto con le ante (decisione del 15/12/2026) resta pulita, senza pallini: toccandola si apre a tutto
 * schermo l'anta toccata, coi pallini, e si scorre fra le ante. Una foto senza ante ha i pallini sopra (fumetto al tocco)
 * e si apre grande com'è.
 */
function bancoInFoto(foto, indice, contatore) {
  // per ogni foto: i cartellini visibili, le ante, l'elemento della foto e il fumetto aperto
  const viste = foto.map((f) => ({ f, ante: anteDi(f), cart: cartelliniVisibili(f.cartellini, prodotti()), el: null, aperto: -1, fumetto: null }));
  const scegli = (v, k) => {
    v.fumetto?.remove();
    v.fumetto = null;
    v.aperto = k;
    v.el.classList.toggle("aperta", k >= 0);
    v.el.querySelectorAll(".pallino").forEach((b, j) => b.classList.toggle("scelto", j === k));
    if (k < 0) return;
    const c = v.cart[k];
    const W = v.el.clientWidth, H = v.el.clientHeight;
    v.fumetto = mostraFumetto(v.el, c, (W * c.x) / 100, (H * c.y) / 100, W, v.el.querySelectorAll(".pallino")[k]);
  };
  const scorri = h(
    "div",
    { class: "banco-scorri", tabindex: "0", "aria-label": "Il banco in foto: scorra di lato per le altre foto" },
    viste.map((v, i) => {
      const conAnte = v.ante.length > 0;
      v.el = h(
        "div",
        {
          class: `banco-foto${conAnte ? " con-ante" : ""}`,
          style: `aspect-ratio:${v.f.larghezza} / ${v.f.altezza}`,
          role: "group",
          "aria-label": conAnte
            ? `Banco ${i + 1} di ${foto.length}: tocchi un'anta per vederla da vicino coi prezzi`
            : `Banco ${i + 1} di ${foto.length}: tocchi la foto per vederla grande`,
          onclick: (e) => {
            if (v.aperto >= 0) return scegli(v, -1);
            const r = v.el.getBoundingClientRect();
            const px = (e.clientX - r.left) / Math.max(1, r.width);
            if (conAnte) apriBancoGrande(v.ante, anteToccata(px, v.ante.length), 0.5);
            else apriBancoGrande([v.f], 0, px);
          },
        },
        h("img", { src: v.f.url, alt: "", width: v.f.larghezza, height: v.f.altezza, loading: i === 0 ? null : "lazy", decoding: "async" }),
        h("span", { class: "lente-banco", "aria-hidden": "true" }, icona(SVG.lente), conAnte ? "Tocchi un'anta" : "Ingrandisci"),
        conAnte ? null : v.cart.map((c, k) => pallinoDi(c, k, () => scegli(v, v.aperto === k ? -1 : k))),
      );
      return v.el;
    }),
  );
  if (foto.length > 1) {
    let attesa = 0;
    scorri.addEventListener("scroll", () => {
      cancelAnimationFrame(attesa);
      attesa = requestAnimationFrame(() => {
        const i = Math.min(foto.length - 1, Math.max(0, Math.round(scorri.scrollLeft / Math.max(1, scorri.clientWidth))));
        if (i === S.bancoIndice) return;
        viste.forEach((v) => v.aperto >= 0 && scegli(v, -1));
        S.bancoIndice = i;
        if (contatore) contatore.textContent = `Banco ${i + 1} di ${foto.length}`;
        punti.querySelectorAll("i").forEach((x, k) => x.classList.toggle("on", k === i));
      });
    }, { passive: true });
    // dopo un ridisegno lo scorrimento torna alla foto che si stava guardando
    if (indice > 0) requestAnimationFrame(() => { scorri.scrollLeft = indice * scorri.clientWidth; });
  }
  const punti = h("div", { class: "punti-banco", "aria-hidden": "true" }, foto.length > 1 ? foto.map((_, k) => h("i", { class: k === indice ? "on" : null })) : null);
  return h("div", { class: "banco" }, scorri, punti);
}

/**
 * Foto del banco a tutto schermo. Con una foto sola (senza ante) si apre già ingrandita a riempire l'altezza, centrata
 * dove si è toccato. Con le ante si apre l'anta `inizio` intera e un dito scorre fra le ante; ingrandita, un dito la
 * sposta. Due dita ingrandiscono (fino a 5), il doppio tocco ingrandisce lì o torna indietro. I pallini e il fumetto
 * restano della stessa misura. Si chiude con la X o con Esc; la scheda del prodotto si apre sopra.
 * @param {any[]} elenco foto da mostrare (una foto intera, o le ante) @param {number} inizio @param {number} px
 */
function apriBancoGrande(elenco, inizio, px) {
  document.querySelector(".banco-grande")?.remove();
  const W0 = () => window.innerWidth, H0 = () => window.innerHeight;
  const ante = elenco.length > 1 || elenco[0]?.posizione > 4;
  // vista di partenza: l'anta intera (ingrandimento 1); la foto sola riempie l'altezza come prima
  const partenza = (f, x) => {
    const v = vistaIniziale(W0(), H0(), f.larghezza / f.altezza, x);
    return ante ? { base: v.base, z: zoomVerso(v.z, 1, W0() / 2, H0() / 2, v.base, W0(), H0()) } : v;
  };
  const pannelli = elenco.map((f, i) => {
    const cart = cartelliniVisibili(f.cartellini, prodotti());
    const tela = h("div", { class: "tela-banco" }, h("img", { src: f.url, alt: "", decoding: "async", draggable: "false", loading: Math.abs(i - inizio) > 1 ? "lazy" : null }));
    const p = { f, cart, tela, pallini: [], ...partenza(f, i === inizio ? px : 0.5) };
    p.k0 = p.z.k;
    p.pallini = cart.map((c, k) => pallinoDi(c, k, () => scegli(aperto === k ? -1 : k)));
    p.pallini.forEach((b) => b.addEventListener("pointerdown", (e) => e.stopPropagation()));
    tela.append(...p.pallini);
    return p;
  });
  let att = Math.min(Math.max(0, inizio), pannelli.length - 1);
  let aperto = -1, fumetto = null, trascina = 0;
  const striscia = h("div", { class: "striscia-ante" }, pannelli.map((p) => h("div", { class: "anta-grande" }, p.tela)));
  const numero = ante ? h("span", { class: "numero-anta", "aria-live": "polite" }) : null;
  const puntini = ante && pannelli.length > 1 ? h("div", { class: "punti-ante", "aria-hidden": "true" }, pannelli.map(() => h("i"))) : null;
  const conPallini = pannelli.some((p) => p.cart.length);
  const aiuto = h("div", { class: "aiuto-banco" },
    ante && pannelli.length > 1 ? (conPallini ? "Scorra per le altre ante · tocchi un pallino" : "Scorra per le altre ante")
      : conPallini ? "Due dita per ingrandire · tocchi un pallino" : "Due dita per ingrandire");
  const vista = h("div", { class: "banco-grande", role: "dialog", "aria-modal": "true", "aria-label": ante ? "Le ante del banco a tutto schermo" : "Il banco a tutto schermo" },
    striscia,
    numero,
    h("button", { class: "chiudi-grande", type: "button", "aria-label": "Chiudi", onclick: () => chiudi() }, "×"),
    puntini,
    aiuto);
  const qui = () => pannelli[att];
  const posaFumettoGrande = () => {
    fumetto?.remove();
    fumetto = null;
    if (aperto < 0) return;
    const p = qui(), c = p.cart[aperto];
    fumetto = mostraFumetto(vista, c, p.z.x + (p.base.w * p.z.k * c.x) / 100, p.z.y + (p.base.h * p.z.k * c.y) / 100, W0(), p.pallini[aperto]);
  };
  const scegli = (k) => {
    aperto = k;
    vista.classList.toggle("aperta", k >= 0);
    qui().pallini.forEach((b, j) => b.classList.toggle("scelto", j === k));
    posaFumettoGrande();
  };
  let attesaFumetto = 0;
  const applica = (p, anim) => {
    p.tela.style.width = `${p.base.w}px`;
    p.tela.style.height = `${p.base.h}px`;
    p.tela.style.transition = anim ? "transform .3s cubic-bezier(.2,.8,.2,1)" : "none";
    p.tela.style.transform = `translate(${p.z.x}px,${p.z.y}px) scale(${p.z.k})`;
    p.tela.style.setProperty("--k", (1 / p.z.k).toFixed(4));
    if (fumetto && p === qui()) {
      clearTimeout(attesaFumetto);
      attesaFumetto = setTimeout(posaFumettoGrande, anim ? 300 : 0);
    }
  };
  const vai = (i, anim, spinta = 0) => {
    if (i !== att && aperto >= 0) scegli(-1);
    att = Math.min(Math.max(0, i), pannelli.length - 1);
    striscia.style.transition = anim ? "transform .35s cubic-bezier(.2,.8,.2,1)" : "none";
    striscia.style.transform = `translateX(${-att * W0() + spinta}px)`;
    if (numero) numero.textContent = `Anta ${att + 1} di ${pannelli.length}`;
    puntini?.querySelectorAll("i").forEach((x, k) => x.classList.toggle("on", k === att));
  };
  const dita = new Map();
  let prima = null, mosso = false, ultimoTocco = 0;
  const stato = () => {
    const v = [...dita.values()];
    if (!v.length) return null;
    return {
      n: v.length,
      cx: v.reduce((s, p) => s + p.x, 0) / v.length,
      cy: v.reduce((s, p) => s + p.y, 0) / v.length,
      d: v.length > 1 ? Math.hypot(v[0].x - v[1].x, v[0].y - v[1].y) : 0,
    };
  };
  // un dito scorre fra le ante solo se l'anta è intera; ingrandita (o la foto sola) la sposta
  const scorreAnte = () => pannelli.length > 1 && qui().z.k <= qui().k0 * 1.02;
  vista.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".chiudi-grande")) return;
    vista.setPointerCapture(e.pointerId);
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
    mosso = false;
    prima = stato();
  });
  vista.addEventListener("pointermove", (e) => {
    if (!dita.has(e.pointerId)) return;
    dita.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = stato();
    if (!prima || !s || s.n !== prima.n) { prima = s; return; }
    if (Math.hypot(s.cx - prima.cx, s.cy - prima.cy) > 4 || Math.abs(s.d - prima.d) > 4) mosso = true;
    const p = qui();
    if (s.n === 1 && (trascina || scorreAnte())) {
      trascina += s.cx - prima.cx;
      const bordo = (att === 0 && trascina > 0) || (att === pannelli.length - 1 && trascina < 0);
      vai(att, false, bordo ? trascina / 3 : trascina);
    } else {
      if (trascina) { trascina = 0; vai(att, true); }
      const spostata = { k: p.z.k, x: p.z.x + s.cx - prima.cx, y: p.z.y + s.cy - prima.cy };
      p.z = zoomVerso(spostata, s.n === 2 && prima.d > 0 ? p.z.k * (s.d / prima.d) : p.z.k, s.cx, s.cy, p.base, W0(), H0());
      applica(p, false);
    }
    prima = s;
  });
  const fine = (e) => {
    if (!dita.has(e.pointerId)) return;
    dita.delete(e.pointerId);
    prima = stato();
    if (dita.size) return;
    if (trascina) {
      const passa = Math.abs(trascina) > W0() * 0.18 ? (trascina < 0 ? 1 : -1) : 0;
      trascina = 0;
      vai(att + passa, true);
      return;
    }
    if (mosso) return;
    if (aperto >= 0) return scegli(-1); // tocco fuori: si chiude il fumetto
    const ora = Date.now();
    if (ora - ultimoTocco < 320) { // doppio tocco
      const p = qui();
      p.z = zoomVerso(p.z, p.z.k > p.k0 * 1.2 ? p.k0 : p.z.k * 2.2, e.clientX, e.clientY, p.base, W0(), H0());
      applica(p, true);
      ultimoTocco = 0;
    } else ultimoTocco = ora;
  };
  vista.addEventListener("pointerup", fine);
  vista.addEventListener("pointercancel", fine);
  vista.addEventListener("wheel", (e) => {
    e.preventDefault();
    const p = qui();
    p.z = zoomVerso(p.z, p.z.k * (e.deltaY < 0 ? 1.15 : 0.87), e.clientX, e.clientY, p.base, W0(), H0());
    applica(p, false);
  }, { passive: false });
  const ridimensiona = () => {
    for (const p of pannelli) {
      Object.assign(p, partenza(p.f, 0.5));
      p.k0 = p.z.k;
      applica(p, false);
    }
    vai(att, false);
  };
  const tastiGrande = (e) => {
    if (sovra.childElementCount) return;
    if (e.key === "Escape") chiudi();
    else if (e.key === "ArrowRight" && pannelli.length > 1) vai(att + 1, true);
    else if (e.key === "ArrowLeft" && pannelli.length > 1) vai(att - 1, true);
  };
  const chiudi = () => {
    clearTimeout(attesaFumetto);
    window.removeEventListener("resize", ridimensiona);
    document.removeEventListener("keydown", tastiGrande, true);
    vista.remove();
  };
  // la vista si muove solo con le dita: se il browser la scorre (fuoco su un pallino fuori schermo), torna a zero
  vista.addEventListener("scroll", () => { vista.scrollTop = 0; vista.scrollLeft = 0; });
  window.addEventListener("resize", ridimensiona);
  document.addEventListener("keydown", tastiGrande, true); // prima di chiudiFoglio: Esc chiude la scheda, non anche la vista
  document.body.append(vista);
  pannelli.forEach((p) => applica(p, false));
  vai(att, false);
  setTimeout(() => aiuto.classList.add("via"), 3200);
  vista.querySelector(".chiudi-grande").focus({ preventScroll: true });
}

/** Scheda in basso del prodotto toccato sul banco: stesse regole di Ordina per «Aggiungi», «Finito per oggi» e «Avvisami». */
function apriSchedaBanco(p, cartellino) {
  chiudiFoglio();
  cartellino?.classList.add("scelto");
  pulisciSovra = () => cartellino?.classList.remove("scelto");
  const foglio = h("div", { class: "foglio scheda-banco", role: "dialog", "aria-modal": "true", "aria-labelledby": "titolo-banco" });
  const velo = h("div", { class: "velo", onclick: (e) => e.target === velo && chiudiFoglio() }, foglio);
  const disegnaScheda = (nota) => {
    const attivo = document.activeElement;
    const tornaA = attivo && foglio.contains(attivo) ? attivo.getAttribute("data-fuoco") : null;
    // replaceChildren scriverebbe «null» al posto delle parti assenti (es. la conservazione)
    foglio.replaceChildren(...contenutoSchedaBanco(p, nota, disegnaScheda).filter(Boolean));
    (tornaA ? foglio.querySelector(`[data-fuoco="${tornaA}"]`) : null)?.focus({ preventScroll: true });
  };
  disegnaScheda(null);
  sovra.replaceChildren(velo);
  (foglio.querySelector("[data-fuoco]") ?? foglio.querySelector(".chiudi-sb"))?.focus({ preventScroll: true });
}

function contenutoSchedaBanco(p, nota, ridisegnaScheda) {
  const voce = S.carrello[p.id];
  const finito = eFinito(p);
  const pieno = prezzoBarrato(p);
  const et = etichettaScheda(p);
  const tocca = (direzione) => {
    S.carrello = cambia(S.carrello, p, direzione);
    salvaCarrello();
    aggiornaBarra();
    ridisegnaScheda(null);
  };
  let comandi;
  if (finito) {
    const conAvvisami = mostraAvvisami(NATIVA, S.riconosciuta, p);
    const attivo = conAvvisami && avvisoAttivo(S.io, p.id);
    const testoNota = nota || (attivo ? notaPush(S.esitoPush, S.iscritto) : null);
    comandi = [
      h("p", { class: "finito-sb" }, "Finito per oggi"),
      conAvvisami
        ? h("button", {
          class: `bott ${attivo ? "p" : "s"}`,
          type: "button",
          "data-fuoco": "avvisami",
          "aria-pressed": attivo ? "true" : "false",
          onclick: (e) => toccaAvvisami(p, e.currentTarget, ridisegnaScheda),
        }, attivo ? "Avviso attivo" : "Avvisami")
        : null,
      testoNota ? h("small", { class: "avv-nota", role: "status" }, testoNota) : null,
    ];
  } else if (voce) {
    comandi = [
      h(
        "div",
        { class: "contatore grande" },
        h("button", { "aria-label": `Tolga ${p.nome}`, "data-fuoco": "meno", onclick: () => tocca(-1) }, "−"),
        h("span", { "aria-live": "polite" }, quantitaVoce(voce, p)),
        h("button", { class: "p", "aria-label": `Aggiunga ${p.nome}`, "data-fuoco": "piu", onclick: () => tocca(1) }, "+"),
      ),
      h("a", { class: "bott c", href: "#carrello" }, "Vedi il carrello"),
    ];
  } else {
    comandi = [h("button", { class: "bott s", type: "button", "data-fuoco": "piu", onclick: () => tocca(1) }, "Aggiungi")];
  }
  return [
    h("div", { class: "maniglia" }),
    h("button", { class: "chiudi-sb", type: "button", "aria-label": "Chiuda", onclick: () => chiudiFoglio() }, "×"),
    h(
      "div",
      { class: `sb-su${finito ? " finito" : ""}` },
      foto(p, "sb-foto"),
      h(
        "div",
        { class: "sb-testo" },
        et && et !== "Arrivato oggi" ? h("span", { class: `et-off ${ET_CLASSE[et]}` }, et) : null,
        h("h3", { id: "titolo-banco" }, p.nome),
        p.arrivatoOggi ? h("span", { class: "sb-riga" }, "Arrivato oggi") : null,
        typeof p.provenienza === "string" && p.provenienza.trim() ? h("span", { class: "sb-riga" }, `Provenienza: ${p.provenienza.trim()}`) : null,
      ),
      h(
        "div",
        { class: "sb-prezzo" },
        h("b", null, formatoPrezzo(p.prezzoCent)),
        pieno !== null ? h("s", null, h("span", { class: "nascosto" }, "invece di "), formatoPrezzo(pieno)) : null,
        h("small", null, aPezzi(p) ? `${UNITA_PREZZO[p.unita]} · circa ${kgCirca(p.pesoMedioG)} kg l'uno` : (UNITA_PREZZO[p.unita] ?? "")),
      ),
    ),
    conservazioneDi(STAGIONI, p.id) ? h("p", { class: "sb-conserva" }, h("b", null, "Conservazione: "), conservazioneDi(STAGIONI, p.id)) : null,
    h("div", { class: "sb-comandi" }, comandi),
  ];
}

const DURATA_STORIA = 6000;
/** Al massimo tanto si aspetta la foto di una storia prima di far partire il tempo. */
const ATTESA_FOTO_STORIA = 8000;
const ORA_ROMA = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });
/** "oggi alle 09:30" o "ieri alle 18:00" (le storie durano 24 ore). */
function quandoStoria(creata) {
  const d = new Date(creata);
  if (Number.isNaN(d.getTime())) return "";
  return `${dataRoma(d) === dataRoma(new Date()) ? "oggi" : "ieri"} alle ${ORA_ROMA.format(d)}`;
}

/**
 * Storie a tutto schermo: tocco a destra avanti, a sinistra indietro, una storia ogni 6 secondi, barre in alto.
 * La chiusura è sempre visibile; Esc (chiudiFoglio) la chiude e spegne il tempo. `allaFine` si apre solo quando le storie
 * finiscono da sole (dopo l'ultima), mai chiudendole con × o Esc.
 */
function apriStorie(storie, titolo, volto, allaFine) {
  chiudiFoglio();
  if (storie.length === 0) return;
  let i = 0;
  let tempo = null;
  const barre = h("div", { class: "barre-st", "aria-hidden": "true" }, storie.map(() => h("span", null, h("i"))));
  const scena = h("div", { class: "scena-st" });
  const quando = h("small", null);
  const avanti = () => {
    if (i < storie.length - 1) return mostra(i + 1);
    chiudiFoglio();
    allaFine?.();
  };
  const indietro = () => mostra(Math.max(0, i - 1));
  const chiudi = h("button", { class: "chiudi-st", type: "button", "aria-label": "Chiuda le storie", onclick: () => chiudiFoglio() }, "×");
  const vista = h(
    "div",
    { class: "storie", role: "dialog", "aria-modal": "true", "aria-label": `Storie: ${titolo}` },
    h("div", { class: "quadro-st" }, scena,
    h("button", { class: "zona-st sx", type: "button", "aria-label": "Storia precedente", onclick: indietro }),
    h("button", { class: "zona-st dx", type: "button", "aria-label": "Storia successiva", onclick: avanti }),
    h(
      "div",
      { class: "cima-st" },
      barre,
      h(
        "div",
        { class: "chi-st" },
        h("span", { class: `faccia${volto?.tipo === "logo" ? " logo" : ""}`, "aria-hidden": "true" }, h("img", { src: volto?.src ?? "img/logo.png", alt: "" })),
        h("div", null, h("b", null, titolo), quando),
        chiudi,
      ),
    )),
  );
  function mostra(k) {
    i = k;
    clearTimeout(tempo);
    const s = storie[i];
    barre.querySelectorAll("span").forEach((b, j) => {
      b.className = j < i ? "vista" : j === i ? "ora" : "";
    });
    // l'animazione della barra riparte anche tornando alla stessa storia
    const ora = barre.children[i]?.firstElementChild;
    if (ora instanceof HTMLElement) {
      ora.style.animation = "none";
      void ora.offsetWidth;
      ora.style.animation = "";
    }
    quando.textContent = quandoStoria(s.creata);
    const testo = typeof s.testo === "string" ? s.testo.trim() : "";
    // il testo si legge già nel paragrafo sotto: l'alt dice solo che è la foto della storia
    const foto = h("img", { class: "foto-st", src: s.url, alt: `Foto della storia: ${titolo}` });
    scena.replaceChildren(h("img", { class: "sfondo-st", src: s.url, alt: "" }), foto);
    // una storia che parla di una ricetta («orecchiette con cime di rapa») porta alla ricetta, con «Aggiungi gli ingredienti»
    const ricetta = ricettaNelTesto(testo, RICETTE);
    if (testo) scena.append(h("p", { class: `testo-st${ricetta ? " con-ricetta" : ""}` }, testo));
    if (ricetta) {
      scena.append(h("button", {
        class: "ricetta-st",
        type: "button",
        onclick: () => mostraRicetta(apriFoglioContenuti(ricetta.titolo, null), ricetta, null),
      }, h("img", { src: ricetta.foto, alt: "" }), h("span", null, h("small", null, "Vedi la ricetta"), h("b", null, ricetta.titolo)), h("i", { "aria-hidden": "true" }, "›")));
    }
    // il tempo (e la barra) partono quando la foto è arrivata, o dopo ATTESA_FOTO_STORIA su una rete lenta; una foto
    // arrivata tardi di una storia già lasciata non fa partire nulla
    if (ora instanceof HTMLElement) ora.style.animationPlayState = "paused";
    let partita = false;
    const parti = () => {
      if (partita || i !== k || !foto.isConnected) return;
      partita = true;
      clearTimeout(tempo);
      if (ora instanceof HTMLElement) ora.style.animationPlayState = "running";
      tempo = setTimeout(avanti, DURATA_STORIA);
    };
    foto.addEventListener("load", parti);
    foto.addEventListener("error", parti);
    tempo = setTimeout(parti, ATTESA_FOTO_STORIA);
    if (foto.complete && foto.naturalWidth > 0) parti();
  }
  const tasti = (e) => {
    if (e.key === "ArrowRight") avanti();
    else if (e.key === "ArrowLeft") indietro();
  };
  document.addEventListener("keydown", tasti);
  pulisciSovra = () => {
    clearTimeout(tempo);
    document.removeEventListener("keydown", tasti);
  };
  sovra.replaceChildren(vista);
  mostra(0);
  chiudi.focus({ preventScroll: true });
}

// ------------------------------------------------------------------ contenuti: saluto, laboratorio, ricette, stagione, provenienza
// I testi vengono da contenuti.js; i prodotti dal catalogo del negozio (prodotti()), mai prezzi nei testi.

/**
 * Foglio in basso dei contenuti: titolo, × sempre visibile, corpo che scorre (anche Esc e il tocco sul velo lo chiudono).
 * Restituisce il foglio, così l'elenco delle ricette può mostrarvi la scheda di una ricetta e tornare indietro.
 */
function apriFoglioContenuti(titolo, corpo) {
  chiudiFoglio();
  const foglio = h("div", { class: "foglio contenuti", role: "dialog", "aria-modal": "true", "aria-labelledby": "titolo-cont" });
  const velo = h("div", { class: "velo", onclick: (e) => e.target === velo && chiudiFoglio() }, foglio);
  riempiFoglio(foglio, titolo, corpo, null);
  sovra.replaceChildren(velo);
  foglio.querySelector(".chiudi-sb")?.focus({ preventScroll: true });
  return foglio;
}
/** Contenuto del foglio, dall'inizio; `indietro` mette la freccia per tornare all'elenco. */
function riempiFoglio(foglio, titolo, corpo, indietro) {
  foglio.replaceChildren(
    h("div", { class: "maniglia" }),
    h(
      "div",
      { class: "cont-testa" },
      indietro ? h("button", { class: "indietro-c", type: "button", "aria-label": "Torni all'elenco", onclick: indietro }, "‹") : null,
      h("h3", { id: "titolo-cont" }, titolo),
      // la testa resta ferma in cima mentre il corpo scorre: × sempre a portata
      h("button", { class: "chiudi-sb", type: "button", "aria-label": "Chiuda", onclick: () => chiudiFoglio() }, "×"),
    ),
    h("div", { class: "cont-corpo" }, corpo),
  );
  foglio.scrollTop = 0;
}

/** Riga di un elenco dei contenuti: immagine, titolo, riga sotto e freccia; il tocco apre il dettaglio. */
function rigaContenuto(immagine, titolo, sotto, azione) {
  return h(
    "li",
    null,
    h("button", { class: "riga-cont", type: "button", onclick: azione }, immagine, h("span", { class: "rc-testo" }, h("b", null, titolo), sotto ? h("small", null, sotto) : null), h("span", { class: "freccia", "aria-hidden": "true" }, "›")),
  );
}

/** Cerchio del titolare: prima il saluto del negozio (per fascia oraria di Roma, col nome se c'è), poi le storie di oggi. */
function apriSaluto(storie, nomeTitolare, v) {
  const n = S.sezione?.negozio ?? S.negozio;
  const testo = saluto(SALUTI, new Date(), nomeCliente(), Math.random);
  apriFoglioContenuti(nomeTitolare, [
    h(
      "div",
      { class: "saluto-neg" },
      h("span", { class: `faccia${v.tipo === "logo" ? " logo" : ""}`, "aria-hidden": "true" }, h("img", { src: v.src, alt: "" })),
      h("div", { class: "fumetto-neg" }, h("p", null, testo), h("small", null, n?.titolareNome && n?.paese ? firmaSaluto(n) : "La Baronessa")),
    ),
    storie.length
      ? h("button", { class: "bott p", type: "button", onclick: () => apriStorie(storie, nomeTitolare, v) }, "Guardi le storie di oggi")
      : h("button", { class: "bott c", type: "button", onclick: () => chiudiFoglio() }, "Chiudi"),
  ]);
}

/** Scheda fissa del laboratorio: solo i fatti decisi dal negozio. */
function apriLaboratorio() {
  apriFoglioContenuti("Laboratorio", [
    h("ul", { class: "fatti-lab" }, LABORATORIO.map((f) => h("li", null, f))),
    h("button", { class: "bott c", type: "button", onclick: () => chiudiFoglio() }, "Chiudi"),
  ]);
}

function apriRicette() {
  mostraElencoRicette(apriFoglioContenuti("Ricette di stagione", null));
}
function mostraElencoRicette(foglio) {
  const elenco = ricetteDelMese(RICETTE, meseRoma(new Date()));
  riempiFoglio(
    foglio,
    "Ricette di stagione",
    elenco.length
      ? h("ul", { class: "lista-c" }, elenco.map((r) =>
        rigaContenuto(h("img", { class: "mini-r", src: r.foto, alt: "", loading: "lazy", decoding: "async" }), r.titolo, `Per ${r.porzioni} persone`, () => mostraRicetta(foglio, r, null))
      ))
      : h("p", null, "In questo mese non abbiamo ancora ricette da proporle."),
    null,
  );
}
/** Scheda della ricetta: foto, ingredienti («oggi non c'è» per quelli del catalogo che mancano), «Aggiungi gli ingredienti», passi. */
function mostraRicetta(foglio, r, esito) {
  const { daAggiungere } = ingredientiDaAggiungere(r, prodotti());
  const ci = new Set(daAggiungere.map((x) => x.prodotto.id));
  const manca = (i) => i.prodottoId !== null && !ci.has(i.prodottoId);
  riempiFoglio(
    foglio,
    r.titolo,
    [
      h("img", { class: "foto-r", src: r.foto, alt: `Il piatto pronto: ${r.titolo}`, width: 768, height: 960, decoding: "async" }),
      h("p", { class: "porzioni-r" }, `Per ${r.porzioni} persone`),
      h("h4", null, "Ingredienti"),
      h("ul", { class: "ingr-r" }, r.ingredienti.map((i) =>
        h("li", { class: manca(i) ? "manca" : null }, h("span", null, i.testo, manca(i) ? h("small", null, "oggi non c'è") : null), h("span", { class: "dose" }, i.dose))
      )),
      esito
        ? [h("p", { class: "ok-msg", role: "status" }, esito), h("a", { class: "bott c", href: "#carrello", "data-fuoco": "carrello" }, "Vedi il carrello")]
        : daAggiungere.length
        ? h("button", { class: "bott p", type: "button", onclick: () => aggiungiIngredienti(foglio, r) }, "Aggiungi gli ingredienti")
        : h("p", { class: "fila-vuota" }, "Oggi gli ingredienti di questa ricetta non ci sono al banco."),
      h("h4", null, "Preparazione"),
      h("ol", { class: "passi-r" }, r.passi.map((p) => h("li", null, p))),
    ],
    () => mostraElencoRicette(foglio),
  );
}
/** Mette nel carrello, coi tocchi di Ordina (cambia), gli ingredienti in vendita oggi; conta quelli entrati davvero. */
function aggiungiIngredienti(foglio, r) {
  const { daAggiungere, mancano } = ingredientiDaAggiungere(r, prodotti());
  let aggiunti = 0;
  for (const { prodotto: p, quantitaMilli } of daAggiungere) {
    const prima = JSON.stringify(S.carrello[p.id] ?? null);
    for (let k = passiIngrediente(p, quantitaMilli); k > 0; k--) S.carrello = cambia(S.carrello, p, 1);
    if (JSON.stringify(S.carrello[p.id] ?? null) !== prima) aggiunti++;
  }
  salvaCarrello();
  aggiornaBarra();
  mostraRicetta(foglio, r, testoAggiunti(aggiunti, mancano));
  // il messaggio resta sotto gli occhi, dove c'era il tasto
  foglio.querySelector(".cont-corpo .ok-msg")?.scrollIntoView({ block: "center" });
  foglio.querySelector('[data-fuoco="carrello"]')?.focus({ preventScroll: true });
}

/** Prodotti di stagione oggi al banco, ognuno col consiglio di conservazione; il tocco apre la scheda del prodotto. */
function apriStagione() {
  const lista = diStagione(STAGIONI, prodotti(), meseRoma(new Date()));
  apriFoglioContenuti("Di stagione", lista.length
    ? [
      h("p", null, "I prodotti di stagione che trova oggi al banco, con un consiglio per conservarli."),
      h("ul", { class: "lista-c" }, lista.map(({ prodotto: p, conservazione }) => rigaContenuto(foto(p, "mini-p"), p.nome, conservazione, () => apriSchedaBanco(p, null)))),
    ]
    : h("p", null, "Oggi non ci sono prodotti di stagione da mostrarle."));
}

/** Prodotti in vendita con la provenienza scritta dal titolare. */
function apriProvenienza() {
  const lista = conProvenienza(prodotti());
  apriFoglioContenuti("Da dove viene", lista.length
    ? h("ul", { class: "lista-c" }, lista.map((p) => rigaContenuto(foto(p, "mini-p"), p.nome, p.provenienza.trim(), () => apriSchedaBanco(p, null))))
    : h("p", null, "Il negozio non ha ancora indicato da dove vengono i prodotti di oggi."));
}

/** «Cosa vorrebbe trovare?»: una riga al giorno, solo con un profilo sul telefono (anche provvisorio). */
function riquadroRichiesta() {
  const box = h("div", { class: "chiedi" }, h("h3", null, "Cosa vorrebbe trovare?"));
  if (chiediDati()) {
    box.append(
      h("p", null, "Con il primo ordine il suo profilo resta su questo telefono e potrà chiederci i prodotti che non trova."),
      h("a", { class: "bott c", href: "#ordina" }, "Faccia il primo ordine"),
    );
    return box;
  }
  const esito = h("p", { class: "esito-ch", role: "status" });
  const conta = h("small", null, "0/200");
  const campo = h("textarea", {
    rows: 2,
    maxLength: 200,
    placeholder: "Per esempio: fichi d'India, cime di rapa",
    "aria-label": "Cosa vorrebbe trovare?",
    oninput: () => {
      conta.textContent = `${campo.value.length}/200`;
      invia.disabled = campo.value.trim() === "";
    },
  });
  const invia = h("button", { class: "bott s", type: "submit", disabled: true }, "Invia");
  const modulo = h(
    "form",
    {
      onsubmit: async (e) => {
        e.preventDefault();
        const testo = campo.value.trim().slice(0, 200);
        if (!testo) return;
        invia.disabled = true;
        const r = await api.richiesta(testo);
        esito.textContent = testoRichiesta(r);
        esito.className = `esito-ch ${r.ok || r.stato === 409 ? "ok-msg" : "errore"}`;
        if (r.ok || r.stato === 409) modulo.replaceWith(esito);
        else invia.disabled = false;
      },
    },
    h("p", null, "Un prodotto che non trova al banco? Ce lo scriva: lo leggiamo in negozio."),
    h("label", { class: "campo" }, campo, conta),
    invia,
  );
  box.append(modulo, esito);
  return box;
}

// ------------------------------------------------------------------ Tessera
// Carta con i timbri, scontrino, buoni, porta un amico, livello e medaglie, compleanno, movimenti (spec, «Cosa vede il
// cliente»); aspetto delle anteprime approvate il 16/12. Si legge da GET /tessera a ogni apertura.
let tesseraInCorso = null;
function caricaTessera() {
  if (!tesseraInCorso) tesseraInCorso = chiediTessera().finally(() => (tesseraInCorso = null));
  return tesseraInCorso;
}
async function chiediTessera() {
  const prima = JSON.stringify([S.tessera, S.erroreTessera]);
  const buoniPrima = chiaveBuoni();
  if (senzaChiave()) {
    S.tessera = null;
    S.erroreTessera = null;
  } else {
    const r = await api.tessera();
    if (r.ok) {
      S.tessera = r.dati;
      S.erroreTessera = null;
      // le caselle nuove si segnano solo guardando la carta: dal carrello o dalla consegna non si consumano
      if (schermoCorrente() === "tessera") segnaCaselleNuove(r.dati.saldo);
    } else {
      S.erroreTessera = { stato: r.stato, errore: r.errore };
      // 403: la chiave non è più di un profilo; per rete o guasto resta l'ultima tessera vista
      if (r.stato === 403) S.tessera = null;
    }
  }
  const ora = schermoCorrente();
  if (ora === "tessera" && JSON.stringify([S.tessera, S.erroreTessera]) !== prima) ridisegna();
  // carrello e consegna si ridisegnano solo se cambiano i buoni da scegliere (un ridisegno toglie il fuoco ai campi)
  else if ((ora === "carrello" || ora === "consegna") && chiaveBuoni() !== buoniPrima) ridisegna();
}
/** Cosa mostra «Usa un buono»: gli id usabili e quelli col minimo non raggiunto. */
function chiaveBuoni() {
  return JSON.stringify([buoniDisponibili().map((b) => b.id), buoniSottoMinimo().map((b) => b.id)]);
}

const PRIMA_CONFERMI = "Prima confermi il suo numero in negozio.";
const MESI_COMPLEANNO = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
// il compleanno non ha anno: il 29 febbraio vale
const GIORNI_MESE = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/**
 * Caselle riempite dall'ultimo sguardo alla carta: si decidono all'arrivo della tessera (non a ogni ridisegno) e
 * restano accese finché l'animazione non è finita; poi il saldo visto è quello di adesso.
 */
let tempoNuove = null;
function segnaCaselleNuove(saldo) {
  if (!Number.isFinite(saldo)) return;
  const visto = memoria.leggi(K.saldoVisto);
  S.caselleNuove = movimentoAmmesso() ? caselleNuove(visto === null ? null : Number(visto), saldo) : [];
  memoria.scrivi(K.saldoVisto, String(saldo));
  clearTimeout(tempoNuove);
  if (S.caselleNuove.length) tempoNuove = setTimeout(() => (S.caselleNuove = []), 4000);
}
/** Le caselle si animano solo senza modalità semplice e senza riduzione del movimento. */
const movimentoAmmesso = () =>
  !document.body.classList.contains("semplice") && !(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

function schermoTessera() {
  const t = S.tessera;
  let corpo;
  if (t) corpo = contenutoTessera(t);
  else if (senzaChiave() || S.erroreTessera?.stato === 403) {
    corpo = h(
      "div",
      { class: "ts-blocco ts-vuota" },
      h("h3", null, "La sua tessera"),
      h("p", null, `Un timbro ogni ${euro(TESSERA.centPerTimbro)} di spesa e, al decimo, un buono da ${euro(TESSERA.buonoCent)}. La tessera si attiva con il primo ordine: il profilo si crea da solo.`),
      h("button", { class: "bott p", type: "button", onclick: () => vai("ordina") }, "Ordini ora"),
    );
  } else if (S.erroreTessera) {
    corpo = h(
      "div",
      { class: "neg-stato" },
      h("p", { class: "errore", role: "alert" }, S.erroreTessera.errore),
      h("button", { class: "bott p", type: "button", onclick: () => { S.erroreTessera = null; ridisegna(); caricaTessera(); } }, "Riprovi"),
    );
  } else corpo = h("p", { class: "neg-stato carica" }, "Carico la tessera…");
  return h("section", { class: "tessera", "aria-label": "Tessera" }, testa("Tessera", "inizio"), h("div", { class: "ts-corpo" }, corpo));
}

function contenutoTessera(t) {
  return [
    cartaTessera(t, S.caselleNuove),
    t.provvisorio
      ? h("div", { class: "avv" }, h("i", { class: "ic" }, "!"), h("div", null, h("strong", null, PRIMA_CONFERMI),
        h("span", null, "Poi potrà aggiungere gli scontrini, invitare gli amici e segnare il compleanno.")))
      : tastoScontrino(t.scontriniInVerifica),
    bloccoBuoni(t.buoni),
    bloccoAmico(t),
    bloccoLivello(t),
    bloccoCompleanno(t),
    bloccoMovimenti(t.movimenti),
  ];
}

function cartaTessera(t, nuove) {
  // caselle e timbri mancanti dal server (M1): un saldo oltre la decina non svuota la carta, un debito si vede
  const { piene, testo } = cartaDalServer(t);
  const quante = piene.filter(Boolean).length;
  const parti = /^(Ancora )(\d+ timbr[oi])(.*)$/.exec(testo);
  const nome = S.io?.cliente?.nome || S.consegna.nome || "";
  return h(
    "div",
    { class: "ts-carta" },
    h(
      "div",
      { class: "ts-r1" },
      h("span", { class: "ts-marchio" }, h("img", { src: "img/logo.png", alt: "" }), "La Baronessa"),
      h("span", { class: "ts-livello" }, t.livello?.nome ?? ""),
    ),
    nome ? h("div", { class: "ts-nome" }, nome) : null,
    h("div", { class: "ts-sotto" }, testoSpese(t.livello?.spese12Mesi ?? 0)),
    h(
      "div",
      { class: "ts-timbri", role: "img", "aria-label": `${quante} timbri su ${TESSERA.timbriPerBuono}` },
      piene.map((piena, i) => {
        if (!piena && i === TESSERA.timbriPerBuono - 1) return h("span", { class: "ts-t premio" }, euro(TESSERA.buonoCent));
        const k = nuove.indexOf(i);
        return h(
          "span",
          { class: `ts-t${piena ? " pieno" : ""}${k >= 0 ? " nuovo" : ""}`, style: k >= 0 ? `animation-delay:${200 + k * 160}ms` : null },
          piena ? icona(SVG.goccia) : null,
        );
      }),
    ),
    h(
      "div",
      { class: "ts-manca" },
      h("span", null, parti ? [parti[1], h("b", null, parti[2]), parti[3]] : testo),
      h("span", { class: "ts-regola" }, `1 ogni ${euro(TESSERA.centPerTimbro)}`),
    ),
  );
}

/** «Aggiungi uno scontrino»: apre la fotocamera (apriScontrino). */
function tastoScontrino(inVerifica) {
  return [
    h(
      "button",
      { class: "ts-scontrino", type: "button", onclick: () => apriScontrino() },
      h("span", { class: "ts-ic" }, icona(SVG.fotocamera)),
      h("span", null, "Aggiungi uno scontrino", h("small", null, "Fotografi lo scontrino della spesa in negozio")),
    ),
    inVerifica > 0
      ? h("p", { class: "ts-nota" }, inVerifica === 1 ? "1 scontrino in verifica: lo stiamo controllando." : `${inVerifica} scontrini in verifica: li stiamo controllando.`)
      : null,
  ];
}

// ------------------------------------------------------------------ scontrino in foto
// Nell'app: lettura sulla foto piena (Apple Vision, col suo orientamento), poi la copia da inviare: al massimo 2000 px,
// JPEG 0.85, orientamento nei pixel, senza EXIF, al massimo 3 MB. Nel sito niente lettura: invio diretto, sempre in
// verifica. Le righe lette restano qui: al server vanno solo i campi di corpoScontrino, mai nei log né in memoria.
const LATO_SCONTRINO = 2000;
const QUALITA_SCONTRINO = 0.85;
const MAX_BYTE_SCONTRINO = 3145728; // come il server e l'archivio app-scontrini
const FOTO_NON_SI_APRE = "Questa foto non si apre. Ne scatti un'altra.";
let campoScontrino = null;
// ogni foglio dello scontrino ha il suo numero: una risposta arrivata dopo la chiusura (o dopo «Rifaccia la foto») si ignora
let giroScontrino = 0;

/** Apre la fotocamera posteriore (un solo campo file, riusato: il valore si azzera a ogni scelta). */
function apriScontrino() {
  if (!campoScontrino) {
    campoScontrino = h("input", {
      type: "file", accept: "image/jpeg,image/*", capture: "environment", class: "nascosto", tabindex: "-1", "aria-hidden": "true",
      onchange: (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) scontrinoScelto(f);
      },
    });
    document.body.append(campoScontrino);
  }
  campoScontrino.click();
}

/** Byte in base64 standard, a pezzi (una foto di qualche MB non passa intera per String.fromCharCode). */
function base64Di(byte) {
  let bin = "";
  for (let i = 0; i < byte.length; i += 0x8000) bin += String.fromCharCode.apply(null, byte.subarray(i, i + 0x8000));
  return btoa(bin);
}

/**
 * La copia da inviare: lato lungo al massimo 2000 px (mai ingrandita), JPEG 0.85 senza EXIF; sopra 3 MB scende la
 * qualità e poi il lato. Il disegno sul canvas mette l'orientamento della foto nei pixel.
 */
async function copiaScontrino(file) {
  const sorgente = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error(FOTO_NON_SI_APRE));
      i.src = sorgente;
    });
    let lato = LATO_SCONTRINO;
    let qualita = QUALITA_SCONTRINO;
    for (;;) {
      const k = Math.min(1, lato / Math.max(img.naturalWidth, img.naturalHeight));
      const tela = document.createElement("canvas");
      tela.width = Math.max(1, Math.round(img.naturalWidth * k));
      tela.height = Math.max(1, Math.round(img.naturalHeight * k));
      tela.getContext("2d").drawImage(img, 0, 0, tela.width, tela.height);
      const blob = await new Promise((ok) => tela.toBlob((b) => ok(b), "image/jpeg", qualita));
      if (!blob) throw new Error(FOTO_NON_SI_APRE);
      const byte = senzaExif(new Uint8Array(await blob.arrayBuffer()));
      if (byte[0] !== 0xff || byte[1] !== 0xd8 || byte[2] !== 0xff) throw new Error(FOTO_NON_SI_APRE);
      if (byte.length <= MAX_BYTE_SCONTRINO) return { b64: base64Di(byte), url: URL.createObjectURL(new Blob([byte], { type: "image/jpeg" })) };
      if (qualita > 0.65) qualita = Math.round((qualita - 0.1) * 100) / 100;
      else if (lato > 1000) lato = Math.round(lato * 0.8);
      else throw new Error("La foto resta troppo pesante. Ne scatti un'altra più vicina allo scontrino.");
    }
  } finally {
    URL.revokeObjectURL(sorgente);
  }
}

/** Nell'app: righe lette da Vision sul file originale (con il suo EXIF), poi i campi. Null se la lettura non riesce. */
async function leggiFoto(file) {
  if (!NATIVA) return null;
  try {
    const righe = await leggiScontrinoNativo(base64Di(new Uint8Array(await file.arrayBuffer())));
    return righe ? leggiScontrino(righe) : null;
  } catch {
    return null;
  }
}

/** Foglio dello scontrino: maniglia, titolo e corpo; il tocco sul velo, × ed Esc lo chiudono. */
function foglioScontrino(titolo, ...corpo) {
  const velo = h(
    "div",
    { class: "velo", onclick: (e) => e.target === velo && chiudiFoglio() },
    h(
      "div",
      { class: "foglio ts-foglio", role: "dialog", "aria-modal": "true", "aria-labelledby": "titolo-sc" },
      h("div", { class: "maniglia" }),
      h("h2", { id: "titolo-sc" }, titolo),
      corpo,
    ),
  );
  sovra.replaceChildren(velo);
  return velo;
}

function fotoLetta(url, leggendo) {
  return h(
    "div",
    { class: `ts-foto${leggendo ? " leggo" : ""}` },
    url ? h("img", { src: url, alt: "Foto dello scontrino" }) : null,
    h("span", { class: "ts-scan", "aria-hidden": "true" }),
  );
}

async function scontrinoScelto(file) {
  chiudiFoglio();
  const giro = ++giroScontrino;
  const urls = [];
  pulisciSovra = () => {
    giroScontrino++;
    for (const u of urls) URL.revokeObjectURL(u);
  };
  const vivo = () => giro === giroScontrino;
  const subito = URL.createObjectURL(file);
  urls.push(subito);
  foglioScontrino(
    NATIVA ? "Leggo lo scontrino…" : "Invio lo scontrino…",
    fotoLetta(subito, true),
    h("p", { class: "ts-attesa", role: "status" }, NATIVA ? "Un attimo: lo leggiamo sul telefono." : "Un attimo: lo stiamo caricando."),
  );
  const [letto, copia] = await Promise.all([leggiFoto(file), copiaScontrino(file).catch((e) => e)]);
  if (!vivo()) {
    if (!(copia instanceof Error)) URL.revokeObjectURL(copia.url);
    return;
  }
  if (copia instanceof Error) {
    mostraEsito({ tipo: "errore", titolo: "Lo scontrino non è partito", testo: copia.message || FOTO_NON_SI_APRE }, giro);
    return;
  }
  urls.push(copia.url);
  const invia = unaVolta(() => api.scontrino(corpoScontrino(letto, NATIVA, copia.b64)));
  const spedisci = async (bottone) => {
    if (bottone) {
      bottone.disabled = true;
      bottone.textContent = "Invio…";
    }
    const r = await invia();
    if (!vivo()) return;
    mostraEsito(testoEsito(r), giro);
    if (r.ok) caricaTessera();
  };
  // nel sito niente lettura: si invia subito, lo scontrino va sempre in verifica
  if (!NATIVA) {
    spedisci(null);
    return;
  }
  mostraLettura(anteprimaLettura(letto, new Date()), copia.url, spedisci);
}

/** «Ecco cosa abbiamo letto»: foto, dati letti, timbri attesi o avviso, «Aggiunga i timbri» e «Rifaccia la foto». */
function mostraLettura(a, url, spedisci) {
  const nomeNegozio = typeof S.negozio?.nome === "string" && S.negozio.nome ? S.negozio.nome : null;
  const tessere = [...a.righe];
  // il negozio è quello della tessera (dal server), mai letto dallo scontrino
  if (nomeNegozio) tessere.splice(2, 0, ["Negozio", nomeNegozio]);
  const conTimbri = a.timbri > 0 && !a.avviso;
  const tasto = a.inviabile
    ? h("button", { class: "bott s", type: "button", onclick: (e) => spedisci(e.currentTarget) }, conTimbri ? "Aggiunga i timbri" : "Invia lo scontrino")
    : null;
  foglioScontrino(
    "Ecco cosa abbiamo letto",
    fotoLetta(url, false),
    h("div", { class: "ts-letti" }, tessere.map(([e, v]) => h("div", null, h("small", null, e), h("b", null, v)))),
    conTimbri
      ? h(
        "div",
        { class: "ts-esito" },
        h("span", { class: "ts-piu" }, `+${a.timbri}`),
        h("span", null, a.timbri === 1 ? "timbro sulla sua tessera" : "timbri sulla sua tessera",
          h("small", null, `1 timbro ogni ${euro(TESSERA.centPerTimbro)} di spesa`)),
      )
      : null,
    a.avviso ? h("div", { class: "avv ts-avviso" }, h("i", { class: "ic" }, "!"), h("div", null, h("strong", null, a.avviso))) : null,
    tasto,
    h("button", { class: "bott ts-rifai", type: "button", onclick: () => apriScontrino() }, "Rifaccia la foto"),
  );
  (tasto ?? sovra.querySelector(".ts-rifai"))?.focus({ preventScroll: true });
}

/** Esito dopo l'invio: accettato, in verifica, rifiutato o errore (con «Rifaccia la foto» se non è partito). */
function mostraEsito(e, giro) {
  if (giro !== giroScontrino) return;
  const chiudi = h("button", { class: "bott s", type: "button", onclick: () => chiudiFoglio() }, "Chiudi");
  foglioScontrino(
    e.titolo,
    h("div", { class: `ts-fine ${e.tipo}` }, h("p", { role: "status" }, e.testo)),
    chiudi,
    e.tipo === "errore" || e.tipo === "rifiutato"
      ? h("button", { class: "bott ts-rifai", type: "button", onclick: () => apriScontrino() }, "Rifaccia la foto")
      : null,
  );
  chiudi.focus({ preventScroll: true });
}

function bloccoBuoni(buoni) {
  const attivi = (Array.isArray(buoni) ? buoni : []).filter((b) => b && b.stato === "attivo");
  const adesso = new Date();
  const righe = attivi.map((b) => {
    const dentro = [
      h("span", { class: `ts-valore${typeof b.valoreCent === "number" ? "" : " omaggio"}` }, valoreBuono(b)),
      h("span", { class: "ts-bt" }, h("b", null, titoloBuono(b)), h("small", null, dettaglioBuono(b, adesso))),
    ];
    // un buono scelto in un ordine aperto non si usa in cassa: niente codice grande
    return b.inOrdine
      ? h("div", { class: "ts-buono" }, dentro)
      : h("button", { class: "ts-buono", type: "button", onclick: () => apriBuono(b) }, dentro, h("span", { class: "ts-freccia", "aria-hidden": "true" }, "›"));
  });
  return h(
    "div",
    { class: "ts-blocco" },
    h("h3", null, "I suoi buoni", attivi.length ? h("small", null, attivi.length === 1 ? "1 attivo" : `${attivi.length} attivi`) : null),
    righe.length
      ? righe
      : h("p", { class: "ts-testo" }, `Nessun buono attivo. Al decimo timbro arriva un buono da ${euro(TESSERA.buonoCent)}.`),
  );
}

/** Buono a tutto schermo: codice grande su bianco e luminosità al massimo, rimessa com'era a ogni chiusura. */
function apriBuono(b) {
  chiudiFoglio();
  const chiudi = h("button", { class: "ts-chiudi", type: "button", "aria-label": "Chiuda il buono", onclick: () => chiudiFoglio() }, "×");
  const vista = h(
    "div",
    { class: "ts-grande", role: "dialog", "aria-modal": "true", "aria-label": `${titoloBuono(b)}, codice ${b.codice}` },
    chiudi,
    h("span", { class: "ts-et" }, titoloBuono(b)),
    h("div", { class: `ts-cifra${typeof b.valoreCent === "number" ? "" : " omaggio"}` }, valoreBuono(b)),
    h("div", { class: "ts-cod" }, b.codice),
    h(
      "p",
      null,
      "Lo mostri in cassa: lo segniamo come usato.",
      h("br"),
      `Vale fino al ${dataBreve(b.scade)}, con una spesa di almeno ${euro(b.minimoCent)}.`,
      b.soloPrimaSpesa ? [h("br"), "Vale solo sulla prima spesa."] : null,
    ),
    NATIVA ? h("p", { class: "ts-luce" }, "Schermo alla massima luminosità") : null,
  );
  sovra.replaceChildren(vista);
  luminositaMassima(true);
  // × , Esc e il cambio di schermo passano tutti da chiudiFoglio
  pulisciSovra = () => {
    luminositaMassima(false);
  };
  chiudi.focus({ preventScroll: true });
}

function bloccoAmico(t) {
  const a = t.amico ?? {};
  let riga;
  if (t.provvisorio) riga = h("p", { class: "ts-testo" }, PRIMA_CONFERMI);
  else if (typeof a.codice !== "string" || !a.codice) riga = h("p", { class: "ts-testo" }, "Il suo codice amico arriva fra poco.");
  else {
    const url = linkInvito(a.codice, typeof a.link === "string" && a.link ? a.link : null);
    riga = h(
      "div",
      { class: "ts-amico" },
      h("span", { class: "ts-codice", "aria-label": `Codice amico ${a.codice.split("").join(" ")}` }, a.codice),
      h("span", { class: "ts-premiati" }, testoPremiati(a.premiati ?? 0)),
      h("a", { class: "ts-wa", href: url, target: "_blank", rel: "noopener noreferrer", onclick: apriNellApp(url) }, "Invita su WhatsApp"),
    );
  }
  return h(
    "div",
    { class: "ts-blocco" },
    h("h3", null, "Porta un amico", h("small", null, `${euro(TESSERA.amicoCent)} a testa`)),
    riga,
  );
}

function bloccoLivello(t) {
  const l = t.livello ?? {};
  const m = t.medaglie ?? {};
  const medaglia = (acceso, titolo, sotto) =>
    h("li", { class: `ts-medaglia${acceso ? " on" : ""}` }, h("i", { "aria-hidden": "true" }, icona(SVG.medaglia)),
      h("span", null, h("b", null, titolo), h("small", null, acceso ? "Conquistata" : sotto)));
  return h(
    "div",
    { class: "ts-blocco" },
    h("h3", null, "Livello e medaglie", l.nome ? h("small", null, l.nome) : null),
    h("p", { class: "ts-testo" }, testoProssimo(l.prossimo)),
    h("p", { class: "ts-testo piccolo" }, (l.numero ?? 1) >= 2
      ? "Vede le offerte nuove un'ora prima degli altri."
      : "Da «Amico della Baronessa» vedrà le offerte nuove un'ora prima."),
    h(
      "ul",
      { class: "ts-medaglie" },
      medaglia(m.primaSpesa === true, "Prima spesa", "Con la prima spesa"),
      medaglia(m.cinqueSettimane === true, "Cinque settimane", "Una spesa a settimana"),
    ),
  );
}

function bloccoCompleanno(t) {
  const blocco = h("div", { class: "ts-blocco" }, h("h3", null, "Compleanno"));
  const c = t.compleanno;
  if (c && c.giorno && c.mese) {
    blocco.append(
      h("p", { class: "ts-testo" }, `Il ${c.giorno} ${MESI_COMPLEANNO[c.mese - 1] ?? ""}: quel giorno le regaliamo un vassoio di frutta.`),
      h("p", { class: "ts-testo piccolo" }, "Per cambiarlo chieda in negozio."),
    );
    return blocco;
  }
  if (t.provvisorio) {
    blocco.append(h("p", { class: "ts-testo" }, PRIMA_CONFERMI));
    return blocco;
  }
  const opzione = (v, testo) => h("option", { value: String(v) }, testo);
  const giorno = h("select", { "aria-label": "Giorno" }, opzione("", "Giorno"), Array.from({ length: 31 }, (_, i) => opzione(i + 1, String(i + 1))));
  const mese = h("select", { "aria-label": "Mese" }, opzione("", "Mese"), MESI_COMPLEANNO.map((n, i) => opzione(i + 1, n)));
  const msg = h("div", { "aria-live": "polite" });
  const salva = h("button", {
    class: "bott s",
    type: "button",
    onclick: async () => {
      const g = Number(giorno.value), m = Number(mese.value);
      if (!g || !m) return msg.replaceChildren(h("p", { class: "errore" }, "Scelga il giorno e il mese."));
      if (g > GIORNI_MESE[m - 1]) return msg.replaceChildren(h("p", { class: "errore" }, "Questo giorno non c'è in quel mese."));
      salva.disabled = true;
      const r = await api.compleanno(g, m);
      salva.disabled = false;
      if (!r.ok) return msg.replaceChildren(h("p", { class: "errore" }, r.errore));
      await caricaTessera();
    },
  }, "Salva");
  blocco.append(
    h("p", { class: "ts-testo" }, "Ci dice quando è il suo compleanno?"),
    h("p", { class: "ts-testo piccolo" }, `Quel giorno le regaliamo un vassoio di frutta, con una spesa di almeno ${euro(TESSERA.minimoBuonoCent)}. Si scrive una volta sola.`),
    h("div", { class: "ts-data" }, h("label", { class: "campo" }, giorno), h("label", { class: "campo" }, mese)),
    salva,
    msg,
  );
  return blocco;
}

function bloccoMovimenti(movimenti) {
  const lista = Array.isArray(movimenti) ? movimenti.filter((m) => m && Number.isFinite(m.quanti)) : [];
  return h(
    "div",
    { class: "ts-blocco" },
    h("h3", null, "Movimenti"),
    lista.length
      ? h("ul", { class: "ts-mov" }, lista.map((m) => h("li", { class: m.quanti < 0 ? "meno" : null }, h("span", null, testoMovimento(m)), h("small", null, dataBreve(m.creato)))))
      : h("p", { class: "ts-testo" }, "Ancora nessun movimento: i timbri arrivano con la spesa."),
  );
}

// ------------------------------------------------------------------ avvio
const SCHERMI = { inizio, ordina, offerte, carrello, consegna, conferma, ordine, profilo, negozio: schermoNegozio, tessera: schermoTessera };

/** Solo in locale con ?demo=1: cliente di prova del server finto, un ordine e un carrello pieno. */
async function preparaDemo() {
  try {
    const r = await fetch(`${BASE}/_demo`, { cache: "no-store" });
    const d = await r.json();
    if (typeof d.chiave === "string") {
      memoria.scrivi(CHIAVE_MEMORIA, d.chiave);
      api = nuovaApi();
    }
  } catch {
    // server finto spento: la pagina parte come per un cliente nuovo
  }
}
async function seminaDemo() {
  if (!S.catalogo || !S.riconosciuta) return;
  const voci = [["cachi-vaniglia", 2, "Ben maturi, da mangiare oggi", true], ["castagne", 1, "", true], ["basilico", 1, "", false], ["melagrana", 3, "", true], ["zucca", 4, "", true]];
  const f = S.catalogo.fasce?.[0];
  const primo = consegne()[0]?.comune;
  // idem fisso: la prima volta crea l'ordine di prova, poi il server restituisce sempre lo stesso (con il link WhatsApp)
  if (f) {
    let c = {};
    for (const [id, volte] of voci.slice(0, 2)) for (let k = 0; k < volte; k++) if (prodotto(id)) c = cambia(c, prodotto(id), 1);
    const r = await api.ordina(corpoOrdine(c, {
      idem: "demo-ordine-0001", modalita: primo ? "consegna" : "ritiro", data: f.data, fascia: f.id, indirizzo: "Via Roma 12", comune: primo, pagamento: "contanti", note: "Citofono Rossi",
    }));
    if (r.ok) {
      S.ultimo = { ordine: r.dati.ordine, whatsapp: r.dati.whatsapp };
      scriviJson(K.ultimo, S.ultimo);
      await caricaIo();
    }
  }
  if (!S.ultimo && ordineAperto()) S.ultimo = { ordine: ordineAperto(), whatsapp: null };
  if (quanti() === 0) {
    for (const [id, volte, nota, sost] of voci) {
      const p = prodotto(id);
      if (!p || !p.disponibile) continue;
      for (let k = 0; k < volte; k++) S.carrello = cambia(S.carrello, p, 1);
      S.carrello[id] = { ...S.carrello[id], nota, accettaSostituzione: sost };
    }
    salvaCarrello();
  }
}

/** Il tocco su una notifica porta alla sezione dell'url ("./#ordine", "./#offerte", "./#ordina"; sconosciuti → ordine). */
function vaiDaNotifica(url) {
  vai(schermoDaNotifica(url, SCHERMI));
  if (schermoCorrente() === "ordine") aggiornaOrdine();
}

async function avvia() {
  if (NATIVA) {
    // la chiave sta anche in Preferences: se il WebView ha perso la memoria locale, torna prima della prima chiamata /io
    if (await ripristinaChiave(memoria)) api = nuovaApi();
    allaNotifica(vaiDaNotifica);
    // permesso già concesso: il token può cambiare, si rinnova in silenzio a ogni apertura
    if (api.haChiave()) rinnovaNotifiche(api).then((e) => { if (e === "ok") S.iscritto = true; }).catch(() => {});
  }
  disegna();
  if (DEMO) await preparaDemo();
  await Promise.all([caricaIo(), caricaCatalogo()]);
  if (DEMO) await seminaDemo();
  ridisegna();
  // aperta direttamente su #negozio: la prima lettura è partita prima della chiave (o della scelta del negozio)
  // (se quella prima lettura è ancora in corso, si aspetta che finisca e si rilegge)
  if (schermoCorrente() === "negozio") (sezioneInCorso ?? Promise.resolve()).then(() => caricaSezione());
  // aperta direttamente su #tessera: la prima lettura poteva partire prima della chiave (o di quella di prova)
  if (schermoCorrente() === "tessera" && tesseraQui()) (tesseraInCorso ?? Promise.resolve()).then(() => caricaTessera());
  // consenso rimasto da salvare (rete giù all'ultimo sì): si riprova a ogni apertura, senza chiedere il permesso
  riprovaConsensoSalvato();
  if (schermoCorrente() === "ordine") timer ??= setInterval(aggiornaOrdine, 30000);
}
avvia();

// ritorno in primo piano (anche dell'app iOS, che resta aperta in sottofondo per giorni): catalogo e sezione si rileggono
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  // non su consegna e profilo: il ridisegno cancellerebbe ciò che la cliente sta scrivendo
  const ora = schermoCorrente();
  if (ora !== "consegna" && ora !== "profilo") rileggiCatalogo();
  if (schermoCorrente() === "negozio") caricaSezione();
  if (schermoCorrente() === "tessera" && tesseraQui()) caricaTessera();
});

// il service worker non serve in locale con ?api= (la cache confonderebbe le prove)
if ("serviceWorker" in navigator && deveRegistrareSw(globalThis, location, qs)) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
