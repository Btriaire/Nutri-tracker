import type { DietProgramId, DietProgramPrefs, FoodEntry, MealType } from "./types";

// ─── Programme Dr.T-L ────────────────────────────────────────────────────────
// Régime prescrit par le Dr Geneviève Tarpin-Lyonnet (nutritionniste), retranscrit
// depuis la feuille papier annotée. Deux créneaux du document (collation 10h,
// après-dîner/nuit) sont entièrement barrés pour ce patient — ils n'ont donc pas
// d'équivalent ici, seuls les 4 repas du journal (petit-déj/déjeuner/goûter/dîner)
// sont couverts.
//
// La détection de "violation" est un filet de sécurité heuristique, pas une
// lecture médicale : elle repère les cas nets (nom d'aliment interdit, quantité
// nettement au-dessus du repère) via des mots-clés. Elle ne peut pas vérifier
// qu'un aliment "obligatoire" (ex. 2 blancs d'œuf) a bien été pris — l'absence
// de violation détectée ne veut donc dire "rien d'interdit repéré", pas
// "régime suivi à la lettre". D'où le choix de ne jamais faire échouer un repas
// simplement parce qu'il manque un composant obligatoire : trop de faux négatifs
// (l'utilisateur peut avoir mangé l'aliment sans le logger précisément).

export const DIET_PROGRAMS: Record<DietProgramId, { name: string; shortDesc: string; icon: string }> = {
  tl:          { name: "Programme Dr.T-L",       shortDesc: "Régime prescrit — repères précis par repas", icon: "stethoscope" },
  tl_nk:       { name: "Dr.T-L · NK (12/10/26)", shortDesc: "Ordonnance personnalisée du 12/10/26", icon: "stethoscope" },
  cholesterol: { name: "Anti-cholestérol (LDL)", shortDesc: "Limiter graisses saturées/trans, favoriser fibres et oméga-3", icon: "heart" },
};

/** Résout le programme actif en gérant la compat avec l'ancien flag booléen
 * `enabled` (avant l'ajout du multi-programme, seul le Programme Dr.T-L existait). */
export function resolveDietProgramId(prefs?: DietProgramPrefs | null): DietProgramId | null {
  if (!prefs) return null;
  if (prefs.programId) return prefs.programId;
  if (prefs.enabled) return "tl";
  return null;
}

export interface DietViolation {
  entryId: string;
  entryName: string;
  reason: string;
}

export interface DietMealReport {
  status: "conforme" | "ecarts" | "vide";
  violations: DietViolation[];
}

export interface DietReport {
  perMeal: Record<MealType, DietMealReport>;
  day: { status: "conforme" | "ecarts" | "vide"; violationCount: number };
  violationsByEntryId: Record<string, DietViolation[]>;
}

/** Sans accent, minuscule — utilisé à la fois pour le matching des mots-clés
 * et comme clé stable pour les exceptions ("café" reste "café" même écrit
 * "Café", "CAFÉ" ou "cafe"). */
export function normalizeFoodName(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** true si un des mots/phrases (déjà sans accent) apparaît comme mot entier dans le nom normalisé. */
function matchesAny(normalizedName: string, keywords: string[]): string | null {
  for (const kw of keywords) {
    const re = new RegExp(`\\b${escapeRegExp(kw)}\\b`);
    if (re.test(normalizedName)) return kw;
  }
  return null;
}

// ─── Interdits globaux (toutes les valeurs ci-dessous sont déjà sans accent) ──

const SUGAR_KEYWORDS = [
  "sucre", "sucres", "sucree", "sucrees", "bonbon", "bonbons", "chocolat",
  "chocolatee", "chocolatees", "gateau", "gateaux", "biscuit", "biscuits",
  "patisserie", "patisseries", "confiture", "miel", "soda", "coca", "nutella",
  "glace", "sirop", "pate a tartiner", "viennoiserie",
];

const PASTA_PIZZA_KEYWORDS = [
  "pates", "spaghetti", "spaghettis", "macaroni", "tagliatelle", "tagliatelles",
  "nouilles", "lasagne", "lasagnes", "ravioli", "raviolis", "gnocchi", "penne",
  "fusilli", "linguine", "quiche", "pizza",
];

const WINE_KEYWORDS = [
  "vin", "aperitif", "pastis", "kir", "champagne", "porto", "whisky", "biere",
  "muscat", "martini", "cocktail",
];

const FORBIDDEN_VEGETABLES = [
  "petits pois", "macedoine", "lentilles", "pois chiches", "flageolets",
  "mais", "haricots blancs", "feves", "carottes", "carotte", "betteraves",
  "betterave", "avocat", "avocats", "pommes de terre", "pomme de terre",
  "patate", "patates", "potiron", "potirons", "citrouille", "salsifis",
  "artichaut", "artichauts", "legumes secs", "soupe pistou",
];

// Blocklist "meilleur effort" — le régime interdit tout fruit hors liste
// autorisée (pamplemousse, kiwi, fruits rouges, pastèque, grenade, melon,
// poire, pêche, abricot, prune, clémentine), mais vérifier une liste blanche
// fiable depuis un simple nom d'aliment est trop fragile. On se limite donc aux
// fruits courants et clairement hors liste.
const NON_APPROVED_FRUITS = [
  "banane", "bananes", "pomme", "pommes", "orange", "oranges", "raisin",
  "raisins", "ananas", "mangue", "mangues", "cerise", "cerises", "figue",
  "figues", "datte", "dattes", "litchi",
];

const FRUIT_JUICE_KEYWORDS = [
  "jus de fruit", "jus de fruits", "jus d'orange", "jus dorange", "jus de pomme",
  "jus de raisin", "jus multifruit", "jus multivitamine", "nectar",
];

const MEAT_KEYWORDS = [
  "poulet", "dinde", "veau", "lapin", "jambon", "boeuf", "steak", "viande",
  "bavette", "rumsteck", "cheval",
];

const FISH_KEYWORDS = [
  "poisson", "thon", "saumon", "cabillaud", "colin", "sole", "maquereau",
  "hareng", "sardine", "truite", "crevette", "crevettes", "moule", "moules",
  "supion", "supions", "sushi", "sushis", "sashimi", "sashimis",
];

interface MealRule {
  breadMaxG?: number;   // pain complet — au-delà, écart "quantité"
  noBread?: boolean;    // "SANS PAIN NI KRISSPROLLS"
  meatMaxG?: number;
  fishMaxG?: number;
  summary: string;      // résumé affiché en réglages / tooltip
}

const MEAL_RULES: Record<MealType, MealRule> = {
  morning_snack: {
    noBread: true,
    summary: "Collation du matin : fruit nature autorisé (liste) ou yaourt nature/fromage blanc 0%. Sans pain.",
  },
  breakfast: {
    breadMaxG: 60,
    summary: "60g pain complet (ou 4 Krissproll) + yaourt nature/fromage blanc 0% + 2 blancs d'œuf dur (obligatoire) + fruits rouges + boisson sans sucre",
  },
  lunch: {
    breadMaxG: 15,
    meatMaxG: 120,
    fishMaxG: 130,
    summary: "120g viande blanche/maigre ou 130g poisson/thon + 2 blancs d'œuf dur (obligatoire) + légumes à volonté (obligatoire) + 15g pain complet (ou 1 Krissproll) + yaourt nature/fromage blanc + fruits autorisés",
  },
  snacks: {
    noBread: true,
    summary: "Yaourt nature/fromage blanc 0% + fruits rouges ou petit-suisse. Sans pain ni Krissprolls.",
  },
  dinner: {
    noBread: true,
    fishMaxG: 200,
    summary: "200g poisson cuit (ou 145g thon nature, fruits de mer, sushis/sashimis) + 2 blancs d'œuf dur (obligatoire) + légumes à volonté (obligatoire) + yaourt nature/fromage blanc + fruits autorisés. Sans pain.",
  },
};

// Ordonnance du 12/10/26 (NK) : memes interdits que le programme Dr.T-L, quantites et repas ajustes.
// Non modelise (pas de regle automatique) : yaourt Prebiso 0% + poudre apres diner, 30 g jambon + 2 petits-suisses 0% en collation,
// 1 carre 0% en option, tofu 150 g au diner, 2,4 L d'eau et 5 cc d'huile par jour.
const MEAL_RULES_NK: Record<MealType, MealRule> = {
  morning_snack: {
    noBread: true,
    summary: "Collation du matin : 1 kiwi (si pas pris au petit-déjeuner) ou 1 prune rouge. Sans pain.",
  },
  breakfast: {
    breadMaxG: 60,
    summary: "60g pain complet (ou 1 carré frais Gervais 0%) + 1 œuf entier + 2 blancs (ou 30g jambon dégraissé) + 1 kiwi vert (optionnel) + boisson sans sucre",
  },
  lunch: {
    breadMaxG: 60,
    meatMaxG: 120,
    fishMaxG: 130,
    summary: "120g viande blanche (ou 130g poisson, ou 33g thon en boîte) + légumes cuits ou crus à volonté + 60g pain complet OU 120g pâtes complètes (Barilla) ou riz/quinoa complets pesés cuits + 100g fruits rouges, 1 kiwi, ou ½ grenade",
  },
  snacks: {
    noBread: true,
    summary: "1 kiwi (si pas pris au petit-déjeuner) ou 1 prune rouge. Sans pain.",
  },
  dinner: {
    breadMaxG: 60,
    meatMaxG: 120,
    fishMaxG: 130,
    summary: "130g poisson (ou 33g thon en boîte, ou 120g viande blanche, ou 150g tofu nature) + légumes à volonté + 60g pain complet OU 120g féculents complets cuits + 1 carré 0% + ½ grenade",
  },
};

export const DIET_PROGRAM_NAME = "Programme Dr.T-L";

export const APPROVED_FRUITS_SUMMARY =
  "½ pamplemousse, 1 kiwi, 150g fraises ou fruits rouges (sauf cerises), 100g pastèque, " +
  "100g melon jaune, 1 poire ou 1 pêche, 2 abricots, 2 prunes, ½ grenade — un seul choix par repas, " +
  "jamais en jus.";

export const FORBIDDEN_FRUITS_SUMMARY =
  "Tout fruit hors liste ci-dessus, notamment banane, pomme, orange, raisin, ananas, mangue, " +
  "cerises, figue, datte, litchi — et tout jus de fruits, même 100% pur jus.";

export const DIET_INTERDITS_SUMMARY =
  "Sucre/sucreries, farine blanche (pain non complet, pâtes, quiche, pizza), " +
  "vin/apéritif, fruits hors liste autorisée et jus de fruits, légumes secs/" +
  "pomme de terre/carotte/betterave/avocat/maïs/potiron/artichaut/salsifis et assimilés.";

export function dietMealSummary(meal: MealType, programId: DietProgramId = "tl"): string {
  return (programId === "tl_nk" ? MEAL_RULES_NK : MEAL_RULES)[meal].summary;
}

// ─── Programme Anti-cholestérol (LDL) ──────────────────────────────────────
// Contrairement au Programme Dr.T-L, pas de quantités par repas : c'est une
// détection de présence par mots-clés, à tout repas — ces aliments sont des
// sources connues de graisses saturées/trans (qui font monter le LDL) ou de
// cholestérol alimentaire. Les apports en graisses saturées eux-mêmes sont déjà
// suivis en grammes ailleurs dans l'app (pastille "Lip.sat.", score de qualité
// nutritionnelle) — ce programme complète ce suivi quantitatif par un repérage
// qualitatif des aliments à limiter.

const FRIED_KEYWORDS = [
  "frites", "friture", "beignet", "beignets", "nuggets", "tempura", "chips",
  "panee", "panees", "pane au four", "croquette", "croquettes",
];

const FATTY_PROCESSED_MEAT_KEYWORDS = [
  "charcuterie", "saucisson", "saucisse", "saucisses", "lardons", "bacon",
  "chorizo", "pate de campagne", "pate en croute", "pate de foie", "rillettes",
  "boudin", "merguez", "salami", "mortadelle", "andouille", "andouillette",
];

const BUTTER_CREAM_KEYWORDS = [
  "beurre", "creme fraiche", "creme entiere", "chantilly", "mascarpone",
];

const FATTY_PASTRY_KEYWORDS = [
  "viennoiserie", "croissant", "pain au chocolat", "chausson", "chaussons",
  "donut", "donuts", "brioche",
];

const FATTY_CHEESE_KEYWORDS = [
  "roquefort", "comte", "reblochon", "raclette", "fondue savoyarde",
  "camembert", "brie", "cantal", "beaufort",
];

const OFFAL_KEYWORDS = [
  "abats", "foie gras", "ris de veau", "cervelle", "rognons", "tripes",
];

const COCONUT_PALM_KEYWORDS = [
  "huile de coco", "huile de palme", "noix de coco",
];

export const CHOLESTEROL_FAVORISER_SUMMARY =
  "Avoine, orge et légumineuses (fibres solubles) ; huiles végétales liquides (olive, colza, tournesol) ; " +
  "oléagineux (noix, amandes, noisettes) ; poissons gras 2-3x/semaine (saumon, maquereau, sardine — oméga-3) ; " +
  "fruits et légumes à volonté ; protéines végétales (tofu, légumineuses) à la place d'une partie de la viande rouge.";

export const CHOLESTEROL_LIMITER_SUMMARY =
  "Charcuterie et viandes grasses, fritures, beurre/crème/mascarpone, viennoiseries et pâtisseries, " +
  "fromages très gras (roquefort, comté, reblochon, raclette...), abats/foie gras, huile de coco/palme — " +
  "sources de graisses saturées/trans ou de cholestérol alimentaire qui font monter le LDL.";

function checkCholesterolKeywords(normalizedName: string): string | null {
  let hit = matchesAny(normalizedName, FRIED_KEYWORDS);
  if (hit) return `friture — riche en graisses (${hit})`;

  hit = matchesAny(normalizedName, FATTY_PROCESSED_MEAT_KEYWORDS);
  if (hit) return `charcuterie/viande grasse — riche en graisses saturées (${hit})`;

  hit = matchesAny(normalizedName, BUTTER_CREAM_KEYWORDS);
  if (hit) return `beurre/crème — riche en graisses saturées (${hit})`;

  hit = matchesAny(normalizedName, FATTY_PASTRY_KEYWORDS);
  if (hit) return `viennoiserie/pâtisserie — graisses saturées/trans (${hit})`;

  hit = matchesAny(normalizedName, FATTY_CHEESE_KEYWORDS);
  if (hit) return `fromage très gras — à limiter (${hit})`;

  hit = matchesAny(normalizedName, OFFAL_KEYWORDS);
  if (hit) return `abats — riche en cholestérol alimentaire (${hit})`;

  hit = matchesAny(normalizedName, COCONUT_PALM_KEYWORDS);
  if (hit) return `huile de coco/palme — riche en graisses saturées (${hit})`;

  return null;
}

const QUANTITY_TOLERANCE = 1.15; // +15% de marge avant de signaler un écart de quantité

function checkForbiddenKeywords(normalizedName: string): string | null {
  let hit = matchesAny(normalizedName, SUGAR_KEYWORDS);
  if (hit) {
    // "Boisson sans sucre" est explicitement autorisée — ne pas la signaler.
    if (!/\bsans\s*sucre\b/.test(normalizedName)) return `sucre/sucrerie interdit (${hit})`;
    hit = null;
  }
  // Pates completes (ex. Barilla complete) : autorisees, seules les pates blanches sont interdites
  hit = matchesAny(normalizedName, PASTA_PIZZA_KEYWORDS);
  if (hit && !/\bcomplet/.test(normalizedName)) return `farine blanche interdite (${hit})`;

  hit = matchesAny(normalizedName, WINE_KEYWORDS);
  if (hit) return `vin/apéritif interdit (${hit})`;

  hit = matchesAny(normalizedName, FORBIDDEN_VEGETABLES);
  if (hit) return `légume interdit par le régime (${hit})`;

  hit = matchesAny(normalizedName, FRUIT_JUICE_KEYWORDS);
  if (hit) return `jus de fruit interdit (${hit})`;

  hit = matchesAny(normalizedName, NON_APPROVED_FRUITS);
  if (hit) return `fruit hors liste autorisée (${hit})`;

  // Pain "blanc" (sans "complet"/Krissproll/Wasa) : interdit à tout repas, y
  // compris ceux qui autorisent le pain complet en quantité contrôlée.
  if (/\bpain\b/.test(normalizedName) && !/\bcomplet\b|\bkrissproll\b|\bwasa\b/.test(normalizedName)) {
    return "pain non complet — farine blanche interdite";
  }

  return null;
}

function checkQuantity(meal: MealType, normalizedName: string, grams: number, rules: Record<MealType, MealRule> = MEAL_RULES): string | null {
  const rule = rules[meal];

  if (rule.noBread && /\bpain\b|\bkrissproll\b/.test(normalizedName)) {
    return "pain non prévu à ce repas";
  }
  if (rule.breadMaxG != null && /\bpain\b.*\bcomplet\b|\bkrissproll\b/.test(normalizedName) && grams > rule.breadMaxG * QUANTITY_TOLERANCE) {
    return `quantité de pain au-delà de la portion prévue (${rule.breadMaxG}g)`;
  }
  if (rule.meatMaxG != null && matchesAny(normalizedName, MEAT_KEYWORDS) && grams > rule.meatMaxG * QUANTITY_TOLERANCE) {
    return `quantité de viande au-delà de la portion prévue (${rule.meatMaxG}g)`;
  }
  if (rule.fishMaxG != null && matchesAny(normalizedName, FISH_KEYWORDS) && grams > rule.fishMaxG * QUANTITY_TOLERANCE) {
    return `quantité de poisson au-delà de la portion prévue (${rule.fishMaxG}g)`;
  }
  return null;
}

const MEAL_TYPES: MealType[] = ["breakfast", "morning_snack", "lunch", "snacks", "dinner"];

/**
 * `exceptions` : noms d'aliments (déjà normalizeFoodName()) que l'utilisateur a
 * explicitement marqués "ce n'est pas un écart" — jamais signalés, quel que
 * soit le repas ou la quantité.
 */
export function checkDietCompliance(
  entries: FoodEntry[],
  exceptions: string[] = [],
  programId: DietProgramId = "tl",
): DietReport {
  const violationsByEntryId: Record<string, DietViolation[]> = {};
  const perMeal = {} as Record<MealType, DietMealReport>;
  const exceptionSet = new Set(exceptions);

  MEAL_TYPES.forEach((meal) => {
    const mealEntries = entries.filter((e) => e.meal === meal);
    const violations: DietViolation[] = [];

    for (const entry of mealEntries) {
      const normalized = normalizeFoodName(entry.name);
      if (exceptionSet.has(normalized)) continue;
      const reasons: string[] = [];

      if (programId === "cholesterol") {
        const flagged = checkCholesterolKeywords(normalized);
        if (flagged) reasons.push(flagged);
      } else {
        const forbidden = checkForbiddenKeywords(normalized);
        if (forbidden) reasons.push(forbidden);

        const overQuantity = checkQuantity(meal, normalized, entry.servingGrams ?? 0, programId === "tl_nk" ? MEAL_RULES_NK : MEAL_RULES);
        if (overQuantity) reasons.push(overQuantity);
      }

      for (const reason of reasons) {
        const v = { entryId: entry.id, entryName: entry.name, reason };
        violations.push(v);
        (violationsByEntryId[entry.id] ??= []).push(v);
      }
    }

    perMeal[meal] = {
      status: violations.length > 0 ? "ecarts" : mealEntries.length > 0 ? "conforme" : "vide",
      violations,
    };
  });

  const violationCount = Object.values(perMeal).reduce((s, m) => s + m.violations.length, 0);
  const anyLogged = entries.length > 0;

  return {
    perMeal,
    day: {
      status: violationCount > 0 ? "ecarts" : anyLogged ? "conforme" : "vide",
      violationCount,
    },
    violationsByEntryId,
  };
}
