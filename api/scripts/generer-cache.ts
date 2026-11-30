// Enregistre les réponses du vrai modèle pour les demandes de démonstration
// (ADR 0009). Les demandes passent par l'API, dans le même ordre et avec les
// mêmes champs que depuis le site (web/src/actions.ts, envoyer) : les clés du
// cache sont donc exactement celles de la production.
// Utilisation : voir docs/adr/0009-cache-ia.md.
import { readFileSync, writeFileSync } from 'node:fs';

const API = process.env.API_URL ?? 'http://localhost:3000';

const fichier = (nom: string) => new URL(`../cache/${nom}`, import.meta.url);
const {
  demandes,
  ajustements,
  ajustables,
  salutations,
  questions,
  questionsGenerales,
} = JSON.parse(readFileSync(fichier('demandes-demo.json'), 'utf8')) as Record<
  string,
  string[]
>;

const catalogue = (await (await fetch(`${API}/api/catalog`)).json()) as {
  examples: { text: string }[];
};

type Selection = { demande: string; scores: Record<string, number> };

async function envoyer(route: string, corps: object) {
  const reponse = await fetch(`${API}/api/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  if (!reponse.ok) {
    throw new Error(`${route} : ${reponse.status} ${await reponse.text()}`);
  }
  return reponse.json();
}

const lignes: string[] = [];
const cellule = (texte: unknown) => String(texte ?? '—').replace(/[|\n]/g, ' ');

// Un message, avec ou sans sélection affichée. Renvoie la nouvelle sélection.
async function echange(
  message: string,
  selection?: Selection,
): Promise<Selection | undefined> {
  const r = await envoyer('assistant', { message, ...selection });
  const reco = r.recommandation;
  const demande: string | undefined = reco ? r.demande : selection?.demande;
  const scores = reco?.scores_utilises ?? selection?.scores;
  const suite =
    r.intention === 'autre'
      ? { reponse: r.reponse, methode: 'code' }
      : await envoyer('assistant/reponse', {
          message,
          intention: r.intention,
          ...(demande ? { demande } : {}),
          ...(scores ? { scores } : {}),
        });
  const texte = selection ? `[${selection.demande}] + ${message}` : message;
  const lecture = !reco
    ? '—'
    : reco.methode_lecture === 'llm'
      ? Object.values(reco.scores_utilises).join(' / ')
      : 'ÉCHEC (mots-clés)';
  lignes.push(
    `| ${[
      texte,
      `${r.intention} (${r.comprehension})`,
      lecture,
      reco?.formules.map((f: { nom: string }) => f.nom).join(', '),
      suite.reponse,
      suite.methode,
    ]
      .map(cellule)
      .join(' | ')} |`,
  );
  console.log(`${lignes.length}. ${r.intention} ${suite.methode} ${message}`);
  return reco
    ? { demande: r.demande, scores: reco.scores_utilises }
    : selection;
}

const exemples = catalogue.examples.map((e) => e.text);
const selections = new Map<string, Selection>();
for (const demande of new Set([...exemples, ...ajustables, ...demandes])) {
  const selection = await echange(demande);
  if (selection) selections.set(demande, selection);
}
for (const message of [...salutations, ...questionsGenerales]) {
  await echange(message);
}
// Suite d'une sélection : un ajustement ou une question, chacun à partir de la
// sélection de départ
for (const base of ajustables) {
  for (const message of [...ajustements, ...questions]) {
    await echange(message, selections.get(base));
  }
}

writeFileSync(
  fichier('relecture.md'),
  [
    '# Réponses à relire',
    '',
    'Notes : chaleur / fraîcheur / floral / boisé / intensité (sur 10).',
    'Méthode « secours » : la réponse du modèle a été écartée par le garde-fou,',
    'ou aucune réponse n’est enregistrée ; le code a écrit la réponse.',
    '',
    '| Message | Compris comme | Notes | Formules | Réponse | Méthode |',
    '| --- | --- | --- | --- | --- | --- |',
    ...lignes,
    '',
  ].join('\n'),
);
