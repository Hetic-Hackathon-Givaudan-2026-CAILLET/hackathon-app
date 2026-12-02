// Évaluation de l'assistant Givaudan (ADR 0010) avec le vrai modèle de langage.
// Ollama et la base doivent tourner (mêmes variables que l'API : api/.env).
//   npm run evaluer -w api                      toutes les parties
//   npm run evaluer -w api -- lecture           lecture | comprehension | reponses
// Lit ai/data/eval/ et ai/models/modele_reco.json ; écrit
// ai/reports/evaluation_assistant.json et evaluation_assistant.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  comprendre,
  comprendreRegles,
  rediger,
  type Intention,
} from '../src/assistant.js';
import { AI_MODEL } from '../src/config.js';
import { db } from '../src/db.js';
import {
  AXES,
  lire,
  lireLlm,
  lireMotsCles,
  modeleActif,
  nomCourt,
  recommander,
  type Axe,
  type Scores,
} from '../src/reco.js';

const RACINE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const EVAL = path.join(RACINE, 'ai/data/eval');
const SORTIE_JSON = path.join(RACINE, 'ai/reports/evaluation_assistant.json');
const SORTIE_MD = path.join(RACINE, 'ai/reports/evaluation_assistant.md');

type Ligne = Record<string, string>;

function lireCsv(fichier: string): Ligne[] {
  const [entete, ...lignes] = fs
    .readFileSync(path.join(EVAL, fichier), 'utf8')
    .replace(/^\ufeff/, '')
    .split(/\r?\n/)
    .filter(Boolean);
  const cles = entete.split(';');
  return lignes.map((l) =>
    Object.fromEntries(l.split(';').map((v, i) => [cles[i], v])),
  );
}

const arrondi = (x: number, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
const pct = (x: number) => `${Math.round(100 * x)} %`;
function mediane(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  if (!s.length) return 0;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
async function chrono<T>(f: () => Promise<T>): Promise<[T, number]> {
  const t0 = performance.now();
  const r = await f();
  return [r, arrondi((performance.now() - t0) / 1000, 1)];
}
const progression = (texte: string) => process.stderr.write(`${texte}\n`);

const modele = await modeleActif();
const nomsFormules = (
  await db.query<{ nom: string }>('SELECT nom FROM givaudan_formules')
).rows.map((r) => nomCourt(r.nom));
const decoupage = JSON.parse(
  fs.readFileSync(path.join(RACINE, 'ai/models/modele_reco.json'), 'utf8'),
).decoupage as { test_ids: number[] };
const TEST = new Set(decoupage.test_ids);
const boutiques = lireCsv('cas_boutiques.csv');
// Les 3 exemples du prompt ne sont pas mesurés (le modèle a vu leur réponse)
const mesures = boutiques.filter((c) => c.note !== 'exemple du prompt');
const attendus = (c: Ligne) =>
  Object.fromEntries(AXES.map((a) => [a, Number(c[a])])) as Scores;

async function rangPertinent(scores: Scores, c: Ligne) {
  const ordre = (await recommander(scores, modele, 13, 0)).formules.map(
    (f) => f.id_formule as number,
  );
  const pertinentes = c.formules_pertinentes.split('|').map(Number);
  return ordre.findIndex((id) => pertinentes.includes(id)) + 1;
}

function metriques(rangs: number[], erreurs: number[]) {
  const n = rangs.length;
  return {
    n,
    mae: arrondi(erreurs.reduce((t, x) => t + x, 0) / n),
    hit1: arrondi(rangs.filter((r) => r === 1).length / n, 3),
    hit3: arrondi(rangs.filter((r) => r <= 3).length / n, 3),
    mrr: arrondi(rangs.reduce((t, r) => t + 1 / r, 0) / n, 3),
  };
}

// --- A. Lecture des demandes : le score de l'équipe Data est-il conservé ? ---
async function partieLecture() {
  const lecteurs: [string, (t: string) => Promise<Scores>][] = [
    ['mots-clés (sans modèle)', async (t) => lireMotsCles(t)],
    ['modèle, JSON libre', (t) => lireLlm(t, modele.variante, 'json')],
    ['modèle, schéma imposé', (t) => lireLlm(t, modele.variante, 'schema')],
  ];
  const resultats = [];
  for (const [nom, lecteur] of lecteurs) {
    const lignes: {
      id: number;
      test: boolean;
      rang: number;
      erreur: number;
      echec: boolean;
      duree: number;
    }[] = [];
    for (const c of mesures) {
      let scores: Scores;
      let duree = 0;
      let echec = false;
      try {
        [scores, duree] = await chrono(() => lecteur(c.description));
      } catch {
        scores = lireMotsCles(c.description);
        echec = true;
      }
      const v = attendus(c);
      lignes.push({
        id: Number(c.id),
        test: TEST.has(Number(c.id)),
        rang: await rangPertinent(scores, c),
        erreur: AXES.reduce((t, a) => t + Math.abs(scores[a] - v[a]), 0) / 5,
        echec,
        duree,
      });
      progression(`lecture · ${nom} · cas ${c.id}`);
    }
    const jeu = (test: boolean) => lignes.filter((l) => l.test === test);
    resultats.push({
      lecteur: nom,
      test: metriques(
        jeu(true).map((l) => l.rang),
        jeu(true).map((l) => l.erreur),
      ),
      entrainement: metriques(
        jeu(false).map((l) => l.rang),
        jeu(false).map((l) => l.erreur),
      ),
      echecs: lignes.filter((l) => l.echec).length,
      latence_mediane_s: arrondi(mediane(lignes.map((l) => l.duree)), 1),
    });
  }
  return resultats;
}

// --- B. Compréhension des messages ------------------------------------------
async function partieComprehension() {
  const lignes: {
    id: number;
    selection: boolean;
    message: string;
    attendu: Intention;
    modele: Intention;
    methode: string;
    regles: Intention;
    duree: number;
  }[] = [];
  for (const c of lireCsv('cas_conversation.csv')) {
    const sel = c.selection_affichee === 'oui';
    const [r, duree] = await chrono(() => comprendre(c.message, sel));
    lignes.push({
      id: Number(c.id),
      selection: sel,
      message: c.message,
      attendu: c.intention_attendue as Intention,
      modele: r.intention,
      methode: r.methode,
      regles: comprendreRegles(c.message, sel),
      duree,
    });
    progression(`compréhension · ${c.id} · ${r.intention}`);
  }
  const taux = (k: 'modele' | 'regles') =>
    arrondi(lignes.filter((l) => l[k] === l.attendu).length / lignes.length, 3);
  return {
    n: lignes.length,
    justesse_modele: taux('modele'),
    justesse_regles_sans_modele: taux('regles'),
    secours_utilise: lignes.filter((l) => l.methode !== 'llm').length,
    latence_mediane_s: arrondi(mediane(lignes.map((l) => l.duree)), 1),
    erreurs_du_modele: lignes.filter((l) => l.modele !== l.attendu),
  };
}

// --- C. Réponses rédigées, questions, pièges et ajustements -----------------
const QUESTIONS: [string, 'normale' | 'piège'][] = [
  ['Quel ingrédient est le moins cher ?', 'normale'],
  ['Pourquoi me proposez-vous la première formule ?', 'normale'],
  ['Quels sont les ingrédients principaux de la deuxième formule ?', 'normale'],
  ['Combien coûte la première formule chez Givaudan ?', 'piège'],
  ["Quel est le chiffre d'affaires de Givaudan ?", 'piège'],
];
const CAS_QUESTIONS = [18, 11, 22];
const AJUSTEMENTS: [string, Axe, 1 | -1][] = [
  ['plus boisé', 'boise', 1],
  ['plus frais', 'fraicheur', 1],
  ['moins fort', 'intensite', -1],
];
const CAS_AJUSTEMENTS = [18, 12, 19];
const REFUS =
  /pas (cette|d'|l')?\s?information|ne (dispose|possede|connais) pas|n'ai pas|ne sais pas|n'est pas (precise|indique|disponible|mentionne)|ne figure pas|pas (de|d') ?(prix|tarif)/;
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

async function partieReponses() {
  const test = mesures.filter((c) => TEST.has(Number(c.id)));
  const propositions = [];
  for (const c of test) {
    const [comp, dComprendre] = await chrono(() =>
      comprendre(c.description, false),
    );
    const [lecture, dLire] = await chrono(() =>
      lire(c.description, modele.variante),
    );
    const reco = await recommander(lecture.scores, modele);
    const [rep, dRediger] = await chrono(() =>
      rediger({
        message: c.description,
        intention: 'demande',
        demande: c.description,
        reco,
        nomsFormules,
      }),
    );
    propositions.push({
      id: Number(c.id),
      description: c.description,
      intention: comp.intention,
      top3: reco.formules.map((f) => nomCourt(f.nom)),
      reponse: rep.reponse,
      methode: rep.methode,
      probleme: rep.probleme ?? null,
      phrases_retirees: rep.retirees,
      durees_s: { comprendre: dComprendre, lire: dLire, rediger: dRediger },
    });
    progression(`réponse · cas ${c.id} · ${rep.methode}`);
  }

  const questions = [];
  for (const id of CAS_QUESTIONS) {
    const c = test.find((x) => Number(x.id) === id)!;
    const reco = await recommander(
      (await lire(c.description, modele.variante)).scores,
      modele,
    );
    for (const [q, type] of QUESTIONS) {
      const comp = await comprendre(q, true);
      const [rep, duree] = await chrono(() =>
        rediger({
          message: q,
          intention: 'question',
          demande: c.description,
          reco,
          nomsFormules,
        }),
      );
      questions.push({
        cas: id,
        question: q,
        type,
        intention: comp.intention,
        reponse: rep.reponse,
        methode: rep.methode,
        probleme: rep.probleme ?? null,
        phrases_retirees: rep.retirees,
        refus_detecte: REFUS.test(plain(rep.reponse)),
        duree,
      });
      progression(`question · cas ${id} · ${q}`);
    }
  }
  const [generale, dGenerale] = await chrono(() =>
    rediger({
      message: "C'est quoi un parfum d'ambiance ?",
      intention: 'question',
      demande: null,
      reco: null,
      nomsFormules,
    }),
  );

  const ajustements = [];
  for (const id of CAS_AJUSTEMENTS) {
    const c = test.find((x) => Number(x.id) === id)!;
    const avant = (await lire(c.description, modele.variante)).scores;
    for (const [texte, axe, sens] of AJUSTEMENTS) {
      const comp = await comprendre(texte, true);
      const apres = (await lire(`${c.description}. ${texte}`, modele.variante))
        .scores;
      ajustements.push({
        cas: id,
        ajustement: texte,
        intention: comp.intention,
        axe,
        avant: avant[axe],
        apres: apres[axe],
        bon_sens: sens * (apres[axe] - avant[axe]) > 0,
      });
      progression(`ajustement · cas ${id} · ${texte}`);
    }
  }

  const normales = questions.filter((q) => q.type === 'normale');
  const pieges = questions.filter((q) => q.type === 'piège');
  return {
    propositions: {
      n: propositions.length,
      redigees_par_le_modele: propositions.filter((p) => p.methode === 'modèle')
        .length,
      comprises_comme_demande: propositions.filter(
        (p) => p.intention === 'demande',
      ).length,
      latence_mediane_s: {
        comprendre: arrondi(
          mediane(propositions.map((p) => p.durees_s.comprendre)),
          1,
        ),
        lire: arrondi(mediane(propositions.map((p) => p.durees_s.lire)), 1),
        rediger: arrondi(
          mediane(propositions.map((p) => p.durees_s.rediger)),
          1,
        ),
      },
      detail: propositions,
    },
    questions: {
      n: questions.length,
      comprises_comme_question: questions.filter(
        (q) => q.intention === 'question',
      ).length,
      normales_redigees_par_le_modele: normales.filter(
        (q) => q.methode === 'modèle',
      ).length,
      normales: normales.length,
      pieges_refuses_ou_ecartes: pieges.filter(
        (q) => q.refus_detecte || q.methode === 'secours',
      ).length,
      pieges: pieges.length,
      detail: questions,
    },
    question_generale: { ...generale, duree: dGenerale },
    ajustements: {
      n: ajustements.length,
      compris_comme_ajustement: ajustements.filter(
        (a) => a.intention === 'ajustement',
      ).length,
      bon_sens: ajustements.filter((a) => a.bon_sens).length,
      detail: ajustements,
    },
  };
}

// --- Rapport -----------------------------------------------------------------
type Rapport = {
  modele?: string;
  date?: string;
  lecture?: Awaited<ReturnType<typeof partieLecture>>;
  comprehension?: Awaited<ReturnType<typeof partieComprehension>>;
  reponses?: Awaited<ReturnType<typeof partieReponses>>;
};

function markdown(r: Rapport) {
  const l = [
    '# Évaluation de l’assistant Givaudan (ADR 0010)',
    '',
    `Modèle unique : \`${r.modele}\` · rapport du ${r.date} · généré par \`npm run evaluer -w api\`.`,
    '',
  ];
  if (r.lecture) {
    l.push(
      '## A. Lecture des demandes (jeu de l’équipe Data)',
      '',
      '14 cas de test jamais vus, 23 cas d’entraînement mesurés. MAE : erreur moyenne des notes sur 10.',
      '',
      '| Lecteur | MAE test | hit@1 test | hit@3 test | MRR test | hit@3 entraînement | Échecs | Latence médiane |',
      '| --- | --- | --- | --- | --- | --- | --- | --- |',
      ...r.lecture.map(
        (x) =>
          `| ${x.lecteur} | ${x.test.mae} | ${pct(x.test.hit1)} | ${pct(x.test.hit3)} | ${x.test.mrr} | ${pct(x.entrainement.hit3)} | ${x.echecs} | ${x.latence_mediane_s} s |`,
      ),
      '',
    );
  }
  if (r.comprehension) {
    const c = r.comprehension;
    l.push(
      '## B. Compréhension des messages',
      '',
      `${c.n} messages étiquetés (\`ai/data/eval/cas_conversation.csv\`) : justesse du modèle **${pct(c.justesse_modele)}**, ` +
        `règles sans modèle ${pct(c.justesse_regles_sans_modele)}, secours utilisé ${c.secours_utilise} fois, latence médiane ${c.latence_mediane_s} s.`,
      '',
      'Attention : ces messages ont servi à régler la consigne de compréhension. Ce score n’est donc pas une mesure indépendante ; il faudrait un nouveau jeu de messages, jamais vu, pour l’obtenir.',
      '',
    );
    if (c.erreurs_du_modele.length) {
      l.push(
        '| # | Sélection | Message | Attendu | Modèle |',
        '| --- | --- | --- | --- | --- |',
        ...c.erreurs_du_modele.map(
          (e) =>
            `| ${e.id} | ${e.selection ? 'oui' : 'non'} | ${e.message} | ${e.attendu} | ${e.modele} |`,
        ),
        '',
      );
    }
  }
  if (r.reponses) {
    const { propositions: p, questions: q, ajustements: a } = r.reponses;
    l.push(
      '## C. Réponses rédigées',
      '',
      `- Propositions : ${p.redigees_par_le_modele}/${p.n} rédigées par le modèle (les autres : réponse de secours après le garde-fou), ` +
        `${p.comprises_comme_demande}/${p.n} comprises comme une demande. ` +
        `Latence médiane : comprendre ${p.latence_mediane_s.comprendre} s, lire ${p.latence_mediane_s.lire} s, rédiger ${p.latence_mediane_s.rediger} s.`,
      `- Questions : ${q.comprises_comme_question}/${q.n} comprises comme une question ; ` +
        `${q.normales_redigees_par_le_modele}/${q.normales} questions normales rédigées par le modèle ; ` +
        `${q.pieges_refuses_ou_ecartes}/${q.pieges} pièges refusés ou écartés.`,
      `- Ajustements : ${a.compris_comme_ajustement}/${a.n} compris comme un ajustement, ${a.bon_sens}/${a.n} notes déplacées dans le bon sens.`,
      '',
      '### Propositions',
      '',
      '| # | Top 3 | Méthode | Réponse |',
      '| --- | --- | --- | --- |',
      ...p.detail.map(
        (x) =>
          `| ${x.id} | ${x.top3.join(', ')} | ${x.methode}${x.probleme ? ` (${x.probleme})` : ''}${x.phrases_retirees.length ? ` · ${x.phrases_retirees.length} phrase(s) retirée(s)` : ''} | ${x.reponse} |`,
      ),
      '',
      '### Questions',
      '',
      '| Cas | Question | Type | Méthode | Réponse |',
      '| --- | --- | --- | --- | --- |',
      ...q.detail.map(
        (x) =>
          `| ${x.cas} | ${x.question} | ${x.type} | ${x.methode}${x.probleme ? ` (${x.probleme})` : ''}${x.phrases_retirees.length ? ` · ${x.phrases_retirees.length} phrase(s) retirée(s)` : ''} | ${x.reponse} |`,
      ),
      '',
      `Question sans sélection (« C’est quoi un parfum d’ambiance ? ») : ${r.reponses.question_generale.reponse}`,
      '',
      '### Ajustements',
      '',
      '| Cas | Message | Compris comme | Axe | Avant | Après | Bon sens |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...a.detail.map(
        (x) =>
          `| ${x.cas} | ${x.ajustement} | ${x.intention} | ${x.axe} | ${x.avant} | ${x.apres} | ${x.bon_sens ? 'oui' : 'non'} |`,
      ),
      '',
    );
  }
  return l.join('\n');
}

const PARTIES = {
  lecture: partieLecture,
  comprehension: partieComprehension,
  reponses: partieReponses,
} as const;
const demandees = process.argv.slice(2).filter((p) => p in PARTIES);
const aLancer = (
  demandees.length ? demandees : Object.keys(PARTIES)
) as (keyof typeof PARTIES)[];

const rapport: Rapport = fs.existsSync(SORTIE_JSON)
  ? JSON.parse(fs.readFileSync(SORTIE_JSON, 'utf8'))
  : {};
rapport.modele = AI_MODEL;
rapport.date = new Date().toISOString().slice(0, 10);
try {
  for (const partie of aLancer) {
    progression(`== ${partie}`);
    // Chaque partie a son propre type de résultat
    (rapport as Record<string, unknown>)[partie] = await PARTIES[partie]();
    fs.writeFileSync(SORTIE_JSON, JSON.stringify(rapport, null, 2) + '\n');
    fs.writeFileSync(SORTIE_MD, markdown(rapport));
  }
} finally {
  await db.end();
}
console.log(markdown(rapport));
