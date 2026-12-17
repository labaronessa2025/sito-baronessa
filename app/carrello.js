// Carrello dell'app clienti: regole pure, senza DOM né memoria del browser.
// Stesse regole e stessi risultati di supabase/app/_shared/logica.ts (controllati in carrello_test.ts).
// Denaro in centesimi interi; quantità in millesimi di unità (0,5 kg = 500, 1 pezzo = 1000).

export const MAX_QTA_MILLI = 50000;
export const MAX_PEZZI = 50;

/** @param {string} unita */
export function passoMilli(unita) {
  return unita === "kg" ? 500 : 1000;
}

/** @param {number} prezzoCent @param {number} qtaMilli */
export function importoCent(prezzoCent, qtaMilli) {
  return Math.round(prezzoCent * qtaMilli / 1000);
}

/** @param {number} cent */
export function formatoPrezzo(cent) {
  const e = Math.floor(cent / 100);
  const c = String(cent % 100).padStart(2, "0");
  return `${e},${c} €`;
}

const PLURALE = { pezzo: "pezzi", mazzo: "mazzi", vaschetta: "vaschette", busta: "buste", bicchiere: "bicchieri" };

/** @param {number} qtaMilli @param {string} unita */
export function quantitaTesto(qtaMilli, unita) {
  const numero = String(qtaMilli / 1000).replace(".", ",");
  if (unita === "kg") return `${numero} kg`;
  return `${numero} ${qtaMilli === 1000 ? unita : PLURALE[/** @type {keyof PLURALE} */ (unita)]}`;
}

// ------------------------------------------------------------------ prodotti a pezzi pagati al kg
// Un prodotto con `pesoMedioG` (grammi di un pezzo) si ordina a pezzi e si paga al kg: la voce del carrello tiene `pezzi`
// e, per i conti, i kg stimati in `qtaMilli` (pezzi × peso medio). Stesse regole di logica.ts (carrello_test.ts).

/** @param {{ pesoMedioG?: number | null }} p */
export const aPezzi = (p) => typeof p.pesoMedioG === "number" && p.pesoMedioG > 0;

/** Al massimo 50 pezzi e al massimo 50 kg stimati per riga. @param {number} pesoMedioG */
export function pezziMassimi(pesoMedioG) {
  return Math.min(MAX_PEZZI, Math.floor(MAX_QTA_MILLI / pesoMedioG));
}

/** Kg arrotondati al decimo, all'italiana: 4400 → "4,4". @param {number} qtaMilli */
export function kgCirca(qtaMilli) {
  return String(Math.round(qtaMilli / 100) / 10).replace(".", ",");
}

/**
 * "2 pezzi (circa 4,4 kg)" per una riga a pezzi, altrimenti come quantitaTesto.
 * @param {number} qtaMilli @param {string} unita @param {number | null | undefined} pezzi
 */
export function quantitaRigaTesto(qtaMilli, unita, pezzi) {
  if (pezzi) return `${pezzi} ${pezzi === 1 ? "pezzo" : "pezzi"} (circa ${kgCirca(qtaMilli)} kg)`;
  return quantitaTesto(qtaMilli, unita);
}

/** "1 pezzo", "2 pezzi". @param {number} n */
export const pezziTesto = (n) => `${n} ${n === 1 ? "pezzo" : "pezzi"}`;

/**
 * Aggiunge o toglie un passo (un pezzo per i prodotti a pezzi). A zero la voce sparisce; oltre il massimo resta ferma.
 * Non modifica l'originale.
 * @param {Record<string, any>} carrello
 * @param {{ id: string; unita: string; prezzoCent: number; pesoMedioG?: number | null }} prodotto
 * @param {1 | -1} direzione
 * @returns {Record<string, any>}
 */
export function cambia(carrello, prodotto, direzione) {
  if (aPezzi(prodotto)) return cambiaPezzi(carrello, prodotto, direzione);
  const voce = carrello[prodotto.id];
  const qta = (voce ? voce.qtaMilli : 0) + direzione * passoMilli(prodotto.unita);
  const nuovo = { ...carrello };
  if (qta <= 0) {
    delete nuovo[prodotto.id];
    return nuovo;
  }
  if (qta > MAX_QTA_MILLI) return nuovo;
  nuovo[prodotto.id] = voce
    ? { ...voce, qtaMilli: qta }
    : { qtaMilli: qta, prezzoVistoCent: prodotto.prezzoCent, nota: "", accettaSostituzione: true };
  return nuovo;
}

/**
 * @param {Record<string, any>} carrello
 * @param {{ id: string; prezzoCent: number; pesoMedioG?: number | null }} prodotto
 * @param {1 | -1} direzione
 */
function cambiaPezzi(carrello, prodotto, direzione) {
  const peso = /** @type {number} */ (prodotto.pesoMedioG);
  const voce = carrello[prodotto.id];
  const pezzi = (Number.isInteger(voce?.pezzi) ? voce.pezzi : 0) + direzione;
  const nuovo = { ...carrello };
  if (pezzi <= 0) {
    delete nuovo[prodotto.id];
    return nuovo;
  }
  if (pezzi > pezziMassimi(peso)) return nuovo;
  nuovo[prodotto.id] = voce
    ? { ...voce, pezzi, qtaMilli: pezzi * peso }
    : { pezzi, qtaMilli: pezzi * peso, prezzoVistoCent: prodotto.prezzoCent, nota: "", accettaSostituzione: true };
  return nuovo;
}

/**
 * Voce allineata a come il prodotto si vende oggi. Un carrello salvato quando il prodotto si vendeva a peso diventa a
 * pezzi col numero di pezzi più vicino ai kg chiesti (almeno 1, al massimo il consentito); al contrario, i kg stimati
 * diventano il multiplo del passo più vicino (almeno un passo, al massimo 50). Se il peso medio cambia, i pezzi restano
 * e si ricalcolano i kg. `convertita` dice se il cliente deve ricontrollare la quantità.
 * @param {Record<string, any>} voce @param {{ unita: string; pesoMedioG?: number | null }} p
 * @returns {{ voce: Record<string, any>; convertita: boolean }}
 */
function allineaVoce(voce, p) {
  const haPezzi = Number.isInteger(voce.pezzi) && voce.pezzi >= 1;
  if (aPezzi(p)) {
    const peso = /** @type {number} */ (p.pesoMedioG);
    const massimo = pezziMassimi(peso);
    const voluti = haPezzi ? voce.pezzi : Math.round((Number(voce.qtaMilli) || 0) / peso);
    const pezzi = Math.min(massimo, Math.max(1, voluti));
    return { voce: { ...voce, pezzi, qtaMilli: pezzi * peso }, convertita: !haPezzi || pezzi !== voce.pezzi };
  }
  if (!haPezzi && !("pezzi" in voce)) return { voce, convertita: false };
  const passo = passoMilli(p.unita);
  const qta = Math.min(MAX_QTA_MILLI, Math.max(passo, Math.round((Number(voce.qtaMilli) || 0) / passo) * passo));
  const { pezzi: _via, ...resto } = voce;
  return { voce: { ...resto, qtaMilli: qta }, convertita: true };
}

/**
 * Allinea il carrello al catalogo: toglie i prodotti assenti o non disponibili, aggiorna i prezzi visti, converte le
 * voci di un prodotto passato da «a peso» ad «a pezzi» o viceversa (`convertiti`).
 * @param {Record<string, any>} carrello
 * @param {{ id: string; unita?: string; prezzoCent: number; disponibile: boolean; pesoMedioG?: number | null }[]} prodotti
 * @returns {{ carrello: Record<string, any>; rimossi: string[]; cambiati: string[]; convertiti: string[] }}
 */
export function riconcilia(carrello, prodotti) {
  const perId = new Map(prodotti.map((p) => [p.id, p]));
  /** @type {Record<string, any>} */
  const nuovo = {};
  const rimossi = [], cambiati = [], convertiti = [];
  for (const [id, voce] of Object.entries(carrello)) {
    const p = perId.get(id);
    if (!p || !p.disponibile) {
      rimossi.push(id);
      continue;
    }
    if (p.prezzoCent !== voce.prezzoVistoCent) cambiati.push(id);
    const a = allineaVoce(voce, { unita: p.unita ?? "kg", pesoMedioG: p.pesoMedioG });
    if (a.convertita) convertiti.push(id);
    nuovo[id] = { ...a.voce, prezzoVistoCent: p.prezzoCent };
  }
  return { carrello: nuovo, rimossi, cambiati, convertiti };
}

/**
 * Totale stimato ai prezzi del catalogo; le voci senza prodotto non contano.
 * @param {Record<string, any>} carrello
 * @param {{ id: string; prezzoCent: number }[]} prodotti
 */
export function totaleCent(carrello, prodotti) {
  const perId = new Map(prodotti.map((p) => [p.id, p]));
  let t = 0;
  for (const [id, voce] of Object.entries(carrello)) {
    const p = perId.get(id);
    if (p) t += importoCent(p.prezzoCent, voce.qtaMilli);
  }
  return t;
}

// ------------------------------------------------------------------ consegne del negozio (catalogo.consegne)

/**
 * La regola di consegna del comune nell'elenco del negozio; `null` se il negozio non consegna lì.
 * @param {{ comune: string; minimoCent: number; costoCent: number }[]} consegne @param {string} comune
 * @returns {{ comune: string; minimoCent: number; costoCent: number } | null}
 */
export function regolaConsegna(consegne, comune) {
  return consegne.find((c) => c.comune === comune) ?? null;
}

/**
 * Quanto manca al minimo, contando i soli prodotti (0 se basta). Il ritiro non ha minimo: lo decide chi chiama.
 * @param {number} totaleProdottiCent @param {{ minimoCent: number }} r
 */
export function mancaAlMinimo(totaleProdottiCent, r) {
  return Math.max(0, r.minimoCent - totaleProdottiCent);
}

/**
 * Il costo di consegna si paga solo con la consegna; ritiro o comune sconosciuto: 0.
 * @param {string} modalita @param {{ costoCent: number } | null} r
 */
export function costoConsegna(modalita, r) {
  return modalita === "consegna" && r ? r.costoCent : 0;
}

/**
 * Lo stesso testo con cui il server rifiuta un ordine sotto il minimo.
 * @param {string} comune @param {number} minimoCent @param {number} mancaCent
 */
export function testoMinimo(comune, minimoCent, mancaCent) {
  return `A ${comune} consegniamo da ${formatoPrezzo(minimoCent)}: Le mancano ${formatoPrezzo(mancaCent)}.`;
}

/**
 * Corpo di POST /ordine. Indirizzo e comune solo per la consegna; `buonoId` solo se il cliente ha scelto un buono
 * della tessera (uno solo).
 * @param {Record<string, any>} carrello
 * @param {{ idem: string; modalita: string; data: string; fascia: string; indirizzo?: string; comune?: string; pagamento: string; note?: string;
 *   buonoId?: string | null }} dati
 */
export function corpoOrdine(carrello, dati) {
  /** @type {Record<string, unknown>} */
  const corpo = { idem: dati.idem, modalita: dati.modalita, data: dati.data, fascia: dati.fascia };
  if (dati.modalita === "consegna") {
    corpo.indirizzo = (dati.indirizzo ?? "").trim();
    corpo.comune = dati.comune;
  }
  corpo.pagamento = dati.pagamento;
  corpo.note = (dati.note ?? "").trim();
  if (typeof dati.buonoId === "string" && dati.buonoId !== "") corpo.buonoId = dati.buonoId;
  // le righe a pezzi mandano i pezzi: i kg stimati li calcola il server dal peso medio
  corpo.righe = Object.entries(carrello).map(([prodottoId, v]) => ({
    prodottoId,
    ...(Number.isInteger(v.pezzi) ? { pezzi: v.pezzi } : { qtaMilli: v.qtaMilli }),
    prezzoVistoCent: v.prezzoVistoCent,
    nota: String(v.nota ?? "").trim(),
    accettaSostituzione: v.accettaSostituzione !== false,
  }));
  return corpo;
}
