// Vetrina del negozio nell'app clienti: scelta del negozio, volto e firma del saluto, testo del ritiro.
// Funzioni pure, senza DOM né memoria del browser (provate in vetrina_test.ts). Il negozio è quello che manda il
// server (catalogo.negozio, io.negozio): mai un valore inventato qui, mai il volto di un altro negozio.

export const LOGO = "img/logo.png";
// solo un file nostro nella cartella degli avatar, col nome del negozio: un indirizzo esterno, un percorso diverso
// o l'avatar di un altro negozio danno il logo (regola di Raffaele: mai il volto di un altro negozio)
const SIGLA = /^[a-z0-9-]+$/;
// l'unico negozio di cui c'è la foto del banco (img/banco.jpg)
const NEGOZIO_DEL_BANCO = "galatina";
// informativa di Galatina sul suo sito: vale solo per Galatina, se l'archivio non ne dà un'altra
const PRIVACY_PREDEFINITA = { negozio: "galatina", url: "https://baronessafrutta.it/privacy.html" };
const HTTPS = /^https:\/\/[^\s/?#]+[^\s]*$/;

/**
 * Quale negozio usare senza chiave. Uno solo acceso → quello; il salvato se è ancora acceso; altrimenti si chiede.
 * Nessuno acceso → nessuna scelta: il catalogo risponderà che l'app non è attiva.
 * @param {{ id: string }[]} negozi accesi, come li dà GET /negozi
 * @param {string | null} salvato
 * @returns {{ negozio: string | null; chiedi: boolean }}
 */
export function sceltaNegozio(negozi, salvato) {
  if (negozi.length === 0) return { negozio: null, chiedi: false };
  if (negozi.length === 1) return { negozio: negozi[0].id, chiedi: false };
  if (salvato && negozi.some((n) => n.id === salvato)) return { negozio: salvato, chiedi: false };
  return { negozio: null, chiedi: true };
}

/**
 * Volto del saluto: l'avatar solo se è esattamente img/avatar/<sigla del negozio>.png o .webp, altrimenti il logo.
 * @param {{ id?: string; avatar?: string | null } | null | undefined} n
 * @returns {{ tipo: "avatar" | "logo"; src: string }}
 */
export function voltoNegozio(n) {
  const id = n?.id;
  const a = n?.avatar;
  if (typeof id === "string" && SIGLA.test(id) && (a === `img/avatar/${id}.png` || a === `img/avatar/${id}.webp`)) {
    return { tipo: "avatar", src: a };
  }
  return { tipo: "logo", src: LOGO };
}

/**
 * La foto del banco (img/banco.jpg) è del negozio di Galatina: altrove la scheda «Negozio» resta senza foto.
 * @param {{ id?: string } | null | undefined} n
 */
export function fotoBanco(n) {
  return n?.id === NEGOZIO_DEL_BANCO;
}

/**
 * Informativa privacy del negozio: l'indirizzo che manda il server (`privacyUrl`), solo se https. Senza, Galatina usa
 * quella del suo sito; gli altri negozi nessuna (`null`: il collegamento non si mostra, mai l'informativa di un altro).
 * @param {{ id?: string; privacyUrl?: unknown } | null | undefined} n
 * @returns {string | null}
 */
export function indirizzoPrivacy(n) {
  const u = n?.privacyUrl;
  if (typeof u === "string" && HTTPS.test(u)) return u;
  return n?.id === PRIVACY_PREDEFINITA.negozio ? PRIVACY_PREDEFINITA.url : null;
}

/**
 * Una risposta del catalogo che chiede di scegliere il negozio: 400 con l'elenco di più negozi accesi.
 * Rete assente, 5xx o altri errori non portano mai alla scelta.
 * @param {{ ok: boolean; stato?: number; errore?: string; extra?: any }} r
 */
export function rispostaChiedeScelta(r) {
  return !r.ok && r.stato === 400 && Array.isArray(r.extra?.negozi) && r.extra.negozi.length > 1;
}

/**
 * Firma sotto il saluto: «Raffaele · Galatina».
 * @param {{ titolareNome: string; paese: string }} n
 */
export function firmaSaluto(n) {
  return `${n.titolareNome} · ${n.paese}`;
}

/**
 * Spiegazione del ritiro nel paese del negozio.
 * @param {{ paese: string }} n
 */
export function testoRitiro(n) {
  return `Lo prepariamo noi: passi in negozio a ${n.paese} nella fascia scelta.`;
}

/**
 * Percorso della foto di un prodotto, solo se l'id è nell'elenco delle foto approvate (foto-prodotti.js); altrimenti
 * `null` e l'app mostra la tessera con l'iniziale. Le foto sono per id prodotto e valgono per tutti i negozi.
 * @param {string} id
 * @param {string[]} elenco
 * @returns {string | null}
 */
export function percorsoFoto(id, elenco) {
  return elenco.includes(id) ? `img/prodotti/${id}.webp` : null;
}
