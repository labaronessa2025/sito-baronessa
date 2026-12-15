// Contenuti della sezione Negozio: ricette, stagionalità e conservazione, saluti, laboratorio. Solo dati, senza funzioni.
// Scritti per La Baronessa e approvati da Raffaele prima della pubblicazione. Regole: niente prezzi, dare del Lei, niente
// emoji. Gli id dei prodotti sono quelli del catalogo (controllati in contenuti_test.ts).
// Ingredienti: `quantita` è già nell'unità del carrello (kg in millesimi a passi di 500, le altre unità a numero di pezzi);
// `dose` è come la dice la ricetta. Un ingrediente fuori catalogo (olio, sale, pasta) ha `prodottoId: null` e
// `quantita: null`: si mostra e non si aggiunge mai.

/**
 * @typedef {{ prodottoId: string | null; testo: string; dose: string; quantita: number | null }} Ingrediente
 * @typedef {{ id: string; titolo: string; foto: string; mesi: number[]; porzioni: number; ingredienti: Ingrediente[]; passi: string[] }} Ricetta
 */

/** @param {string} testo @param {string} dose @returns {Ingrediente} */
const fuori = (testo, dose = "q.b.") => ({ prodottoId: null, testo, dose, quantita: null });
/** @param {string} prodottoId @param {string} testo @param {string} dose @param {number} quantita @returns {Ingrediente} */
const dal = (prodottoId, testo, dose, quantita) => ({ prodottoId, testo, dose, quantita });
const OLIO = fuori("olio extravergine d'oliva");
const SALE = fuori("sale");

/** @type {Ricetta[]} */
export const RICETTE = [
  {
    id: "orecchiette-cime-di-rapa",
    titolo: "Orecchiette con le cime di rapa",
    foto: "img/ricette/orecchiette-cime-di-rapa.webp",
    mesi: [11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("cime-di-rapa", "cime di rapa", "1 kg", 1000),
      dal("aglio", "aglio", "2 spicchi", 1),
      dal("peperoncini", "peperoncino", "1", 1),
      fuori("orecchiette", "350 g"),
      fuori("salsiccia", "300 g"),
      OLIO,
      SALE,
    ],
    passi: [
      "Pulisca le cime di rapa: tenga le foglie più tenere e le cimette, tolga i gambi duri e le lavi bene.",
      "Porti a bollore abbondante acqua salata e vi cuocia le cime di rapa per circa 5 minuti.",
      "Aggiunga le orecchiette nella stessa acqua e le cuocia insieme alle verdure per il tempo indicato sulla confezione.",
      "Nel frattempo scaldi in una padella ampia l'olio con l'aglio a fettine e il peperoncino, senza farli bruciare. Unisca la salsiccia sbriciolata, senza budello, e la rosoli per 8-10 minuti finché è dorata.",
      "Scoli pasta e cime di rapa, le versi nella padella con la salsiccia e le salti per un minuto. Serva subito con un filo d'olio a crudo.",
    ],
  },
  {
    id: "minestra-di-verdure",
    titolo: "Minestra di verdure",
    foto: "img/ricette/minestra-di-verdure.webp",
    mesi: [10, 11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("minestrone-pulito-e-tagliato", "minestrone del laboratorio, già lavato", "1 kg", 1000),
      fuori("cipolla dorata", "1"),
      dal("prezzemolo", "prezzemolo", "un ciuffo", 1),
      OLIO,
      SALE,
      fuori("formaggio grattugiato (facoltativo)"),
    ],
    passi: [
      "Triti la cipolla e la faccia appassire in una pentola capiente con tre cucchiai d'olio, a fuoco dolce.",
      "Aggiunga il minestrone del laboratorio, già lavato, e lo lasci insaporire per qualche minuto mescolando.",
      "Copra con circa un litro e mezzo d'acqua calda, sali e cuocia a fuoco medio per 35-40 minuti, finché le verdure sono morbide.",
      "Spenga, aggiunga il prezzemolo tritato e un filo d'olio a crudo. Se gradisce, completi con formaggio grattugiato.",
    ],
  },
  {
    id: "insalata-di-arance",
    titolo: "Insalata di arance e finocchi",
    foto: "img/ricette/insalata-di-arance.webp",
    mesi: [12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("arance-navel", "arance", "4", 1000),
      dal("finocchi", "finocchio", "1 grande, circa 500 g", 500),
      fuori("cipolla rossa", "mezza"),
      fuori("olive nere", "una manciata"),
      OLIO,
      fuori("sale e pepe"),
    ],
    passi: [
      "Sbucci le arance al vivo, togliendo anche la pellicina bianca, e le tagli a fette.",
      "Lavi il finocchio, tolga le foglie esterne più dure e lo affetti sottile. Tagli la cipolla ad anelli sottili.",
      "Disponga arance, finocchio e cipolla in un piatto da portata e aggiunga le olive.",
      "Condisca con olio, sale e pepe poco prima di servire.",
    ],
  },
  {
    id: "pittule-al-cavolfiore",
    titolo: "Pittule con il cavolfiore",
    foto: "img/ricette/pittule-al-cavolfiore.webp",
    mesi: [11, 12, 1],
    porzioni: 6,
    ingredienti: [
      dal("cavolfiore", "cavolfiore", "mezzo, circa 500 g", 500),
      fuori("farina 00", "500 g"),
      fuori("lievito di birra", "12 g"),
      fuori("acqua tiepida", "circa 400 ml"),
      fuori("sale", "10 g"),
      fuori("olio per friggere"),
    ],
    passi: [
      "Divida il cavolfiore in cimette piccole, le lavi e le sbollenti per 5 minuti in acqua salata. Le scoli e le lasci raffreddare.",
      "Sciolga il lievito in un po' d'acqua tiepida. In una ciotola grande unisca la farina, il lievito e il resto dell'acqua poco alla volta, poi il sale: deve venire un impasto morbido e appiccicoso.",
      "Lo lavori con la mano per qualche minuto, aggiunga le cimette, copra la ciotola e lasci lievitare in un luogo tiepido finché raddoppia, circa due ore.",
      "Scaldi abbondante olio in una pentola dai bordi alti. Con un cucchiaio bagnato prenda piccole porzioni di impasto e le faccia scivolare nell'olio.",
      "Le giri finché sono dorate da ogni lato, le scoli su carta assorbente e le serva calde.",
    ],
  },
  {
    id: "cavolfiore-in-padella",
    titolo: "Cavolfiore in padella con le olive",
    foto: "img/ricette/cavolfiore-in-padella.webp",
    mesi: [11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("cavolfiore", "cavolfiore", "1, circa 1 kg", 1000),
      dal("aglio", "aglio", "1 spicchio", 1),
      dal("prezzemolo", "prezzemolo", "un ciuffo", 1),
      fuori("olive nere", "una manciata"),
      OLIO,
      SALE,
    ],
    passi: [
      "Divida il cavolfiore in cimette e le lavi.",
      "Le sbollenti in acqua salata per 5 minuti e le scoli: devono restare sode.",
      "In una padella larga scaldi l'olio con lo spicchio d'aglio, aggiunga le cimette e le lasci rosolare a fuoco medio per 10-15 minuti, girandole di tanto in tanto.",
      "Unisca le olive negli ultimi minuti, aggiusti di sale e finisca con il prezzemolo tritato.",
    ],
  },
  {
    id: "finocchi-gratinati",
    titolo: "Finocchi gratinati al forno",
    foto: "img/ricette/finocchi-gratinati.webp",
    mesi: [11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("finocchi", "finocchi", "2 grandi, circa 1 kg", 1000),
      fuori("pangrattato", "3 cucchiai"),
      fuori("formaggio grattugiato", "3 cucchiai"),
      OLIO,
      fuori("sale e pepe"),
    ],
    passi: [
      "Lavi i finocchi, tolga le foglie esterne più dure e li tagli a spicchi.",
      "Li sbollenti per 5-6 minuti in acqua salata e li scoli bene.",
      "Li disponga in una teglia unta d'olio e li cosparga di pangrattato e formaggio. Aggiunga sale, pepe e un filo d'olio.",
      "Inforni a 200 gradi per circa 20 minuti, finché la superficie è dorata.",
    ],
  },
  {
    id: "verza-e-patate",
    titolo: "Verza e patate",
    foto: "img/ricette/verza-e-patate.webp",
    mesi: [11, 12, 1, 2],
    porzioni: 4,
    ingredienti: [
      dal("cavolo-verza", "verza", "mezza, circa 1 kg", 1000),
      fuori("patate", "500 g"),
      fuori("cipolla dorata", "1"),
      OLIO,
      SALE,
      fuori("pepe (facoltativo)"),
    ],
    passi: [
      "Lavi la verza, tolga le foglie esterne e la costa centrale più dura e la tagli a strisce.",
      "Peli le patate e le tagli a tocchetti.",
      "In una pentola faccia appassire la cipolla affettata con l'olio, poi aggiunga verza e patate.",
      "Unisca un bicchiere d'acqua, sali, copra e cuocia a fuoco basso per circa 30 minuti, mescolando ogni tanto, finché le patate sono morbide.",
      "Serva con un filo d'olio a crudo e, se gradisce, una macinata di pepe.",
    ],
  },
  {
    id: "cicoria-ripassata",
    titolo: "Cicoria ripassata in padella",
    foto: "img/ricette/cicoria-ripassata.webp",
    mesi: [11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("cicoria-otrantina", "cicoria", "1 kg", 1000),
      dal("aglio", "aglio", "2 spicchi", 1),
      dal("peperoncini", "peperoncino", "1", 1),
      OLIO,
      SALE,
    ],
    passi: [
      "Pulisca la cicoria togliendo le foglie rovinate e la parte dura delle radici, poi la lavi in più acque.",
      "La lessi in abbondante acqua salata per 8-10 minuti e la scoli, strizzandola leggermente.",
      "In una padella scaldi l'olio con l'aglio e il peperoncino, aggiunga la cicoria e la ripassi per 5 minuti a fuoco vivace.",
      "Aggiusti di sale e la serva calda o tiepida.",
    ],
  },
  {
    id: "lampascioni-all-olio",
    titolo: "Lampascioni lessi con olio e aceto",
    foto: "img/ricette/lampascioni-all-olio.webp",
    mesi: [12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("lampascioni", "lampascioni", "500 g", 500),
      dal("prezzemolo", "prezzemolo (facoltativo)", "un ciuffo", 1),
      fuori("aceto di vino"),
      OLIO,
      fuori("sale e pepe"),
    ],
    passi: [
      "Tolga ai lampascioni la radice e le foglie esterne più dure, li lavi e incida una piccola croce alla base.",
      "Li lasci in acqua fredda per qualche ora, cambiandola un paio di volte: così perdono parte dell'amaro.",
      "Li lessi in abbondante acqua salata per 20-30 minuti, finché sono teneri, e li scoli.",
      "Li condisca ancora tiepidi con olio, aceto, sale, pepe e, se gradisce, prezzemolo tritato.",
    ],
  },
  {
    id: "vellutata-di-zucca",
    titolo: "Vellutata di zucca",
    foto: "img/ricette/vellutata-di-zucca.webp",
    mesi: [10, 11, 12],
    porzioni: 4,
    ingredienti: [
      dal("zucca", "zucca", "1 kg", 1000),
      dal("patate-dolci-americane", "patata dolce", "1, circa 500 g", 500),
      fuori("cipolla dorata", "1"),
      dal("rosmarino", "rosmarino", "un rametto", 1),
      fuori("brodo vegetale o acqua", "circa 1 litro"),
      OLIO,
      SALE,
    ],
    passi: [
      "Sbucci la zucca, tolga semi e filamenti e la tagli a cubetti. Peli e tagli a cubetti anche la patata dolce.",
      "In una pentola faccia appassire la cipolla tritata con due cucchiai d'olio.",
      "Aggiunga zucca e patata dolce e le lasci insaporire. Copra a filo con brodo o acqua calda e cuocia per circa 25 minuti.",
      "Frulli tutto fino a ottenere una crema liscia e aggiusti di sale.",
      "Serva con un filo d'olio e qualche ago di rosmarino.",
    ],
  },
  {
    id: "pasta-e-broccoli",
    titolo: "Pasta e broccoli",
    foto: "img/ricette/pasta-e-broccoli.webp",
    mesi: [11, 12, 1, 2, 3],
    porzioni: 4,
    ingredienti: [
      dal("broccoli", "broccoli", "1 kg", 1000),
      dal("aglio", "aglio", "2 spicchi", 1),
      dal("peperoncini", "peperoncino (facoltativo)", "1", 1),
      fuori("pasta corta", "350 g"),
      OLIO,
      SALE,
      fuori("formaggio grattugiato (facoltativo)"),
    ],
    passi: [
      "Divida i broccoli in cimette e le lavi. I gambi teneri si possono pelare e tagliare a pezzetti.",
      "Li cuocia in abbondante acqua salata per 5 minuti, poi butti la pasta nella stessa acqua.",
      "Intanto scaldi l'olio in una padella con l'aglio e il peperoncino.",
      "Scoli pasta e broccoli tenendo da parte un mestolo d'acqua di cottura e li salti in padella, schiacciando un po' i broccoli fino a formare una crema.",
      "Serva con un filo d'olio a crudo e, se gradisce, formaggio grattugiato.",
    ],
  },
  {
    id: "macedonia-d-inverno",
    titolo: "Macedonia d'inverno",
    foto: "img/ricette/macedonia-d-inverno.webp",
    mesi: [11, 12, 1, 2],
    porzioni: 4,
    ingredienti: [
      dal("clementine", "clementine", "4", 500),
      dal("kiwi", "kiwi", "3", 500),
      dal("mele-fuji", "mele", "2", 500),
      dal("pere-abate", "pere", "2", 500),
      dal("melagrana", "melagrana", "1 grande, circa 500 g", 500),
      fuori("limone", "il succo di 1"),
      fuori("zucchero (facoltativo)", "1 cucchiaio"),
    ],
    passi: [
      "Lavi la frutta. Sbucci clementine e kiwi, divida le clementine a spicchi e tagli i kiwi a rondelle.",
      "Tagli mele e pere a cubetti, con o senza buccia, e le bagni subito con il succo di limone perché non anneriscano.",
      "Sgrani la melagrana e unisca i chicchi al resto della frutta.",
      "Mescoli delicatamente, aggiunga lo zucchero se lo desidera e lasci riposare in frigo per mezz'ora prima di servire.",
    ],
  },
];

// ------------------------------------------------------------------ stagionalità e conservazione
// Mesi in cui il prodotto è di stagione (tutto l'anno per quelli che ci sono sempre, come cipolle, carote ed erbe) e un
// consiglio di conservazione generico. Fra «Di stagione» non compaiono mai quelli di tutto l'anno, i pronti del
// laboratorio e la frutta esotica d'importazione (senza mesi): il loro consiglio si legge nella scheda del prodotto.
// Nessuna provenienza: quella la scrive il titolare nel banco.
/** @type {number[]} */
const IMPORTAZIONE = [];
const TUTTO_ANNO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const INVERNO = [10, 11, 12, 1, 2, 3]; // cavoli, cicorie, finocchi e simili
const ESTATE = [6, 7, 8, 9];
const MELE = [9, 10, 11, 12, 1, 2, 3, 4];
const PERE = [9, 10, 11, 12, 1, 2];
const UVA = [8, 9, 10];

const FOGLIA = "In frigo nel cassetto delle verdure, in un sacchetto per alimenti. Meglio consumarla entro 2-3 giorni.";
const FOGLIE = "In frigo nel cassetto delle verdure, in un sacchetto per alimenti. Meglio consumarle entro 2-3 giorni.";
const CASSETTO_SETTIMANA = "In frigo nel cassetto delle verdure, fino a una settimana.";
const CASSETTO_5 = "In frigo nel cassetto delle verdure, fino a 5 giorni.";
const MELA = "In frigo nel cassetto o in un luogo fresco, fino a due settimane. Le tenga lontane dalla frutta che deve ancora maturare.";
const PERA = "A temperatura ambiente finché maturano, poi in frigo nel cassetto per pochi giorni.";
const GRAPPOLO = "In frigo, senza lavarla: si lava solo prima di mangiarla. Fino a 4-5 giorni.";
const BACCHE = "In frigo nella loro vaschetta, senza lavarle: si lavano solo prima di mangiarle. Meglio entro 2-3 giorni.";
const AGRUME = "In un luogo fresco o in frigo nel cassetto, fino a due settimane.";
const CIPOLLA = "In un luogo fresco, asciutto e areato, lontano dalle patate. Una volta tagliata, in frigo coperta.";
const POMODORO = "A temperatura ambiente, lontano dal sole: in frigo perdono sapore. Maturi, vanno consumati in pochi giorni.";
const PEPERONE = "In frigo nel cassetto delle verdure, fino a una settimana.";
const ERBA_TENERA = "In frigo, avvolta in carta da cucina leggermente umida, per qualche giorno.";
const ERBA_LEGNOSA = "In frigo, avvolto in carta da cucina, fino a due settimane. Si può anche far seccare all'aria.";
const ZUCCA = "Intera, in un luogo fresco e asciutto anche per settimane. Tagliata, in frigo coperta con pellicola per 4-5 giorni.";

/** @type {Record<string, { mesi: number[]; conservazione: string }>} */
export const STAGIONI = {
  // frutta
  "ananas": { mesi: IMPORTAZIONE, conservazione: "A temperatura ambiente, lontano dal sole. Una volta tagliato, in frigo coperto per 2-3 giorni." },
  "arance-navel": { mesi: [11, 12, 1, 2, 3, 4], conservazione: AGRUME },
  "avocado": { mesi: IMPORTAZIONE, conservazione: "A temperatura ambiente finché cede leggermente al tatto, poi in frigo per pochi giorni." },
  "banane": { mesi: IMPORTAZIONE, conservazione: "A temperatura ambiente, lontano dal sole: in frigo la buccia annerisce." },
  "cachi-vaniglia": { mesi: [10, 11, 12], conservazione: "A temperatura ambiente per qualche giorno o in frigo nel cassetto, fino a una settimana." },
  "castagne": { mesi: [10, 11, 12], conservazione: "In frigo in un sacchetto di carta, fino a una settimana." },
  "clementine": { mesi: [11, 12, 1, 2], conservazione: "In un luogo fresco o in frigo nel cassetto, fino a una settimana." },
  "fichi-d-india": { mesi: [8, 9, 10], conservazione: "In frigo nel cassetto, fino a 3-4 giorni. Li maneggi con attenzione per le spine." },
  "fragole": { mesi: [3, 4, 5, 6], conservazione: BACCHE },
  "frutti-di-bosco": { mesi: ESTATE, conservazione: BACCHE },
  "kiwi": { mesi: [11, 12, 1, 2, 3, 4], conservazione: "A temperatura ambiente per farli maturare, poi in frigo nel cassetto, fino a due settimane." },
  "lamponi": { mesi: ESTATE, conservazione: BACCHE },
  "lime": { mesi: IMPORTAZIONE, conservazione: "In frigo nel cassetto, fino a due settimane." },
  "limoni": { mesi: TUTTO_ANNO, conservazione: AGRUME },
  "mango": { mesi: IMPORTAZIONE, conservazione: "A temperatura ambiente finché profuma e cede al tatto. Maturo, in frigo per 2-3 giorni." },
  "melagrana": { mesi: [9, 10, 11, 12], conservazione: "Intera, in un luogo fresco e asciutto o in frigo, anche per qualche settimana. I chicchi sgranati, in frigo per 2-3 giorni." },
  "mele-annurca": { mesi: [10, 11, 12, 1, 2, 3], conservazione: MELA },
  "mele-fuji": { mesi: MELE, conservazione: MELA },
  "mele-gala": { mesi: MELE, conservazione: MELA },
  "mele-golden": { mesi: MELE, conservazione: MELA },
  "mele-granny-smith": { mesi: MELE, conservazione: MELA },
  "mele-pink-lady": { mesi: MELE, conservazione: MELA },
  "mele-stark-red-delicious": { mesi: MELE, conservazione: MELA },
  "melone-giallo": { mesi: [7, 8, 9, 10, 11, 12], conservazione: "Intero, in un luogo fresco e asciutto. Tagliato, in frigo coperto per 2-3 giorni." },
  "melone-retato": { mesi: ESTATE, conservazione: "Intero a temperatura ambiente finché profuma. Tagliato, in frigo coperto per 2-3 giorni." },
  "mirtilli": { mesi: ESTATE, conservazione: "In frigo nella loro vaschetta, senza lavarli: si lavano solo prima di mangiarli. Fino a 5 giorni." },
  "more": { mesi: [7, 8, 9], conservazione: BACCHE },
  "pere-abate": { mesi: PERE, conservazione: PERA },
  "pere-conference": { mesi: PERE, conservazione: PERA },
  "pere-decana": { mesi: PERE, conservazione: PERA },
  "pere-kaiser": { mesi: PERE, conservazione: PERA },
  "pere-williams": { mesi: [7, 8, 9], conservazione: PERA },
  "pompelmo": { mesi: [11, 12, 1, 2, 3, 4], conservazione: AGRUME },
  "prugne-susine": { mesi: ESTATE, conservazione: "Ancora sode, a temperatura ambiente. Mature, in frigo nel cassetto per 3-4 giorni." },
  "ribes": { mesi: [6, 7, 8], conservazione: BACCHE },
  "uva-bianca": { mesi: UVA, conservazione: GRAPPOLO },
  "uva-italia": { mesi: [8, 9, 10, 11], conservazione: GRAPPOLO },
  "uva-nera": { mesi: UVA, conservazione: GRAPPOLO },
  "uva-regina": { mesi: UVA, conservazione: GRAPPOLO },
  "uva-senza-semi": { mesi: UVA, conservazione: GRAPPOLO },
  // verdura
  "aglio": { mesi: TUTTO_ANNO, conservazione: "In un luogo fresco, asciutto e buio, fuori dal frigo." },
  "agretti": { mesi: [3, 4, 5], conservazione: "In frigo nel cassetto, avvolti in carta da cucina umida. Meglio consumarli entro 2-3 giorni." },
  "asparagi": { mesi: [3, 4, 5], conservazione: "In frigo, in piedi in un dito d'acqua o avvolti in un panno umido, per 2-3 giorni." },
  "barbabietole": { mesi: [9, 10, 11, 12, 1, 2, 3], conservazione: "In frigo nel cassetto, fino a una settimana. Quelle già cotte vanno consumate entro pochi giorni." },
  "bietole": { mesi: [10, 11, 12, 1, 2, 3, 4, 5], conservazione: FOGLIE },
  "broccoli": { mesi: INVERNO, conservazione: "In frigo nel cassetto delle verdure, fino a 4-5 giorni." },
  "carote": { mesi: TUTTO_ANNO, conservazione: "In frigo nel cassetto, senza ciuffo, fino a due settimane." },
  "cavolfiore": { mesi: INVERNO, conservazione: CASSETTO_SETTIMANA },
  "cavolo-cappuccio": { mesi: INVERNO, conservazione: "In frigo nel cassetto, intero fino a due settimane. Una volta tagliato, coperto con pellicola." },
  "cavolo-nero": { mesi: [10, 11, 12, 1, 2], conservazione: "In frigo nel cassetto delle verdure, fino a 4-5 giorni." },
  "cavolo-romanesco": { mesi: [10, 11, 12, 1, 2], conservazione: CASSETTO_SETTIMANA },
  "cavolo-verza": { mesi: INVERNO, conservazione: "In frigo nel cassetto, fino a una settimana. Una volta tagliata, coperta con pellicola." },
  "cetrioli": { mesi: [5, 6, 7, 8, 9], conservazione: CASSETTO_SETTIMANA },
  "cicoria-catalogna": { mesi: [10, 11, 12, 1, 2, 3, 4], conservazione: FOGLIA },
  "cicoria-otrantina": { mesi: [10, 11, 12, 1, 2, 3, 4], conservazione: FOGLIA },
  "cicoria-riccia": { mesi: INVERNO, conservazione: FOGLIA },
  "cime-di-rapa": { mesi: INVERNO, conservazione: FOGLIE },
  "cipolle-bianche": { mesi: TUTTO_ANNO, conservazione: CIPOLLA },
  "cipolle-di-tropea": { mesi: [4, 5, 6, 7, 8, 9, 10], conservazione: CIPOLLA },
  "cipolle-dorate": { mesi: TUTTO_ANNO, conservazione: CIPOLLA },
  "cipolle-rosse": { mesi: TUTTO_ANNO, conservazione: CIPOLLA },
  "finocchi": { mesi: [10, 11, 12, 1, 2, 3, 4], conservazione: CASSETTO_SETTIMANA },
  "funghi-cardoncelli": { mesi: INVERNO, conservazione: "In frigo in un sacchetto di carta, per 2-3 giorni. Li pulisca senza bagnarli troppo." },
  "funghi-champignon": { mesi: TUTTO_ANNO, conservazione: "In frigo nella loro confezione o in un sacchetto di carta, per 2-3 giorni." },
  "indivia-riccia": { mesi: INVERNO, conservazione: FOGLIA },
  "indivia-scarola": { mesi: INVERNO, conservazione: FOGLIA },
  "insalata-iceberg": { mesi: TUTTO_ANNO, conservazione: "In frigo nel cassetto delle verdure, in un sacchetto per alimenti. Meglio consumarla entro 3-4 giorni." },
  "insalata-lattuga": { mesi: TUTTO_ANNO, conservazione: FOGLIA },
  "insalata-lollo": { mesi: TUTTO_ANNO, conservazione: FOGLIA },
  "insalata-romana": { mesi: TUTTO_ANNO, conservazione: FOGLIA },
  "lampascioni": { mesi: [11, 12, 1, 2, 3], conservazione: "In un luogo fresco e asciutto o in frigo nel cassetto, fino a una settimana." },
  "melanzane-lunghe": { mesi: ESTATE, conservazione: "In un luogo fresco o in frigo nel cassetto, per 4-5 giorni." },
  "melanzane-tonde": { mesi: ESTATE, conservazione: "In un luogo fresco o in frigo nel cassetto, per 4-5 giorni." },
  "patate-dolci-americane": { mesi: [9, 10, 11, 12], conservazione: "In un luogo fresco, asciutto e buio, fuori dal frigo." },
  "patate-novelle": { mesi: [4, 5, 6], conservazione: "In un luogo fresco, buio e areato, fuori dal frigo. Le novelle vanno consumate entro una settimana." },
  "peperoncini": { mesi: [7, 8, 9, 10], conservazione: "Freschi, in frigo nel cassetto per una settimana. Si possono anche far seccare all'aria." },
  "peperoni-gialli": { mesi: ESTATE, conservazione: PEPERONE },
  "peperoni-rossi": { mesi: ESTATE, conservazione: PEPERONE },
  "peperoni-verdi": { mesi: ESTATE, conservazione: PEPERONE },
  "pomodori-ciliegino": { mesi: [5, 6, 7, 8, 9, 10], conservazione: POMODORO },
  "pomodori-cuore-di-bue": { mesi: ESTATE, conservazione: POMODORO },
  "pomodori-datterino": { mesi: [5, 6, 7, 8, 9, 10], conservazione: POMODORO },
  "pomodori-insalataro": { mesi: ESTATE, conservazione: POMODORO },
  "pomodori-ovetto": { mesi: ESTATE, conservazione: POMODORO },
  "porri": { mesi: INVERNO, conservazione: CASSETTO_SETTIMANA },
  "radicchio": { mesi: [11, 12, 1, 2, 3], conservazione: CASSETTO_5 },
  "rape": { mesi: INVERNO, conservazione: "In frigo nel cassetto, senza foglie, fino a una settimana." },
  "ravanelli": { mesi: [3, 4, 5, 6, 9, 10], conservazione: "In frigo nel cassetto, senza foglie, fino a 5 giorni." },
  "rucola": { mesi: [3, 4, 5, 6, 7, 8, 9, 10, 11], conservazione: FOGLIA },
  "scalogno": { mesi: TUTTO_ANNO, conservazione: "In un luogo fresco, asciutto e areato, come le cipolle." },
  "sedano": { mesi: TUTTO_ANNO, conservazione: "In frigo nel cassetto, avvolto in un panno umido o in un sacchetto, fino a una settimana." },
  "spinaci": { mesi: [10, 11, 12, 1, 2, 3, 4], conservazione: FOGLIE },
  "zenzero": { mesi: IMPORTAZIONE, conservazione: "In frigo nel cassetto, in un sacchetto per alimenti, fino a due settimane." },
  "zucca": { mesi: [9, 10, 11, 12, 1], conservazione: ZUCCA },
  "zucca-mantovana-delica": { mesi: [9, 10, 11, 12, 1], conservazione: ZUCCA },
  "zucchine": { mesi: [5, 6, 7, 8, 9], conservazione: "In frigo nel cassetto delle verdure, per 4-5 giorni." },
  // erbe aromatiche
  "alloro": { mesi: TUTTO_ANNO, conservazione: "Fresco, in frigo per una settimana. Si può anche far seccare all'aria." },
  "basilico": { mesi: [5, 6, 7, 8, 9], conservazione: "A temperatura ambiente, con i gambi in un bicchiere d'acqua come i fiori: in frigo annerisce." },
  "erba-cipollina": { mesi: [3, 4, 5, 6, 7, 8, 9], conservazione: ERBA_TENERA },
  "menta": { mesi: [4, 5, 6, 7, 8, 9], conservazione: ERBA_TENERA },
  "origano": { mesi: ESTATE, conservazione: "Fresco, in frigo avvolto in carta umida per qualche giorno. Si può anche far seccare all'aria a mazzetti." },
  "prezzemolo": { mesi: TUTTO_ANNO, conservazione: "In frigo, con i gambi in un bicchiere d'acqua o avvolto in carta umida, fino a una settimana." },
  "rosmarino": { mesi: TUTTO_ANNO, conservazione: ERBA_LEGNOSA },
  "salvia": { mesi: TUTTO_ANNO, conservazione: ERBA_TENERA },
  "timo": { mesi: TUTTO_ANNO, conservazione: ERBA_LEGNOSA },
  // laboratorio: l'unica durata ammessa è quella decisa dal negozio, due giorni in frigo
  "insalata-mista-pronta": { mesi: TUTTO_ANNO, conservazione: "In frigo, da consumare entro due giorni. Va lavata prima di consumarla." },
  "macedonia-di-frutta": { mesi: TUTTO_ANNO, conservazione: "In frigo, da consumare entro due giorni. La frutta è già lavata." },
  "minestrone-pulito-e-tagliato": { mesi: TUTTO_ANNO, conservazione: "In frigo, da cuocere entro due giorni. È già lavato." },
  "verdure-per-soffritto": { mesi: TUTTO_ANNO, conservazione: "In frigo, da usare entro due giorni. Vanno lavate prima dell'uso." },
};

// ------------------------------------------------------------------ saluti del negozio
// L'unica virgola di ogni saluto è quella prima di {nome}: senza nome si tolgono insieme (saluto() in negozio.js).
export const SALUTI = {
  mattina: [
    "Buongiorno, {nome}. Il banco è pronto: scelga con calma.",
    "Buongiorno, {nome}. Le auguriamo una buona giornata.",
    "Buongiorno, {nome}. Che piacere vederLa qui.",
    "Buongiorno, {nome}. Oggi cosa mettiamo in tavola?",
    "Buongiorno, {nome}. Frutta e verdura La aspettano al banco.",
    "Buongiorno, {nome}. Una spesa fresca per cominciare bene la giornata.",
    "Buongiorno, {nome}. Se cerca un'idea per il pranzo guardi le nostre ricette.",
  ],
  pomeriggio: [
    "Buon pomeriggio, {nome}. Come possiamo aiutarLa oggi?",
    "Buon pomeriggio, {nome}. Lei scelga: alla spesa pensiamo noi.",
    "Buon pomeriggio, {nome}. Ha già pensato alla cena?",
    "Buon pomeriggio, {nome}. Tra le ricette trova qualche idea per stasera.",
    "Buon pomeriggio, {nome}. Un frutto di stagione è la merenda migliore.",
    "Buon pomeriggio, {nome}. È sempre un piacere averLa tra i nostri clienti.",
    "Buon pomeriggio, {nome}. Scelga con calma: prepariamo noi la sua spesa.",
  ],
  sera: [
    "Buonasera, {nome}. Cosa prepariamo per cena?",
    "Buonasera, {nome}. Grazie di averci scelto anche oggi.",
    "Buonasera, {nome}. Una minestra calda è sempre una buona idea.",
    "Buonasera, {nome}. Può già pensare alla spesa di domani.",
    "Buonasera, {nome}. Le auguriamo una serena serata.",
    "Buonasera, {nome}. Per stasera trova qualche idea tra le ricette.",
    "Buonasera, {nome}. La aspettiamo alla prossima spesa.",
  ],
};

// ------------------------------------------------------------------ laboratorio
// Solo i fatti confermati dal negozio: nessun'altra affermazione e nessun'altra durata.
export const LABORATORIO = [
  "I prodotti pronti del laboratorio si conservano in frigo per due giorni.",
  "La frutta del laboratorio è già lavata.",
  "La verdura va lavata prima di consumarla: fa eccezione il minestrone, che è già lavato.",
  "Il minestrone contiene zucchina, sedano, cavolfiore, verza, carote, patate e verdure di stagione.",
];
