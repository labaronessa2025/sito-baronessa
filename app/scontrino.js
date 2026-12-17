// Lettura dello scontrino: dalle righe lette sul telefono (Apple Vision, formato RigaOcr) ai dati che servono alla
// tessera. JS puro, senza DOM: lo usano l'app, le prove e il controllo del Mac.
// RigaOcr = { testo, x, y, w, h, angoli: [tl, tr, br, bl] }, tutto in 0..1 con l'origine in alto a sinistra.
// Il numero di telefono stampato non esce mai di qui: le righe TEL si scartano prima di ogni altra lettura.

/** @typedef {[number, number]} Punto */
/** @typedef {{ testo: string, x: number, y: number, w: number, h: number, angoli: Punto[] }} RigaOcr */

// stesse due condizioni di telefono() in strumenti/ocr-righe.swift e nel plugin
const TELEFONO = /(^|\D)3\d{8,9}(\D|$)/;
const eTelefono = (/** @type {string} */ t) => /TEL/i.test(t) || TELEFONO.test(t);

// righe d'intestazione, tutte centrate sulla carta: danno la direzione «giù» e il suo verso
const TESTA_NOME = /LA\s*BARONESSA/i;
const TESTA_DOCUMENTO = /DOCUMENTO\s+COMMERCIALE/i;
const TESTA = [TESTA_NOME, /^(VIA|VIALE|PIAZZA|P\.ZZA|CORSO)\b/i, /^\d{5}\s/, /P\.?\s*IVA|PARTITA\s+IVA/i, TESTA_DOCUMENTO];

// etichette del blocco degli importi, una per riga stampata: danno il passo fra le righe
const ETICHETTE = [/^IVA\s*\d+\s*%/i, /^TOTALE\b/i, /^DI\s+CUI\s+IVA/i, /^PAGAMENTO\b/i, /^IMPORTO\s+PAGATO/i];
const TOTALE = /^TOTALE\b/i;
const PAGATO = /^IMPORTO\s+PAGATO/i;

/**
 * "27,40" | "0.00" | "1.234,50" → centesimi; altro → null. Solo il testo intero: "4%" o "12" non sono importi.
 * @param {string} testo
 */
export function importoCent(testo) {
  const t = String(testo ?? "").trim();
  let m = /^(\d{1,3}(?:\.\d{3})+),(\d{2})$/.exec(t); // 1.234,50
  if (m) return Number(m[1].replace(/\./g, "")) * 100 + Number(m[2]);
  m = /^(\d+)[.,](\d{2})$/.exec(t); // 27,40 oppure 0.00
  if (m) return Number(m[1]) * 100 + Number(m[2]);
  return null;
}

/**
 * Matricola del registratore: RT + 2 cifre + 3 lettere + 6 cifre. Vision legge a volte la T come 7, I o 1.
 * @param {string} t
 */
export function normalizzaMatricola(t) {
  const s = String(t ?? "").replace(/\s+/g, "").toUpperCase();
  const m = /^R[T7I1](\d{2})([A-Z]{3})(\d{6})$/.exec(s);
  return m ? `RT${m[1]}${m[2]}${m[3]}` : null;
}

/** @param {RigaOcr} r @returns {Punto} */
const centro = (r) => [r.x + r.w / 2, r.y + r.h / 2];

/**
 * Perpendicolare alla direzione di lettura delle righe date (somma dei lati alti tl→tr), ruotata di 90° in senso
 * orario (origine in alto). Null se la somma è nulla.
 * @param {RigaOcr[]} righe
 * @returns {Punto | null}
 */
function perpendicolare(righe) {
  let lx = 0, ly = 0;
  for (const r of righe) {
    const [tl, tr] = r.angoli;
    lx += tr[0] - tl[0];
    ly += tr[1] - tl[1];
  }
  const n = Math.hypot(lx, ly);
  return n > 0 ? [-ly / n, lx / n] : null;
}

/**
 * Verso «giù» della carta dall'intestazione (almeno 3 righe: nome, indirizzo, CAP e città, P.IVA, DOCUMENTO
 * COMMERCIALE), dalla riga «LA BARONESSA» a «DOCUMENTO COMMERCIALE». Null se l'intestazione non basta.
 * @param {RigaOcr[]} righe
 * @returns {Punto | null}
 */
function versoDallaTesta(righe) {
  const testa = righe.filter((r) => TESTA.some((re) => re.test(r.testo)));
  if (testa.length < 3) return null;
  let giu = perpendicolare(testa);
  if (!giu) return null;
  const nome = testa.find((r) => TESTA_NOME.test(r.testo));
  const documento = testa.find((r) => TESTA_DOCUMENTO.test(r.testo));
  if (nome && documento) {
    const [ax, ay] = centro(nome), [bx, by] = centro(documento);
    if ((bx - ax) * giu[0] + (by - ay) * giu[1] < 0) giu = [-giu[0], -giu[1]];
  }
  return giu;
}

/** @param {number[]} v */
function mediana(v) {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Totale sicuro o null. La direzione «giù» per le quote viene dalle righe del blocco degli importi (le etichette,
 * TOTALE compreso), non dall'intestazione, che può essere inclinata in modo diverso (carta piegata); l'intestazione
 * dà solo il verso. Ogni etichetta presente deve avere un suo importo, diverso da quelli delle altre, entro mezzo
 * passo e nello stesso ordine lungo la carta; il TOTALE deve essere netto (secondo importo almeno 1,5 volte più
 * lontano) e non oltre l'importo pagato. Qualunque conflitto → null (verifica), mai un totale a caso.
 * @param {RigaOcr[]} righe
 * @returns {number | null}
 */
function totaleSicuro(righe) {
  const verso = versoDallaTesta(righe);
  if (!verso) return null;
  const etichette = righe.filter((r) => ETICHETTE.some((re) => re.test(r.testo)));
  const t = etichette.find((r) => /TOTALE\s+COMPLESSIVO/i.test(r.testo)) ?? etichette.find((r) => TOTALE.test(r.testo));
  if (!t || etichette.length < 2) return null;
  let giu = perpendicolare(etichette);
  if (!giu) return null;
  if (giu[0] * verso[0] + giu[1] * verso[1] < 0) giu = [-giu[0], -giu[1]];
  const quota = (/** @type {RigaOcr} */ r) => { const [x, y] = centro(r); return x * giu[0] + y * giu[1]; };

  const conQuota = etichette.map((r) => ({ r, q: quota(r) })).sort((a, b) => a.q - b.q);
  const passo = mediana(conQuota.slice(1).map((e, i) => e.q - conQuota[i].q));
  if (!(passo > 0)) return null;
  const importi = righe.flatMap((r) => {
    const cent = importoCent(r.testo);
    return cent === null ? [] : [{ cent, q: quota(r) }];
  });

  // abbinamento coerente: ogni etichetta al suo importo più vicino, entro mezzo passo, tutti diversi e in ordine
  /** @type {Map<RigaOcr, { cent: number, q: number }>} */
  const coppie = new Map();
  let ultimo = -Infinity;
  for (const e of conQuota) {
    const vicini = importi.map((i) => ({ i, d: Math.abs(i.q - e.q) })).sort((a, b) => a.d - b.d);
    const primo = vicini[0];
    if (!primo || primo.d > 0.5 * passo) return null;
    if (primo.i.q <= ultimo) return null; // stesso importo di un'altra etichetta, o ordine rovesciato
    ultimo = primo.i.q;
    if (e.r === t) {
      const secondo = vicini[1];
      if (secondo && !(secondo.d >= 1.5 * primo.d && secondo.d > primo.d)) return null;
    }
    coppie.set(e.r, primo.i);
  }
  const totale = /** @type {{ cent: number }} */ (coppie.get(t)).cent;
  const p = etichette.find((r) => PAGATO.test(r.testo));
  if (p && totale > /** @type {{ cent: number }} */ (coppie.get(p)).cent) return null;
  return totale;
}

/** @param {string[]} testi */
function partitaIva(testi) {
  for (const t of testi) {
    const m = /(?:P\.?\s*IVA|PARTITA\s+IVA)\s*[:.]?\s*(?:IT)?\s*([\d .]{11,})/i.exec(t);
    if (!m) continue;
    const cifre = m[1].replace(/\D/g, "");
    if (cifre.length === 11) return cifre;
  }
  return null;
}

/** @param {string[]} testi */
function numeroDocumento(testi) {
  for (const t of testi) {
    const m = /DOC\.?\s*N\.?\s*[:.°]?\s*(\d{1,6})\s*-\s*(\d{1,6})(?!\d)/i.exec(t);
    if (m) return `${m[1]}-${m[2]}`;
  }
  return null;
}

/** @param {string[]} testi @returns {{ data: string | null, ora: string | null }} */
function dataOra(testi) {
  const DATA = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/g;
  const ORA = /(?<![\d/.-])([01]?\d|2[0-3])[:.]([0-5]\d)(?![\d/.-])/;
  let data = null, ora = null;
  for (const t of testi) {
    for (const m of t.matchAll(DATA)) {
      const g = Number(m[1]), mese = Number(m[2]);
      const anno = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
      if (mese < 1 || mese > 12 || g < 1 || g > new Date(Date.UTC(anno, mese, 0)).getUTCDate()) continue;
      data = `${anno}-${String(mese).padStart(2, "0")}-${String(g).padStart(2, "0")}`;
      const dopo = ORA.exec(t.slice((m.index ?? 0) + m[0].length));
      if (dopo) ora = `${dopo[1].padStart(2, "0")}:${dopo[2]}`;
      break;
    }
    if (data) break;
  }
  if (data && !ora) {
    for (const t of testi) {
      const m = ORA.exec(t.replace(/(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}(?!\d)/g, " "));
      if (m) { ora = `${m[1].padStart(2, "0")}:${m[2]}`; break; }
    }
  }
  return { data, ora };
}

/** @param {string[]} testi */
function matricola(testi) {
  for (const t of testi) {
    for (const pezzo of [t, ...t.split(/\s+/)]) {
      const m = normalizzaMatricola(pezzo);
      if (m) return m;
    }
  }
  return null;
}

/**
 * Dalle righe lette ai dati dello scontrino. `certo` è vero solo con partita IVA, numero, data e totale, e il totale
 * c'è solo se l'abbinamento con «TOTALE COMPLESSIVO» è sicuro (mai «IMPORTO PAGATO» né una riga prodotto).
 * @param {RigaOcr[]} righe
 */
export function leggiScontrino(righe) {
  const buone = (Array.isArray(righe) ? righe : [])
    .filter((r) => r && typeof r.testo === "string" && !eTelefono(r.testo));
  const testi = buone.map((r) => r.testo.trim());
  const piva = partitaIva(testi);
  const numero = numeroDocumento(testi);
  const { data, ora } = dataOra(testi);
  const totaleCent = totaleSicuro(buone.filter((r) => Array.isArray(r.angoli) && r.angoli.length === 4));
  return {
    partitaIva: piva,
    matricola: matricola(testi),
    numero,
    data,
    ora,
    totaleCent,
    certo: piva !== null && numero !== null && data !== null && totaleCent !== null,
  };
}
