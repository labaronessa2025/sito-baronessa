// Tessera dell'app clienti: le regole pure che servono alle schermate, senza DOM.
// Stessi valori e stessi risultati di supabase/app/_shared/tessera.ts (parità in tessera_regole_test.ts).
// Denaro in centesimi interi.

export const TESSERA = Object.freeze({
  centPerTimbro: 1000, timbriPerBuono: 10, buonoCent: 500, amicoCent: 300, minimoBuonoCent: 1500,
  giorniBuono: 60, giorniCompleanno: 7, giorniOmaggioLivello: 30, mesiTimbri: 6, avvisoTimbriGiorni: 7, avvisoBuonoGiorni: 5,
  giorniScontrino: 3, verificaOltreCent: 10000, amiciAlMese: 5, fotoGiorni: 30,
});

/**
 * La Tessera è accesa nel negozio? Solo se il server lo dice (`tessera: true` nel negozio di catalogo, io, registra,
 * ricollega, Task 19): negozio non ancora noto, Tessera spenta o vista salvata da un'app di prima → spenta.
 * @param {any} negozio il negozio mandato dal server (o salvato), qualunque forma abbia
 */
export function tesseraAccesa(negozio) {
  return negozio?.tessera === true;
}

/**
 * Il negozio nuovo mandato dal server, col `tessera` già noto se il server non l'ha mandato (fix round 1 del Task 19):
 * un ripiego del server (interruttore illeggibile) non spegne la Tessera di un negozio già noto come acceso. Solo per lo
 * stesso negozio: un altro negozio senza il campo resta spento. Un valore mandato dal server vince sempre.
 * @param {any} prima il negozio noto (o null) @param {any} nuovo il negozio appena arrivato
 */
export function negozioConTessera(prima, nuovo) {
  if (!nuovo || typeof nuovo !== "object" || "tessera" in nuovo) return nuovo;
  if (!prima || prima.id !== nuovo.id || typeof prima.tessera !== "boolean") return nuovo;
  return { ...nuovo, tessera: prima.tessera };
}

/** @type {Record<1 | 2 | 3, string>} */
export const NOMI_LIVELLO = Object.freeze({ 1: "Cliente", 2: "Amico della Baronessa", 3: "Di casa" });

/** Un timbro ogni 10 € interi (il resto non si accumula), il doppio nei giorni doppi. @param {number} cent @param {boolean} doppio */
export function timbriPer(cent, doppio) {
  if (!Number.isFinite(cent) || cent <= 0) return 0;
  return Math.floor(cent / TESSERA.centPerTimbro) * (doppio ? 2 : 1);
}

/** «Spenda la differenza»: con un resto di almeno 5 € sopra la decina, quanto manca al timbro successivo. @param {number} spesaCent */
export function avvisoDifferenza(spesaCent) {
  if (!Number.isFinite(spesaCent) || spesaCent <= 0) return null;
  const resto = spesaCent % TESSERA.centPerTimbro;
  return resto >= TESSERA.centPerTimbro / 2 ? { mancaCent: TESSERA.centPerTimbro - resto } : null;
}

/** Livello dalle spese degli ultimi 12 mesi. @param {number} spese12Mesi @returns {1 | 2 | 3} */
export function livello(spese12Mesi) {
  if (spese12Mesi >= 30) return 3;
  if (spese12Mesi >= 10) return 2;
  return 1;
}

// ------------------------------------------------------------------ vista (schermata Tessera dell'app)

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const GIORNO_ROMA = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit" });
const MENO = "−";

/** Giorno di Roma «AAAA-MM-GG» di un istante (Date o testo ISO); null se non è una data. @param {Date | string} t */
function giornoRoma(t) {
  const d = t instanceof Date ? t : new Date(t);
  return Number.isFinite(d.getTime()) ? GIORNO_ROMA.format(d) : null;
}
/** Numero del giorno di calendario di «AAAA-MM-GG», per contare le differenze in giorni interi. @param {string} g */
const numeroGiorno = (g) => {
  const [a, m, d] = g.split("-").map(Number);
  return Date.UTC(a, m - 1, d) / 86400000;
};
/** «14 febbraio» da un giorno «AAAA-MM-GG». @param {string} g */
const giornoInParole = (g) => `${Number(g.slice(8, 10))} ${MESI[Number(g.slice(5, 7)) - 1]}`;

/** «14 febbraio»: il giorno di Roma di un istante; "" se non è una data. @param {Date | string} t */
export function dataBreve(t) {
  const g = giornoRoma(t);
  return g ? giornoInParole(g) : "";
}

/** Euro senza centesimi quando sono tondi: 500 → «5 €», 250 → «2,50 €». @param {number} cent */
export function euro(cent) {
  return cent % 100 === 0 ? `${cent / 100} €` : `${(cent / 100).toFixed(2).replace(".", ",")} €`;
}

/** Sulla carta: dieci caselle, piene quelle dei timbri della tessera in corso (il resto oltre la decina). @param {number} saldo */
export function caselle(saldo) {
  const piene = Number.isFinite(saldo) && saldo > 0 ? saldo % TESSERA.timbriPerBuono : 0;
  return Array.from({ length: TESSERA.timbriPerBuono }, (_, i) => i < piene);
}

/**
 * La carta come la manda il server (M1): caselle piene `caselle` (0-10) e timbri al buono `mancanoAlBuono`, che con un
 * saldo negativo contano anche i timbri da recuperare. Con 10 o più timbri non ancora diventati buono la carta è piena e
 * il buono «sta arrivando». Senza i campi (risposta vecchia) si calcola dal saldo come prima.
 * @param {{ saldo: number; caselle?: number; mancanoAlBuono?: number }} t
 * @returns {{ piene: boolean[]; testo: string }}
 */
export function cartaDalServer(t) {
  const n = TESSERA.timbriPerBuono;
  const dalServer = Number.isFinite(t.caselle) && Number.isFinite(t.mancanoAlBuono);
  const quante = dalServer ? Math.max(0, Math.min(n, Math.trunc(/** @type {number} */ (t.caselle)))) : caselle(t.saldo).filter(Boolean).length;
  const mancano = dalServer ? Math.max(0, Math.trunc(/** @type {number} */ (t.mancanoAlBuono))) : n - quante;
  const piene = Array.from({ length: n }, (_, i) => i < quante);
  if (mancano === 0) return { piene, testo: `Il buono da ${euro(TESSERA.buonoCent)} sta arrivando` };
  const debito = Number.isFinite(t.saldo) && t.saldo < 0 ? -t.saldo : 0;
  return { piene, testo: testoMancano(mancano) + (debito > 0 ? ` (${debito} da recuperare)` : "") };
}

/**
 * Le caselle riempite dall'ultimo sguardo alla carta (saldo di allora e di adesso), da animare. Niente alla prima apertura
 * (`prima` sconosciuto) o quando il saldo non sale. Se riduzione del movimento o modalità semplice, lo decide chi chiama.
 * @param {number | null | undefined} prima @param {number} dopo @returns {number[]}
 */
export function caselleNuove(prima, dopo) {
  if (typeof prima !== "number" || !Number.isFinite(prima) || !Number.isFinite(dopo) || dopo <= prima) return [];
  const ora = caselle(dopo);
  const allora = caselle(prima);
  // oltre la decina la carta ricomincia: si anima ciò che è pieno adesso
  const giro = Math.floor(Math.max(prima, 0) / TESSERA.timbriPerBuono) !== Math.floor(dopo / TESSERA.timbriPerBuono);
  return ora.flatMap((piena, i) => (piena && (giro || !allora[i]) ? [i] : []));
}

/** @param {number} n */
const timbri = (n) => `${n} ${n === 1 ? "timbro" : "timbri"}`;

/** «Ancora 3 timbri al buono da 5 €». @param {number} mancano */
export function testoMancano(mancano) {
  return `Ancora ${timbri(mancano)} al buono da ${euro(TESSERA.buonoCent)}`;
}

/** «Scade il 14 febbraio», «Scade domani», «Scade oggi», contando i giorni di Roma. @param {string} scade @param {Date} adesso */
export function testoScadenza(scade, adesso) {
  const g = giornoRoma(scade);
  const oggi = giornoRoma(adesso);
  if (!g || !oggi) return "";
  const giorni = numeroGiorno(g) - numeroGiorno(oggi);
  if (giorni === 0) return "Scade oggi";
  if (giorni === 1) return "Scade domani";
  return `${giorni < 0 ? "Scaduto" : "Scade"} il ${giornoInParole(g)}`;
}

/**
 * Una riga dei movimenti: da cosa e quanti timbri, con il segno. Il motivo scritto dal banco non si mostra mai al cliente.
 * `numero` (ordine) e `data` (scontrino) si usano se la risposta li porta.
 * @param {{ quanti: number; origine: string; motivo?: string | null; creato?: string; numero?: number | null; data?: string | null }} m
 */
export function testoMovimento(m) {
  const meno = m.quanti < 0;
  const quanti = `${meno ? MENO : "+"}${timbri(Math.abs(m.quanti))}`;
  /** @type {string} */
  let da;
  switch (m.origine) {
    case "ordine": {
      const ordine = m.numero ? `Ordine n. ${m.numero}` : "Ordine";
      da = meno ? `${ordine} annullato` : ordine;
      break;
    }
    case "scontrino":
      // la data dello scontrino solo se è diversa dal giorno del movimento, che la riga mostra già a destra
      da = meno
        ? "Scontrino in verifica"
        : m.data && m.data !== (m.creato ? giornoRoma(m.creato) : null)
        ? `Scontrino del ${giornoInParole(m.data)}`
        : "Scontrino";
      break;
    case "buono":
      da = `Buono da ${euro(TESSERA.buonoCent)}`;
      break;
    case "correzione":
      da = "Correzione del negozio";
      break;
    case "scadenza":
      da = `Timbri scaduti dopo ${TESSERA.mesiTimbri} mesi senza spese`;
      break;
    default:
      da = "Tessera";
  }
  return `${da}: ${quanti}`;
}

/**
 * Testo già scritto per invitare un amico su WhatsApp: codice e buono da 3 €, mai altri prezzi; il link all'app solo se
 * c'è. @param {string} codice @param {string | null} link
 */
export function messaggioInvito(codice, link) {
  const testo = "Le consiglio l'app de La Baronessa per ordinare frutta e verdura. Quando si registra, scriva il mio codice " +
    `amico ${codice}: riceverà subito un buono da ${euro(TESSERA.amicoCent)} per la sua prima spesa.`;
  return link ? `${testo}\nScarichi l'app da qui: ${link}` : testo;
}

/** Collegamento che apre WhatsApp con il messaggio d'invito già scritto. @param {string} codice @param {string | null} link */
export function linkInvito(codice, link) {
  return `https://wa.me/?text=${encodeURIComponent(messaggioInvito(codice, link))}`;
}

/**
 * Titolo di un buono nella lista: dall'origine mandata dal server (timbri, benvenuto, invito, livello, compleanno); senza
 * origine (risposta vecchia o valore sconosciuto) dal tipo, e il compleanno si riconosce dalla descrizione.
 * @param {{ tipo: string; descrizione: string; soloPrimaSpesa?: boolean; origine?: string | null }} b
 */
export function titoloBuono(b) {
  switch (b.origine) {
    case "timbri":
      return "Buono tessera";
    case "benvenuto":
      return "Buono di benvenuto";
    case "invito":
      return "Porta un amico";
    case "livello":
      return "Omaggio del nuovo livello";
    case "compleanno":
      return "Buon compleanno!";
  }
  if (b.tipo === "timbri") return "Buono tessera";
  if (b.tipo === "amico") return b.soloPrimaSpesa ? "Buono di benvenuto" : "Porta un amico";
  if (b.tipo === "omaggio") return /vassoio/i.test(b.descrizione) ? "Buon compleanno!" : "Omaggio del nuovo livello";
  return b.descrizione;
}

/** Valore sul tondino del buono: gli euro, o la descrizione dell'omaggio. @param {{ valoreCent: number | null; descrizione: string }} b */
export function valoreBuono(b) {
  return typeof b.valoreCent === "number" ? euro(b.valoreCent) : b.descrizione;
}

/**
 * Riga sotto il titolo: scadenza e spesa minima; il benvenuto vale solo sulla prima spesa; un buono scelto in un ordine
 * aperto non si usa altrove.
 * @param {{ scade: string; minimoCent: number; inOrdine?: boolean; soloPrimaSpesa?: boolean }} b @param {Date} adesso
 */
export function dettaglioBuono(b, adesso) {
  if (b.inOrdine) return "Scelto per il suo ordine";
  const parti = [testoScadenza(b.scade, adesso), `minimo ${euro(b.minimoCent)}`];
  if (b.soloPrimaSpesa) parti.push("solo sulla prima spesa");
  return parti.join(" · ");
}

/** «14 spese negli ultimi 12 mesi». @param {number} n */
export function testoSpese(n) {
  if (!(n > 0)) return "Nessuna spesa negli ultimi 12 mesi";
  return `${n} ${n === 1 ? "spesa" : "spese"} negli ultimi 12 mesi`;
}

/** «2 amici premiati». @param {number} n */
export function testoPremiati(n) {
  if (n === 1) return "1 amico premiato";
  return `${n > 0 ? n : 0} amici premiati`;
}

/**
 * Quanto manca al livello successivo, dalla risposta di GET /tessera; al livello più alto un grazie.
 * @param {{ nome: string; mancano: number } | null | undefined} prossimo
 */
export function testoProssimo(prossimo) {
  if (!prossimo) return "È al livello più alto. Grazie di cuore.";
  const n = Math.max(1, prossimo.mancano);
  return `Ancora ${n} ${n === 1 ? "spesa" : "spese"} per diventare «${prossimo.nome}»`;
}

// ------------------------------------------------------------------ scontrino in foto (Task 15)

/**
 * Testi per il cliente di ogni motivo di rifiuto o verifica di POST /scontrino: copia di MOTIVI_SCONTRINO di
 * supabase/app/_shared/tessera.ts (parità in tessera_web_test.ts). La rotta risponde con il codice, mai col testo.
 * @type {Readonly<Record<string, string>>}
 */
export const MOTIVI_SCONTRINO = Object.freeze({
  altro_negozio: "Questo scontrino è di un altro negozio: qui valgono solo gli scontrini di questo negozio.",
  vecchio: "Lo scontrino è di più di 3 giorni fa: la prossima volta lo fotografi entro 3 giorni.",
  futuro: "La data dello scontrino non torna: controlli la foto e riprovi.",
  gia_usato: "Questo scontrino è già stato usato.",
  uno_al_giorno: "Per quel giorno ha già registrato uno scontrino: ne vale uno al giorno.",
  gia_ordine: "Questa spesa è un ordine dall'app: i timbri li ha già ricevuti.",
  troppo_poco: "Sotto i 10 € lo scontrino non dà timbri.",
  lettura_incerta: "Non siamo riusciti a leggerlo bene: lo controlliamo in negozio e le diamo i timbri appena possibile.",
  negozio_senza_partita_iva: "Lo controlliamo in negozio e le diamo i timbri appena possibile.",
  partita_iva_diversa: "Non siamo riusciti a leggerlo bene: lo controlliamo in negozio e le diamo i timbri appena possibile.",
  altro_registratore: "Lo controlliamo in negozio e le diamo i timbri appena possibile.",
  sopra_100: "Per le spese sopra 100 € lo scontrino si controlla in negozio: le diamo i timbri appena possibile.",
  dal_sito: "Lo controlliamo al banco e le diamo i timbri appena possibile.",
  attesa_controllo: "Scontrino ricevuto: lo controlliamo, i timbri arrivano entro un'ora.",
});
// motivo che il web non conosce (testo libero del controllo a posteriori, codici futuri): mai mostrato così com'è
const RIFIUTO_IGNOTO = "Questo scontrino non dà timbri. Se ha dubbi, chieda in negozio.";
const VERIFICA_IGNOTA = "Lo controlliamo in negozio e le diamo i timbri appena possibile.";
const LETTURA_PARZIALE = "Non riusciamo a leggere tutto: lo controlleremo noi.";
const ERRORE_INVIO = "Qualcosa non ha funzionato. Riprovi fra poco.";
const SENZA_RISPOSTA = "Non abbiamo ricevuto risposta. Fra poco guardi la tessera: se i timbri non ci sono, riprovi.";

/** Testo nella forma attesa, altrimenti null. @param {unknown} v */
const testoONull = (v) => (typeof v === "string" && v !== "" ? v : null);

/**
 * Corpo di POST /scontrino: solo i sette campi estratti da web/scontrino.js, presi uno per uno (mai le righe lette, il
 * testo o il telefono, anche se `letto` li portasse). Senza lettura (sito, lettura fallita) tutti nulli e `certo` falso.
 * @param {any} letto @param {boolean} daTelefono @param {string} jpeg base64 del JPEG senza EXIF
 */
export function corpoScontrino(letto, daTelefono, jpeg) {
  const l = letto && typeof letto === "object" ? letto : {};
  const tot = l.totaleCent;
  return {
    dati: {
      partitaIva: testoONull(l.partitaIva),
      matricola: testoONull(l.matricola),
      numero: testoONull(l.numero),
      data: testoONull(l.data),
      ora: testoONull(l.ora),
      totaleCent: Number.isInteger(tot) && tot >= 0 ? tot : null,
      certo: l.certo === true,
    },
    daTelefono: daTelefono === true,
    jpeg,
  };
}

/**
 * Ciò che la schermata mostra dopo la lettura: data «GG/MM · HH:MM» (come l'anteprima approvata; senza ora «GG/MM»,
 * con l'anno se non è quello di `adesso`), numero e totale («Non letto» se mancano, mai un valore inventato), i timbri
 * attesi e l'avviso. I timbri si promettono solo con lettura sicura e fino a 100 € (oltre, verifica in negozio; il giorno
 * doppio lo decide il server). Solo un totale sicuro sotto i 10 € ferma l'invio: con lettura incerta può essere letto
 * male (2,74 per 27,40) e decide la verifica.
 * @param {any} letto @param {Date} adesso
 * @returns {{ righe: [string, string][]; timbri: number; avviso: string | null; inviabile: boolean }}
 */
export function anteprimaLettura(letto, adesso) {
  const l = corpoScontrino(letto, true, "").dati;
  let data = "Non letta";
  if (l.data && /^\d{4}-\d{2}-\d{2}$/.test(l.data)) {
    const anno = giornoRoma(adesso)?.slice(0, 4);
    data = `${l.data.slice(8, 10)}/${l.data.slice(5, 7)}${anno && l.data.slice(0, 4) !== anno ? `/${l.data.slice(0, 4)}` : ""}`;
    if (l.ora && /^\d{2}:\d{2}$/.test(l.ora)) data += ` · ${l.ora}`;
  }
  const tot = l.totaleCent;
  const sottoSicuro = l.certo && tot !== null && tot < TESSERA.centPerTimbro;
  const sopra = l.certo && tot !== null && tot > TESSERA.verificaOltreCent;
  /** @type {[string, string][]} */
  const righe = [["Data", data], ["Numero", l.numero ?? "Non letto"], ["Totale", tot === null ? "Non letto" : euroCent(tot)]];
  /** @type {string | null} */
  let avviso = null;
  if (!l.certo) avviso = LETTURA_PARZIALE;
  else if (sottoSicuro) avviso = MOTIVI_SCONTRINO.troppo_poco;
  else if (sopra) avviso = MOTIVI_SCONTRINO.sopra_100;
  return {
    righe,
    timbri: l.certo && tot !== null && !sopra ? timbriPer(tot, false) : 0,
    avviso,
    inviabile: !sottoSicuro,
  };
}
/** Importo con i centesimi sempre: 2740 → «27,40 €», 1 → «0,01 €». @param {number} cent */
const euroCent = (cent) => `${(cent / 100).toFixed(2).replace(".", ",")} €`;

/**
 * Esito da mostrare dopo l'invio, dal risultato di api.scontrino: accettato (i timbri li dice il server), in verifica,
 * rifiutato o troppo poco (risposte 200 del server, testi di MOTIVI_SCONTRINO; un motivo sconosciuto ha un testo di
 * ripiego), errore (il testo del server così com'è: 403 provvisorio, 429, foto non valida; senza rete un testo suo).
 * @param {{ ok: boolean; dati?: any; stato?: number; errore?: string }} r
 * @returns {{ tipo: "accettato" | "verifica" | "rifiutato" | "errore"; titolo: string; testo: string }}
 */
export function testoEsito(r) {
  if (!r.ok) {
    const testo = r.stato === 0 ? SENZA_RISPOSTA : testoONull(r.errore) ?? ERRORE_INVIO;
    return { tipo: "errore", titolo: "Lo scontrino non è partito", testo };
  }
  const d = r.dati && typeof r.dati === "object" ? r.dati : {};
  const motivo = typeof d.motivo === "string" && Object.hasOwn(MOTIVI_SCONTRINO, d.motivo) ? MOTIVI_SCONTRINO[d.motivo] : null;
  if (d.esito === "accettato" && Number.isInteger(d.timbri) && d.timbri > 0) {
    return { tipo: "accettato", titolo: `+${timbri(d.timbri)} sulla sua tessera`, testo: "Grazie: li trova già sulla carta." };
  }
  if (d.esito === "rifiutato" || d.esito === "troppo_poco") {
    return {
      tipo: "rifiutato",
      titolo: "Niente timbri questa volta",
      testo: d.esito === "troppo_poco" ? MOTIVI_SCONTRINO.troppo_poco : motivo ?? RIFIUTO_IGNOTO,
    };
  }
  // verifica, o una risposta che il web non conosce: lo scontrino è arrivato, lo guardiamo noi
  return { tipo: "verifica", titolo: "Lo stiamo controllando", testo: motivo ?? VERIFICA_IGNOTA };
}

/**
 * Un tocco solo: finché la prima chiamata non finisce, le altre ricevono la stessa risposta (doppio tocco su «Invia»
 * = un invio). Finita, la successiva riparte (per riprovare dopo un errore).
 * @template T @param {() => Promise<T>} fn @returns {() => Promise<T>}
 */
export function unaVolta(fn) {
  /** @type {Promise<T> | null} */
  let inCorso = null;
  return () => {
    if (!inCorso) inCorso = Promise.resolve().then(fn).finally(() => (inCorso = null));
    return inCorso;
  };
}

/**
 * Toglie dall'intestazione del JPEG i segmenti APP1 Exif: il canvas di Safari ne scrive sempre uno piccolo e il server
 * rifiuta ogni EXIF. Stessa tecnica di `senzaExif` del banco (banco/api.js). Il resto del file resta identico.
 * @param {Uint8Array} b @returns {Uint8Array}
 */
export function senzaExif(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return b;
  /** @type {[number, number][]} */
  const via = [];
  let i = 2;
  while (i + 3 < b.length && b[i] === 0xff) {
    const m = b[i + 1];
    if (m === 0xda || m === 0xd9) break;
    if (m === 0xff) { i += 1; continue; }
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const fine = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (m === 0xe1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) via.push([i, fine]);
    i = fine;
  }
  if (via.length === 0) return b;
  const pezzi = [];
  let da = 0;
  for (const [a, z] of via) { pezzi.push(b.subarray(da, a)); da = z; }
  pezzi.push(b.subarray(da));
  const out = new Uint8Array(pezzi.reduce((s, p) => s + p.length, 0));
  let k = 0;
  for (const p of pezzi) { out.set(p, k); k += p.length; }
  return out;
}

// ------------------------------------------------------------------ buono nell'ordine e «spenda la differenza» (Task 16)

/**
 * «Spenda la differenza» (regola di Raffaele): con un resto di almeno 5 € sopra la decina, quanto manca al timbro
 * successivo. La spesa è la merce stimata del carrello meno lo sconto del buono scelto, **mai la consegna** (la sceglie
 * chi chiama). @param {number} spesaCent @returns {string | null}
 */
export function testoDifferenza(spesaCent) {
  const a = avvisoDifferenza(spesaCent);
  return a ? `Con altri ${euroCent(a.mancaCent)} prende un altro timbro.` : null;
}

/**
 * La riga sotto l'avviso (anteprima approvata): i timbri della spesa di adesso e quelli alla decina successiva. Il giorno
 * doppio lo sa solo il server: qui non si conta. @param {number} spesaCent @returns {string | null}
 */
export function sottoDifferenza(spesaCent) {
  if (!avvisoDifferenza(spesaCent)) return null;
  const ora = timbriPer(spesaCent, false);
  const soglia = (ora + 1) * TESSERA.centPerTimbro;
  const dopo = `a ${euro(soglia)} ne vale ${ora + 1}.`;
  return ora === 0 ? `Ora la spesa non dà ancora timbri; ${dopo}` : `Ora la spesa vale ${timbri(ora)}; ${dopo}`;
}

/**
 * I buoni di GET /tessera che si possono scegliere per questo ordine, con le regole di POST /ordine: attivi, non già
 * scelti in un altro ordine, non scaduti, con la merce stimata (senza consegna) almeno pari al minimo. Il buono di
 * benvenuto (`soloPrimaSpesa`) solo se il cliente non ha ancora spese; il premio di chi invita vale sempre.
 * @param {any[] | null | undefined} buoni @param {number} merceCent @param {Date} adesso @param {boolean} haSpese
 * @returns {any[]}
 */
export function buoniUsabili(buoni, merceCent, adesso, haSpese) {
  if (!Array.isArray(buoni)) return [];
  return buoni.filter((b) =>
    b && typeof b === "object" && typeof b.id === "string" && b.stato === "attivo" && b.inOrdine !== true &&
    Date.parse(b.scade) > adesso.getTime() && Number.isFinite(b.minimoCent) && merceCent >= b.minimoCent &&
    !(b.soloPrimaSpesa === true && haSpese === true)
  );
}

/**
 * Lo sconto che il buono dà sulla merce stimata, come `scontoBuono` del server: il valore, mai oltre la merce; l'omaggio
 * (senza valore) non sconta. @param {{ valoreCent: number | null } | null | undefined} buono @param {number} merceCent
 */
export function scontoMostrato(buono, merceCent) {
  if (!buono || typeof buono.valoreCent !== "number") return 0;
  return Math.max(0, Math.min(buono.valoreCent, merceCent));
}

/**
 * La riga dell'omaggio da preparare, dalla descrizione del buono: «Vassoio di frutta» → «Omaggio: vassoio di frutta».
 * Copia di `testoOmaggio` di supabase/app/tessera.ts (parità in tessera_web_test.ts). @param {string} descrizione
 */
export function testoOmaggio(descrizione) {
  if (/omaggio/i.test(descrizione)) return descrizione;
  return `Omaggio: ${descrizione.charAt(0).toLowerCase()}${descrizione.slice(1)}`;
}

/** Codice amico mentre si scrive: senza spazi, in maiuscolo, al massimo 6 caratteri. @param {unknown} testo */
export function normalizzaCodiceAmico(testo) {
  return typeof testo === "string" ? testo.replace(/\s+/g, "").toUpperCase().slice(0, 6) : "";
}

/**
 * Riga gentile con l'esito del codice amico (`amico` di POST /registra); mai un blocco: il profilo c'è comunque.
 * @param {unknown} esito @returns {string | null}
 */
export function testoAmico(esito) {
  if (esito === "ok") {
    return `Codice amico valido: nella sua tessera c'è un buono da ${euro(TESSERA.amicoCent)} per la prima spesa, da ${euro(TESSERA.minimoBuonoCent)} in su.`;
  }
  if (esito === "non_valido") return "Il codice amico non risulta valido: il profilo è pronto lo stesso.";
  if (esito === "non_nuovo") return "Il codice amico vale solo per chi si registra per la prima volta: il profilo è pronto lo stesso.";
  return null;
}
