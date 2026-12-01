// Assistant Givaudan (ADR 0010). Un seul modèle de langage (AI_MODEL) fait
// trois choses, à trois moments :
//   1. comprendre le message du commerçant (nouvelle demande, ajustement,
//      question, autre) ;
//   2. lire la demande en 5 notes : reco.ts, prompt évalué par l'équipe Data ;
//   3. rédiger la réponse à partir de la fiche préparée par le calcul.
// Le calcul (reco.ts) choisit les formules ; le modèle ne fait que lire et
// rédiger. Chaque étape a un secours sans modèle : l'assistant répond toujours.
import {
  complete,
  journaliser,
  type ChatMessage,
  type JsonSchema,
} from './ai.js';
import {
  AXES,
  lireMotsCles,
  nomCourt,
  type Axe,
  type Recommandation,
} from './reco.js';

export const INTENTIONS = [
  'demande',
  'ajustement',
  'question',
  'autre',
] as const;
export type Intention = (typeof INTENTIONS)[number];
export type MethodeComprehension = 'llm' | 'règles';
// « calcul » : question de fait, répondue par le code à partir de la sélection
export type MethodeReponse = 'modèle' | 'calcul' | 'secours';

const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const NOMS_AXES: Record<Axe, string> = {
  chaleur: 'chaleur',
  fraicheur: 'fraîcheur',
  floral: 'floral',
  boise: 'boisé',
  intensite: 'intensité',
};

// --- 1. Comprendre le message ------------------------------------------------

const CONSIGNE_COMPRENDRE = `Tu travailles pour un site qui conseille aux commerçants des parfums d'ambiance Givaudan pour leur boutique.
Tu reçois le dernier message du commerçant et tu indiques ce qu'il veut, avec une seule intention :
- "demande" : il décrit sa boutique ou l'odeur qu'il souhaite, pour une nouvelle recherche.
- "ajustement" : une sélection est déjà affichée et il veut modifier l'odeur proposée (plus frais, plus boisé, moins fort, plus de fleurs…).
- "question" : il pose une question sur le parfum : les formules proposées, leurs ingrédients, leurs prix ou les odeurs. Une question qui ne demande pas de changer l'odeur est une question, même si elle commence par « pourquoi ».
- "autre" : salutation, remerciement, test, question sans rapport avec le parfum (météo, actualité, conversation) ou message incompréhensible.
Réponds uniquement avec le JSON demandé.`;

const SCHEMA_INTENTION: JsonSchema = {
  name: 'intention',
  schema: {
    type: 'object',
    properties: { intention: { type: 'string', enum: [...INTENTIONS] } },
    required: ['intention'],
    additionalProperties: false,
  },
};

const tourComprendre = (message: string, avecSelection: boolean) =>
  `Sélection affichée : ${avecSelection ? 'oui' : 'non'}\nMessage : ${message}`;

// Exemples sous forme d'échanges : un petit modèle les imite mieux qu'un texte
// d'instructions. Aucun ne vient des jeux d'évaluation (ai/data/eval/).
const EXEMPLES_COMPRENDRE: [boolean, string, Intention][] = [
  [false, 'Bonjour', 'autre'],
  [
    false,
    'Je tiens une librairie et je veux quelque chose de chaleureux et de calme.',
    'demande',
  ],
  [
    false,
    'Que me conseillez-vous pour ma boulangerie ? Une odeur sucrée.',
    'demande',
  ],
  [false, "C'est quoi une odeur boisée ?", 'question'],
  [false, 'Vous êtes un robot ?', 'autre'],
  [true, "plus boisé s'il vous plaît", 'ajustement'],
  [true, 'Lequel est le moins cher ?', 'question'],
  [true, 'Pourquoi la première formule ?', 'question'],
  [
    true,
    "En fait c'est pour un cabinet d'architecte, quelque chose de sobre et frais.",
    'demande',
  ],
  [true, 'Merci beaucoup !', 'autre'],
];

function messagesComprendre(
  message: string,
  avecSelection: boolean,
): ChatMessage[] {
  return [
    { role: 'system', content: CONSIGNE_COMPRENDRE },
    ...EXEMPLES_COMPRENDRE.flatMap(([sel, msg, intention]): ChatMessage[] => [
      { role: 'user', content: tourComprendre(msg, sel) },
      { role: 'assistant', content: JSON.stringify({ intention }) },
    ]),
    { role: 'user', content: tourComprendre(message, avecSelection) },
  ];
}

// Vocabulaire du parfum : sans sélection affichée, une question qui n'en
// contient aucun mot est hors sujet (l'assistant ne répond que sur le parfum)
const DOMAINE =
  /parfum|odeur|senteur|sent|note|fragrance|ambiance|olfacti|arome|musc|vanill|bois|flor|fleur|agrume|frais|fraich|epice|sucre|gourmand|ingredient|formule|givaudan|diffus|boutique|magasin|commerce/;

// Secours sans modèle : quelques règles simples
const SALUTATION =
  /^(bonjour|bonsoir|salut|hello|coucou|merci|ok|okay|d'accord|super|parfait|genial)\b/;
const INTERROGATIF =
  /^(pourquoi|comment|combien|quel|quelle|quels|quelles|lequel|laquelle|lesquels|lesquelles|est-ce|c'est quoi|qu'est-ce|que|qui|ou)\b/;
const MODIFICATION = /^(plus|moins|un peu|encore|davantage|trop)\b/;

// Le message cite-t-il une odeur ou une intensité (lexique de reco.ts) ?
function parleOdeur(message: string) {
  const s = lireMotsCles(message);
  return AXES.slice(0, 4).some((a) => s[a] !== 2) || s.intensite !== 5;
}

export function comprendreRegles(
  message: string,
  avecSelection: boolean,
): Intention {
  const t = plain(message);
  const odeur = parleOdeur(message);
  if (!odeur && SALUTATION.test(t) && t.length < 60) return 'autre';
  if (t.endsWith('?') || INTERROGATIF.test(t)) {
    if (!avecSelection && !DOMAINE.test(t)) return 'autre';
    return avecSelection || !odeur ? 'question' : 'demande';
  }
  if (avecSelection && (MODIFICATION.test(t) || (odeur && t.length < 60)))
    return 'ajustement';
  return odeur || t.length >= 15 ? 'demande' : 'autre';
}

export async function comprendre(
  message: string,
  avecSelection: boolean,
): Promise<{ intention: Intention; methode: MethodeComprehension }> {
  try {
    const brut = await complete(messagesComprendre(message, avecSelection), {
      schema: SCHEMA_INTENTION,
      maxTokens: 20,
      timeoutMs: 30_000,
    });
    const intention = JSON.parse(/\{[\s\S]*\}/.exec(brut)?.[0] ?? brut)
      ?.intention as Intention;
    if (!INTENTIONS.includes(intention)) {
      throw new Error(`intention inconnue : ${brut}`);
    }
    if (!avecSelection) {
      // Sans sélection affichée, il n'y a rien à ajuster : c'est une demande
      if (intention === 'ajustement')
        return { intention: 'demande', methode: 'llm' };
      // Question sans rapport avec le parfum (« Quelle heure est-il ? ») : hors sujet
      if (intention === 'question' && !DOMAINE.test(plain(message))) {
        return { intention: 'autre', methode: 'llm' };
      }
    }
    // Un ajustement parle de l'odeur : une question sans aucune odeur
    // (« Pourquoi pas la troisième ? ») reste une question
    if (
      intention === 'ajustement' &&
      message.trim().endsWith('?') &&
      !parleOdeur(message)
    ) {
      return { intention: 'question', methode: 'llm' };
    }
    return { intention, methode: 'llm' };
  } catch (err) {
    journaliser(
      'Compréhension par le modèle impossible, secours par règles',
      err,
    );
    return {
      intention: comprendreRegles(message, avecSelection),
      methode: 'règles',
    };
  }
}

// --- 3. Rédiger la réponse ---------------------------------------------------

// Ce que la demande souligne le plus : les notes de 6 et plus, à défaut la
// plus haute (c'est là qu'une formule doit correspondre)
function pointsForts(scores: Recommandation['scores_utilises']) {
  const forts = AXES.filter((a) => scores[a] >= 6);
  if (forts.length) return forts;
  return [AXES.reduce((m, a) => (scores[a] > scores[m] ? a : m))];
}

const SUPERLATIFS: Record<Axe, string> = {
  chaleur: 'la plus chaude',
  fraicheur: 'la plus fraîche',
  floral: 'la plus florale',
  boise: 'la plus boisée',
  intensite: 'la plus intense',
};

// Tout ce que le modèle a le droit d'utiliser, écrit par le code. Les
// comparaisons et les prix extrêmes sont calculés ici : un petit modèle se
// trompe en calculant, beaucoup moins en lisant.
export function ficheTexte(reco: Recommandation, demande: string | null) {
  const s = reco.scores_utilises;
  const forts = pointsForts(s);
  const note = (a: Axe, v: number) => `${NOMS_AXES[a]} ${Math.round(v)}`;
  const l: string[] = [];
  if (demande) l.push(`DEMANDE : ${demande}`);
  l.push(
    `Notes de la demande sur 10 : ${AXES.map((a) => note(a, s[a])).join(', ')}.`,
    `Points forts de la demande : ${forts.map((a) => note(a, s[a])).join(', ')}.`,
    '',
    'SÉLECTION calculée par le site, de la plus proche à la moins proche :',
  );
  for (const f of reco.formules) {
    l.push(
      `Formule ${f.rang} : ${nomCourt(f.nom)}`,
      `- Correspondance avec la demande : ${Math.round(f.correspondance_pct)} %`,
      `- Sur les points forts de la demande : ${forts.map((a) => `${note(a, f.profil[a])} (demandé : ${s[a]})`).join(', ')}`,
      `- Profil sur 10 : ${AXES.map((a) => note(a, f.profil[a])).join(', ')}`,
      `- Familles olfactives : ${f.familles_principales}`,
      `- Ingrédients Givaudan principaux : ${f.ingredients_givaudan_principaux}`,
      `- Usage d'origine : ${f.application}`,
      ...(f.alerte_catalogue ? [`- Attention : ${f.alerte_catalogue}`] : []),
    );
  }
  if (reco.formules.length > 1) {
    const comparaisons = AXES.map((a) => {
      const top = reco.formules.reduce((x, y) =>
        y.profil[a] > x.profil[a] ? y : x,
      );
      return `${SUPERLATIFS[a]} est ${nomCourt(top.nom)}`;
    });
    l.push(`Comparaison des formules : ${comparaisons.join(' ; ')}.`);
  }
  if (reco.ingredients.length) {
    l.push('', 'INGRÉDIENTS GIVAUDAN encore vendus, proches de la demande :');
    for (const i of reco.ingredients) {
      const prix =
        i.prix_indicatif_eur_kg === null
          ? 'prix inconnu'
          : `${i.prix_indicatif_eur_kg} €/kg`;
      l.push(`- ${i.nom} (famille ${i.famille}) : ${prix}`);
    }
    const avecPrix = reco.ingredients
      .filter((i) => i.prix_indicatif_eur_kg !== null)
      .sort((a, b) => a.prix_indicatif_eur_kg! - b.prix_indicatif_eur_kg!);
    const [moins, plus] = [avecPrix[0], avecPrix[avecPrix.length - 1]];
    if (avecPrix.length > 1) {
      l.push(
        `Le moins cher : ${moins.nom} (${moins.prix_indicatif_eur_kg} €/kg) ; le plus cher : ${plus.nom} (${plus.prix_indicatif_eur_kg} €/kg).`,
      );
    } else if (moins) {
      l.push(
        `Seul ${moins.nom} a un prix connu (${moins.prix_indicatif_eur_kg} €/kg).`,
      );
    } else {
      l.push("Aucun de ces ingrédients n'a de prix connu.");
    }
    l.push(
      'Ces prix sont des prix de détail de revendeurs, pour 100 g pur : indicatifs, ce ne sont pas des tarifs Givaudan.',
    );
  }
  l.push(
    '',
    "INFORMATIONS NON DISPONIBLES : le prix des formules, les tarifs de Givaudan et toute information sur l'entreprise Givaudan (chiffres, résultats, histoire).",
  );
  return l.join('\n');
}

const REGLES_COMMUNES = `Tu es le conseiller en parfum d'ambiance de Givaudan sur ce site. Tu réponds à un commerçant, en français.
Vouvoie toujours le commerçant (vous, votre) : ne le tutoie jamais.`;

// Définitions écrites par l'équipe (familles de ai/reco/referentiels.py, axes
// du site) : le modèle ne répond à une question de vocabulaire qu'à partir de
// ce glossaire. Ce sont des CHOIX de l'équipe, à faire valider par un parfumeur.
export const GLOSSAIRE = `GLOSSAIRE
- Parfum d'ambiance : parfum diffusé dans un lieu (boutique, hôtel, bureau) pour créer une atmosphère et une identité olfactive ; il ne se porte pas sur la peau.
- Les cinq curseurs du site : chaleur (odeur chaude, gourmande, ambrée, épicée), fraîcheur (agrumes, vert, marin, propre), floral (fleurs), boisé (bois, cuir, mousse) et intensité (force de l'odeur dans le lieu, de discrète à très présente).
- Formule de démonstration : formule publique publiée par Givaudan pour montrer ses ingrédients ; le site propose les plus proches de la demande.
- Hespéridé (agrumes) : citron, bergamote, orange, pamplemousse ; frais, pétillant et léger.
- Floral : fleurs comme la rose, le jasmin, le muguet ou la fleur d'oranger.
- Fruité : fruits comme la pêche, la fraise, la mangue ou les fruits rouges.
- Vert : herbe coupée, feuilles et tiges ; naturel et frais.
- Marin : air marin, iodé et aquatique.
- Aromatique : herbes comme la lavande, le romarin, la sauge ou le basilic.
- Boisé : bois comme le cèdre, le santal ou le vétiver ; chaleureux et élégant.
- Musqué : notes de musc, douces, enveloppantes et propres, qui évoquent la peau ou le linge propre.
- Poudré : doux et cosmétique, comme l'iris, la violette ou une poudre de riz.
- Ambré : chaud et enveloppant, avec des résines, de la vanille ou des baumes.
- Gourmand : notes sucrées qui évoquent la pâtisserie, comme la vanille, le caramel ou le chocolat.
- Épicé : cannelle, poivre, clou de girofle ou cardamome.
- Cuir : notes de cuir, sèches et sophistiquées.
- Chypre (mousse) : accord classique de bergamote, de mousse de chêne et de patchouli.
- Aldéhydé : effet pétillant et très propre, proche du savon.
- Lactonique : notes lactées et crémeuses.`;

const CONSIGNE_REDIGER = `${REGLES_COMMUNES}
Tu reçois une FICHE écrite par le site : la demande du commerçant, la SÉLECTION de formules Givaudan calculée pour lui, et des ingrédients.
Règles :
- Utilise uniquement la FICHE et le GLOSSAIRE : n'invente ni parfum, ni ingrédient, ni chiffre, ni information sur Givaudan.
- Écris le nom exact des formules, jamais « formule 1 ».
- Si l'information n'est ni dans la FICHE ni dans le GLOSSAIRE, ou fait partie des INFORMATIONS NON DISPONIBLES, commence par « Je n'ai pas cette information. »
- Ne conseille pas de mélanger des formules ni d'ajouter des ingrédients, et ne pose pas de question au commerçant.
- Ne parle ni de la FICHE ni du GLOSSAIRE au commerçant.
- Réponds en 3 phrases au plus, sans liste ni mise en forme.

${GLOSSAIRE}`;

// Question posée avant toute sélection : réponse à partir du glossaire seul
const CONSIGNE_GENERALE = `${REGLES_COMMUNES}
Aucune sélection n'est encore affichée.
Règles :
- Réponds uniquement à partir du GLOSSAIRE, sans citer aucun produit, aucune marque et aucun chiffre.
- Si la réponse n'est pas dans le GLOSSAIRE, réponds « Je n'ai pas cette information. »
- Ne parle pas du GLOSSAIRE au commerçant.
- Réponds en 1 ou 2 phrases courtes, sans liste, sans titre et sans mise en forme.

${GLOSSAIRE}`;

// Présentation d'une sélection : le code écrit les faits (noms, ordre,
// pourcentages, nuances), le modèle écrit l'explication. Un petit modèle
// explique bien, mais recopie mal les chiffres et l'ordre des formules.
const CONSIGNE_POURQUOI = `${REGLES_COMMUNES}
Tu reçois une FICHE écrite par le site : la demande du commerçant et la SÉLECTION de formules Givaudan calculée pour lui.
Écris une seule phrase courte, de moins de 25 mots, qui explique pourquoi la formule 1 convient à cette demande, à partir de ses familles olfactives et des points forts de la demande.
Règles : aucun chiffre, aucun nom de formule, aucun conseil ; commence par un adjectif ou par « elle » ; la formule est féminine, accorde les adjectifs au féminin ; utilise uniquement la FICHE.`;

const TACHE_QUESTION =
  'Réponds à la question en 1 ou 2 phrases, à partir de la FICHE, comme dans les exemples.';

// Exemple tiré du jeu d'ENTRAÎNEMENT (cas 9 de ai/data/eval/cas_boutiques.csv,
// notes attendues, sélection réelle), jamais du jeu de test. Il montre au
// modèle la longueur, le ton et la façon de lire la fiche.
const EXEMPLE_DEMANDE =
  'Bar à cocktails tropical, mangue, pêche, fruits exotiques, ambiance festive';
const EXEMPLE_RECO = {
  scores_utilises: {
    chaleur: 4,
    fraicheur: 5,
    floral: 4,
    boise: 0,
    intensite: 6,
  },
  formules: [
    {
      rang: 1,
      nom: 'Grenadine mandarin',
      application: 'Solution alcoolique à 2 %',
      correspondance_pct: 88.7,
      profil: {
        chaleur: 5.9,
        fraicheur: 3.1,
        floral: 5.3,
        boise: 0.4,
        intensite: 5.7,
      },
      familles_principales: 'Fruité 40 % · Floral 31 % · Musqué 19 %',
      ingredients_givaudan_principaux:
        'Strawberry Pure · Anisyl Acetate · Peonile',
      alerte_catalogue: null,
    },
    {
      rang: 2,
      nom: 'Vert de figue basilic',
      application: 'Solution alcoolique à 2 %',
      correspondance_pct: 83.7,
      profil: {
        chaleur: 4.2,
        fraicheur: 2.6,
        floral: 8.5,
        boise: 0.2,
        intensite: 5.2,
      },
      familles_principales: 'Floral 63 % · Fruité 12 % · Gourmand 8 %',
      ingredients_givaudan_principaux:
        'Hexyl Salicylate · Ethyl Linalyl Acetate · Ethyl Linalool',
      alerte_catalogue: null,
    },
    {
      rang: 3,
      nom: 'Fabric conditioner LR1007',
      application: 'Adoucissant textile, dosé à 1 %',
      correspondance_pct: 82.7,
      profil: {
        chaleur: 4.1,
        fraicheur: 2.3,
        floral: 7.7,
        boise: 1.2,
        intensite: 5,
      },
      familles_principales: 'Floral 55 % · Fruité 13 % · Musqué 9 %',
      ingredients_givaudan_principaux: 'Nectaryl · Jasmacyclene · Ionone Beta',
      alerte_catalogue: null,
    },
  ],
  ingredients: [
    { nom: 'Nectaryl', famille: 'Fruité', prix_indicatif_eur_kg: 446 },
    { nom: 'Frutonile', famille: 'Fruité', prix_indicatif_eur_kg: null },
    { nom: 'Strawberry Pure', famille: 'Fruité', prix_indicatif_eur_kg: null },
  ],
} as unknown as Recommandation;

// Explication attendue pour l'exemple : la phrase seule, sans nom ni chiffre
const EXEMPLE_POURQUOI =
  "fruitée et florale, sans note boisée, elle a l'intensité marquée que demande une ambiance festive.";

const EXEMPLES_QUESTIONS: [string, string][] = [
  [
    'Laquelle est la plus florale ?',
    'La plus florale des trois est Vert de figue basilic, avec une note florale de 9 sur 10.',
  ],
  [
    'Combien coûte Grenadine mandarin ?',
    "Je n'ai pas cette information : le prix des formules n'est pas disponible. Seul l'ingrédient Nectaryl a un prix indicatif de revendeur, 446 €/kg.",
  ],
  [
    'Pourquoi la première ?',
    "Grenadine mandarin est la plus proche de votre demande, à 89 % : elle a l'intensité que vous souhaitez, 6 sur 10, et aucune note boisée.",
  ],
];

const FICHE_EXEMPLE = ficheTexte(EXEMPLE_RECO, EXEMPLE_DEMANDE);

const tourQuestion = (fiche: string, message: string) =>
  `FICHE\n${fiche}\n\nMESSAGE DU COMMERÇANT\n${message}\n\nCONSIGNE\n${TACHE_QUESTION}`;

function messagesPourquoi(fiche: string): ChatMessage[] {
  return [
    { role: 'system', content: CONSIGNE_POURQUOI },
    { role: 'user', content: `FICHE\n${FICHE_EXEMPLE}` },
    { role: 'assistant', content: EXEMPLE_POURQUOI },
    { role: 'user', content: `FICHE\n${fiche}` },
  ];
}

function messagesQuestion(
  message: string,
  fiche: string | null,
): ChatMessage[] {
  if (fiche === null) {
    return [
      { role: 'system', content: CONSIGNE_GENERALE },
      { role: 'user', content: "Qu'est-ce qu'une odeur hespéridée ?" },
      {
        role: 'assistant',
        content:
          "Une odeur hespéridée rappelle les agrumes, comme le citron, la bergamote, l'orange ou le pamplemousse : elle est fraîche, pétillante et légère.",
      },
      { role: 'user', content: message },
    ];
  }
  return [
    { role: 'system', content: CONSIGNE_REDIGER },
    ...EXEMPLES_QUESTIONS.flatMap(([q, r], i): ChatMessage[] => [
      {
        role: 'user',
        content:
          i === 0
            ? tourQuestion(FICHE_EXEMPLE, q)
            : `MESSAGE DU COMMERÇANT\n${q}`,
      },
      { role: 'assistant', content: r },
    ]),
    { role: 'user', content: tourQuestion(fiche, message) },
  ];
}

// Texte brut, sans mise en forme ; une phrase coupée par la limite de
// longueur est retirée
export function nettoyer(brut: string) {
  let t = brut
    .replace(/[*#_`]+/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    // Mot interne du prompt, sans sens pour le commerçant
    .replace(/\b(dans |de )?la FICHE\b/gi, (_m, de) =>
      de ? `${de}la sélection` : 'la sélection',
    )
    .replace(/\bFICHE\b/g, 'sélection')
    .trim();
  if (!/[.!?…]$/.test(t)) {
    const fin = Math.max(t.lastIndexOf('. '), t.lastIndexOf('! '));
    if (fin > 0) t = t.slice(0, fin + 1);
  }
  return t.slice(0, 900);
}

// Nombres d'un texte, normalisés (« 4 836 » -> 4836, « 1,4 » -> 1.4)
const sansSeparateurs = (texte: string) =>
  texte.replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1');
function nombres(texte: string) {
  return (sansSeparateurs(texte).match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) =>
    String(Number(n.replace(',', '.'))),
  );
}

// Prix et pourcentages d'un texte (« 0 € », « 82 % ») : toujours vérifiés,
// même petits
function montants(texte: string) {
  return nombres(
    (
      sansSeparateurs(texte).match(
        /\d+(?:[.,]\d+)?\s*(?:€|%|euros?\b|eur\b)/gi,
      ) ?? []
    ).join(' '),
  );
}

const TUTOIEMENT = /\b(tu|toi|ta|tes)\b|n'hesite pas|\benvisage\b/;
const CONSEIL =
  /envisag|combiner|combinez|en combinant|melanger|melangez|en melangeant|proportion|ajout(er|ez) (des|du|de l|d'|un|une)|pour ameliorer|en ajustant (certains|les|des) ingredients|me contacter/;
const PRIX = /\d\s*(€|euros?\b)/i;

const phrases = (texte: string) =>
  texte.split(/(?<=[.!?…])\s+/).filter((p) => p.trim());

// Le nom ou le code (« FM1006 ») d'une formule apparaît-il dans le texte ?
function position(t: string, nom: string) {
  const n = plain(nom);
  const code = /[a-z]{2}\d{4}/.exec(n)?.[0];
  const i = t.indexOf(n);
  const j = code ? t.indexOf(code) : -1;
  return [i, j].filter((x) => x >= 0).sort((a, b) => a - b)[0] ?? -1;
}

// Garde-fou d'une réponse à une question, phrase par phrase : retire les
// phrases qui tutoient, donnent un conseil non demandé, questionnent le
// commerçant, citent une formule non proposée, donnent un prix à une formule
// (seuls des ingrédients ont un prix) ou un chiffre absent de la fiche.
export function affiner(
  texte: string,
  {
    fiche,
    interdites,
    proposees,
  }: { fiche: string; interdites: string[]; proposees: string[] },
) {
  const autorises = new Set(nombres(fiche));
  const garder: string[] = [];
  const retirees: string[] = [];
  for (const p of phrases(texte)) {
    const t = plain(p).replace(/’/g, "'");
    const chiffreOk =
      nombres(p).every(
        (n) => autorises.has(n) || (Number.isInteger(+n) && +n <= 10),
      ) && montants(p).every((n) => autorises.has(n));
    const raison = TUTOIEMENT.test(t)
      ? 'tutoiement'
      : CONSEIL.test(t)
        ? 'conseil non demandé'
        : p.trim().endsWith('?')
          ? 'question au commerçant'
          : interdites.some((nom) => position(t, nom) >= 0)
            ? 'formule non proposée'
            : PRIX.test(sansSeparateurs(p)) &&
                proposees.some((nom) => position(t, nom) >= 0)
              ? 'prix donné à une formule'
              : !chiffreOk
                ? 'chiffre absent de la fiche'
                : null;
    if (raison) retirees.push(`${raison} : ${p}`);
    else garder.push(p);
  }
  return { texte: garder.join(' '), retirees };
}

// Explication écrite par le modèle : une phrase, sans chiffre, sans nom de
// formule, sans conseil ni tutoiement. Renvoie null si elle est écartée.
// L'explication a « elle » pour sujet : un adjectif au masculin en tête est une
// faute, comme « elle est fraîcheur »
const FAUTE =
  /^(elle est )?(boise|floral|frais|chaud|gourmand|doux|fruite|chaleureux)\b|\b(est|et) (fraicheur|chaleur)\b|frasere|sans ingredients/u;
// Mot répété (« boisé et boisé », « fraîcheur et de fraîcheur »)
const REPETITION = /\b(\p{L}+) et (de )?\1\b/u;

const MOTS_AXES: Record<Axe, string> = {
  chaleur: 'chaud[es]*|chaleur|chaleureu[sxe]+',
  fraicheur: 'frais|fraiches?|fraicheur',
  floral: 'florale?s?',
  boise: 'boisee?s?',
  intensite: 'intenses?|intensite',
};

// Le texte prête-t-il à la formule une qualité que son profil n'a pas ?
// (les négations « sans boisé », « chaleur très faible » restent permises)
function contredit(t: string, profil: Record<Axe, number>) {
  return AXES.some((a) => {
    if (profil[a] >= 4) return false;
    const sansNegations = t.replace(
      new RegExp(
        `\\b(sans|peu|aucune?|pas de)( \\p{L}+)? (${MOTS_AXES[a]})\\b|\\b(${MOTS_AXES[a]}) (tres )?(faible|nulle|minimale|discrete)`,
        'gu',
      ),
      '',
    );
    return new RegExp(`\\b(${MOTS_AXES[a]})\\b`, 'u').test(sansNegations);
  });
}

export function validerPourquoi(
  brut: string,
  nomsFormules: string[],
  premiere: string,
  profil?: Record<Axe, number>,
) {
  let p = phrases(nettoyer(brut))[0]?.trim() ?? '';
  // « Key Lime cream, fraîcheur maximale… » : le nom est déjà écrit par le code
  if (plain(p).startsWith(plain(premiere))) {
    p = p.slice(premiere.length).replace(/^[\s,:;–-]+/, '');
  }
  const t = plain(p).replace(/’/g, "'");
  if (p.length < 10 || p.length > 220 || /\d/.test(p) || p.endsWith('?')) {
    return null;
  }
  if (TUTOIEMENT.test(t) || CONSEIL.test(t)) return null;
  if (FAUTE.test(t) || REPETITION.test(t)) return null;
  if (profil && contredit(t, profil)) return null;
  if (nomsFormules.some((n) => position(t, n) >= 0)) return null;
  return p.replace(/[.!…]+$/, '');
}

type Formule = Recommandation['formules'][number];

const ADJECTIFS: Record<Axe, string> = {
  chaleur: 'chaude',
  fraicheur: 'fraîche',
  floral: 'florale',
  boise: 'boisée',
  intensite: 'intense',
};
const AVEC_ARTICLE: Record<Axe, string> = {
  chaleur: 'la chaleur',
  fraicheur: 'la fraîcheur',
  floral: 'le floral',
  boise: 'le boisé',
  intensite: "l'intensité",
};

const enFrancais = (mots: string[]) =>
  mots.length > 1
    ? `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}`
    : (mots[0] ?? '');

// Ce qu'une autre formule apporte de plus que la première, calculé sur les
// profils (à défaut, ce qu'elle a de moins)
// `deja` : la nuance de l'autre piste, pour ne pas écrire deux fois la même
function nuance(ref: Formule, f: Formule, deja = '') {
  const ecarts = AXES.map((x) => [x, f.profil[x] - ref.profil[x]] as const);
  const candidates = [
    ...[...ecarts]
      .sort((u, v) => v[1] - u[1])
      .filter(([, e]) => e >= 1.5)
      .map(([x]) => `plus ${ADJECTIFS[x]}`),
    ...[...ecarts]
      .sort((u, v) => u[1] - v[1])
      .filter(([, e]) => e <= -1.5)
      .map(([x]) => `moins ${ADJECTIFS[x]}`),
  ];
  return candidates.find((c) => c !== deja) ?? candidates[0] ?? 'très proche';
}

// Explication écrite par le code, quand celle du modèle est écartée
function pourquoiCode(reco: Recommandation) {
  const forts = pointsForts(reco.scores_utilises).map((a) => AVEC_ARTICLE[a]);
  return `c'est la plus proche de votre demande, notamment sur ${enFrancais(forts)}`;
}

const minusculeInitiale = (s: string) =>
  /^[A-ZÀ-Ý][a-zà-ÿ]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;

// La présentation : les faits par le code, l'explication par le modèle
export function presenter(
  reco: Recommandation,
  pourquoi: string,
  intention: 'demande' | 'ajustement',
) {
  const [a, ...autres] = reco.formules;
  const debut = intention === 'ajustement' ? "C'est noté. " : '';
  let texte = `${debut}Je vous propose ${nomCourt(a.nom)}, à ${Math.round(a.correspondance_pct)} % de correspondance : ${minusculeInitiale(pourquoi)}.`;
  const [b, c] = autres;
  const nb = b ? nuance(a, b) : '';
  const pistes = [
    ...(b ? [`${nomCourt(b.nom)} (${nb})`] : []),
    ...(c ? [`${nomCourt(c.nom)} (${nuance(a, c, nb)})`] : []),
  ];
  if (pistes.length === 2) {
    texte += ` ${pistes[0]} et ${pistes[1]} sont deux autres pistes.`;
  } else if (pistes.length === 1) {
    texte += ` ${pistes[0]} est une autre piste.`;
  }
  return `${texte} Ajustez les curseurs ou posez-moi une question pour affiner la sélection.`;
}

// Réponses écrites par le code : quand le modèle est indisponible, que sa
// réponse est écartée par le garde-fou, ou pour un message sans demande
export function reponseSecours(
  intention: Intention,
  reco: Recommandation | null,
  avecSelection = false,
  message = '',
): string {
  if (intention === 'autre') {
    return avecSelection
      ? 'Avec plaisir ! Vous pouvez ajuster les curseurs ou me poser une question sur les formules proposées.'
      : 'Bonjour ! Décrivez-moi votre boutique et l’ambiance olfactive que vous souhaitez : je vous proposerai les formules Givaudan les plus proches.';
  }
  if (!reco?.formules.length) {
    return 'Je suis le conseiller en parfum d’ambiance de Givaudan. Décrivez-moi votre boutique et l’odeur que vous souhaitez : je vous proposerai les formules les plus proches.';
  }
  if (intention === 'question') {
    return reponseQuestionCode(plain(message), reco);
  }
  return presenter(reco, pourquoiCode(reco), intention);
}

// Questions de fait sur la sélection : le code calcule la réponse. Un petit
// modèle se trompe sur l'ordre des formules, les notes et les prix. Renvoie null
// pour les autres questions.
export function reponseFait(message: string, reco: Recommandation) {
  const m = message.replace(/\s+/g, ' ');
  const [a] = reco.formules;
  const rang = /deuxieme|seconde|2e\b/.test(m)
    ? 1
    : /troisieme|3e\b/.test(m)
      ? 2
      : /premiere|1re\b|premier\b/.test(m)
        ? 0
        : -1;
  const argent = /\bprix\b|\bcout|\btarif|\bchere?s?\b/.test(m);
  if (/ingredient/.test(m) && argent) {
    const prix = reco.ingredients
      .filter((i) => i.prix_indicatif_eur_kg !== null)
      .sort((x, y) => x.prix_indicatif_eur_kg! - y.prix_indicatif_eur_kg!);
    if (!prix.length) {
      return 'Je n’ai pas cette information : aucun des ingrédients proposés n’a de prix connu.';
    }
    const i = /plus chere?\b/.test(m) ? prix[prix.length - 1] : prix[0];
    return `Parmi les ingrédients proposés, le ${/plus chere?\b/.test(m) ? 'plus' : 'moins'} cher est ${i.nom}, à ${i.prix_indicatif_eur_kg} €/kg (prix indicatif de revendeur, pas un tarif Givaudan).`;
  }
  if (argent) {
    return 'Je n’ai pas cette information : le prix des formules n’est pas disponible. Seuls certains ingrédients ont un prix indicatif de revendeur, affiché sous les formules.';
  }
  if (/ingredient/.test(m) && rang >= 0 && reco.formules[rang]) {
    const f = reco.formules[rang];
    return `Les ingrédients Givaudan principaux de ${nomCourt(f.nom)} sont ${enFrancais(f.ingredients_givaudan_principaux.split(' · '))}.`;
  }
  const superlatif =
    /(la|le) plus (chaud|frais|fraich|floral|boise|intense)/.exec(m)?.[2];
  if (superlatif) {
    const axe = AXES.find((x) =>
      plain(SUPERLATIFS[x]).includes(` plus ${superlatif.slice(0, 4)}`),
    )!;
    const note = (f: Formule) => (f.profil as Record<Axe, number>)[axe];
    const top = reco.formules.reduce((x, y) => (note(y) > note(x) ? y : x));
    return `Parmi les formules proposées, ${SUPERLATIFS[axe]} est ${nomCourt(top.nom)} (${NOMS_AXES[axe]} : ${String(note(top)).replace('.', ',')} sur 10).`;
  }
  if (/pourquoi/.test(m)) {
    const f = reco.formules[Math.max(rang, 0)];
    if (!f) return null;
    const forts = pointsForts(reco.scores_utilises);
    const place =
      f === a
        ? 'la formule la plus proche de votre demande'
        : `la ${f.rang}e formule la plus proche de votre demande`;
    return `${nomCourt(f.nom)} est ${place}, à ${Math.round(f.correspondance_pct)} % de correspondance. Sur ses points forts, elle obtient ${enFrancais(forts.map((x) => `${NOMS_AXES[x]} ${String((f.profil as Record<Axe, number>)[x]).replace('.', ',')} sur 10 (demandé : ${reco.scores_utilises[x]})`))}.`;
  }
  return null;
}

// Question à laquelle ni le code ni le modèle ne savent répondre
function reponseQuestionCode(m: string, reco: Recommandation) {
  return (
    reponseFait(m, reco) ??
    'Je n’ai pas cette information sous une forme fiable. Retournez les cartes des formules pour voir leurs familles, leurs ingrédients et leur profil, ou décrivez l’odeur souhaitée pour affiner la sélection.'
  );
}

export async function rediger({
  message,
  intention,
  demande,
  reco,
  nomsFormules,
}: {
  message: string;
  intention: Exclude<Intention, 'autre'>;
  demande: string | null;
  reco: Recommandation | null;
  // Noms courts des 13 formules : celles qui ne sont pas proposées sont interdites
  nomsFormules: string[];
}): Promise<{
  reponse: string;
  methode: MethodeReponse;
  probleme?: string;
  retirees: string[];
}> {
  const fiche = reco ? ficheTexte(reco, demande) : null;
  const proposees = reco?.formules.map((f) => nomCourt(f.nom)) ?? [];
  const interdites = nomsFormules.filter((n) => !proposees.includes(n));
  let probleme: string;
  let retirees: string[] = [];
  const fait =
    intention === 'question' && reco ? reponseFait(plain(message), reco) : null;
  if (fait) return { reponse: fait, methode: 'calcul', retirees };
  try {
    if (intention !== 'question' && reco && fiche) {
      // Présentation : le modèle explique, le code assemble
      const brut = await complete(messagesPourquoi(fiche), {
        maxTokens: 60,
        timeoutMs: 120_000,
      });
      const pourquoi = validerPourquoi(
        brut,
        nomsFormules,
        proposees[0],
        reco.formules[0].profil as Record<Axe, number>,
      );
      if (pourquoi) {
        return {
          reponse: presenter(reco, pourquoi, intention),
          methode: 'modèle',
          retirees,
        };
      }
      probleme = `explication écartée : ${nettoyer(brut)}`;
    } else {
      // Question : le modèle répond, le garde-fou retire les phrases fautives
      const brut = nettoyer(
        await complete(messagesQuestion(message, fiche), {
          maxTokens: 120,
          timeoutMs: 120_000,
        }),
      );
      const filtre = affiner(brut, {
        fiche: `${fiche ?? ''}\n${GLOSSAIRE}`,
        interdites,
        proposees,
      });
      retirees = filtre.retirees;
      let texte = filtre.texte;
      if (texte.length >= 15) {
        const seulementRefus = /^je n'ai pas cette information\.?$/.test(
          plain(texte).replace(/’/g, "'"),
        );
        // Phrases de fin écrites par le code, si le modèle ne les a pas mises
        if (fiche === null && !/boutique/i.test(texte)) {
          texte +=
            ' Décrivez-moi votre boutique et l’odeur que vous souhaitez : je vous proposerai les formules Givaudan les plus proches.';
        } else if (seulementRefus) {
          texte +=
            ' Je peux vous renseigner sur les formules proposées, leurs ingrédients et leurs prix indicatifs.';
        }
        return { reponse: texte, methode: 'modèle', retirees };
      }
      probleme = 'aucune phrase utilisable';
    }
    console.warn(`Réponse du modèle écartée (${probleme})`);
  } catch (err) {
    probleme = 'modèle indisponible';
    journaliser('Rédaction par le modèle impossible, réponse de secours', err);
  }
  return {
    reponse: reponseSecours(intention, reco, false, message),
    methode: 'secours',
    probleme,
    retirees,
  };
}
