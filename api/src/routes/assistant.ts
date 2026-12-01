import { Router } from 'express';
import { AI_SOURCE, origine, origineLecture } from '../ai.js';
import {
  comprendre,
  rediger,
  reponseSecours,
  type Intention,
} from '../assistant.js';
import { db } from '../db.js';
import { asObject, HttpError, optInt, optText, type Json } from '../http.js';
import {
  AXES,
  lire,
  modeleActif,
  nomCourt,
  recommander,
  type Scores,
} from '../reco.js';

// Assistant Givaudan (ADR 0010) : un seul modèle de langage, en deux temps
// pour que les formules s'affichent sans attendre la réponse rédigée :
//   POST /api/assistant          comprendre, lire, calculer -> formules
//   POST /api/assistant/reponse  rédiger la réponse à partir de ces formules
// Le serveur ne garde rien : le front renvoie la demande en cours et les
// curseurs affichés.
export const assistant = Router();

const DEMANDE_MAX = 2000;

function message(body: Json) {
  const m = optText(body, 'message', 1000);
  if (!m) throw new HttpError(400, 'message : 1 à 1000 caractères attendus');
  return m;
}

// Curseurs affichés (5 entiers de 0 à 10), ou null s'il n'y a pas de sélection
function scoresAffiches(body: Json): Scores | null {
  if (body.scores === undefined || body.scores === null) return null;
  const s = asObject(body.scores);
  const scores = {} as Scores;
  for (const a of AXES) {
    const v = optInt(s, a, 0, 10);
    if (v === null) {
      throw new HttpError(400, `scores.${a} : entier entre 0 et 10 attendu`);
    }
    scores[a] = v;
  }
  return scores;
}

// Noms courts des 13 formules, pour le garde-fou de la réponse
let noms: Promise<string[]> | null = null;
function nomsFormules() {
  noms ??= db
    .query<{ nom: string }>('SELECT nom FROM givaudan_formules ORDER BY id')
    .then((r) => r.rows.map((x) => nomCourt(x.nom)))
    .catch((err) => {
      noms = null;
      throw err;
    });
  return noms;
}

assistant.post('/assistant', async (req, res) => {
  const body = asObject(req.body);
  const texte = message(body);
  const scores = scoresAffiches(body);
  const precedente = optText(body, 'demande', DEMANDE_MAX + 1000);
  const avecSelection = scores !== null;
  const { intention, methode } = await comprendre(texte, avecSelection);
  const base = {
    intention,
    comprehension: methode,
    // Message que le cache ne connaît pas : le front le dit (ADR 0009)
    horsCache: AI_SOURCE === 'cache' && methode === 'règles',
  };

  if (intention === 'autre') {
    res.json({
      ...base,
      demande: precedente,
      recommandation: null,
      reponse: reponseSecours('autre', null, avecSelection),
    });
    return;
  }
  if (intention === 'question') {
    // La sélection affichée ne change pas ; la réponse vient ensuite
    res.json({
      ...base,
      demande: precedente,
      recommandation: null,
      reponse: null,
    });
    return;
  }

  // Nouvelle demande ou ajustement : la demande complète est relue par le
  // prompt évalué (reco.ts), puis le calcul choisit les formules
  const demande =
    intention === 'ajustement' && precedente
      ? `${precedente.slice(0, DEMANDE_MAX - texte.length - 2)}. ${texte}`
      : texte;
  const modele = await modeleActif();
  const lecture = await lire(demande, modele.variante);
  const reco = await recommander(lecture.scores, modele);
  res.json({
    ...base,
    horsCache:
      base.horsCache ||
      (AI_SOURCE === 'cache' && lecture.methode === 'mots-clés'),
    demande,
    recommandation: {
      ...reco,
      methode_lecture: lecture.methode,
      // Absente quand aucun modèle n'a lu la demande (mots-clés)
      ...(lecture.methode === 'llm' && origineLecture()),
    },
    reponse: null,
  });
});

const REDIGEABLES: Exclude<Intention, 'autre'>[] = [
  'demande',
  'ajustement',
  'question',
];

assistant.post('/assistant/reponse', async (req, res) => {
  const body = asObject(req.body);
  const texte = message(body);
  const intention = body.intention as Exclude<Intention, 'autre'>;
  if (!REDIGEABLES.includes(intention)) {
    throw new HttpError(400, 'intention : demande, ajustement ou question');
  }
  const scores = scoresAffiches(body);
  if (intention !== 'question' && !scores) {
    throw new HttpError(400, 'scores : attendus pour rédiger une proposition');
  }
  // Même calcul que la sélection affichée : la réponse parle des mêmes formules
  const reco = scores ? await recommander(scores, await modeleActif()) : null;
  const { reponse, methode, probleme } = await rediger({
    message: texte,
    intention,
    demande: optText(body, 'demande', DEMANDE_MAX + 1000),
    reco,
    nomsFormules: await nomsFormules(),
  });
  // Le détail du garde-fou (phrases retirées) reste dans les journaux du serveur
  // `source` est absente quand la réponse est écrite par le code (secours)
  res.json({
    reponse,
    methode,
    ...(methode === 'modèle' && origine()),
    horsCache: AI_SOURCE === 'cache' && probleme === 'modèle indisponible',
  });
});
