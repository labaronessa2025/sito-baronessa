// Carrello dell'app clienti: regole pure, senza DOM né memoria del browser.
// Stesse regole e stessi risultati di supabase/app/_shared/logica.ts (controllati in carrello_test.ts).
// Denaro in centesimi interi; quantità in millesimi di unità (0,5 kg = 500, 1 pezzo = 1000).

export const MAX_QTA_MILLI = 50000;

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

/**
 * Aggiunge o toglie un passo. A zero la voce sparisce; oltre il massimo resta ferma. Non modifica l'originale.
 * @param {Record<string, any>} carrello
 * @param {{ id: string; unita: string; prezzoCent: number }} prodotto
 * @param {1 | -1} direzione
 * @returns {Record<string, any>}
 */
export function cambia(carrello, prodotto, direzione) {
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
 * Allinea il carrello al catalogo: toglie i prodotti assenti o non disponibili, aggiorna i prezzi visti.
 * @param {Record<string, any>} carrello
 * @param {{ id: string; prezzoCent: number; disponibile: boolean }[]} prodotti
 * @returns {{ carrello: Record<string, any>; rimossi: string[]; cambiati: string[] }}
 */
export function riconcilia(carrello, prodotti) {
  const perId = new Map(prodotti.map((p) => [p.id, p]));
  /** @type {Record<string, any>} */
  const nuovo = {};
  const rimossi = [], cambiati = [];
  for (const [id, voce] of Object.entries(carrello)) {
    const p = perId.get(id);
    if (!p || !p.disponibile) {
      rimossi.push(id);
      continue;
    }
    if (p.prezzoCent !== voce.prezzoVistoCent) cambiati.push(id);
    nuovo[id] = { ...voce, prezzoVistoCent: p.prezzoCent };
  }
  return { carrello: nuovo, rimossi, cambiati };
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
 * Corpo di POST /ordine. Indirizzo e comune solo per la consegna.
 * @param {Record<string, any>} carrello
 * @param {{ idem: string; modalita: string; data: string; fascia: string; indirizzo?: string; comune?: string; pagamento: string; note?: string }} dati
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
  corpo.righe = Object.entries(carrello).map(([prodottoId, v]) => ({
    prodottoId,
    qtaMilli: v.qtaMilli,
    prezzoVistoCent: v.prezzoVistoCent,
    nota: String(v.nota ?? "").trim(),
    accettaSostituzione: v.accettaSostituzione !== false,
  }));
  return corpo;
}
