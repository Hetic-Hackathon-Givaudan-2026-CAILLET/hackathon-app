// Enregistre les réponses du vrai modèle pour les demandes de démonstration
// (ADR 0009). Les demandes passent par l'API, dans le même ordre et avec les
// mêmes champs que depuis le site (web/src/actions.ts, envoyer) : les clés du
// cache sont donc exactement celles de la production.
// Utilisation : voir docs/adr/0009-cache-ia.md.
import { readFileSync, writeFileSync } from 'node:fs';

const API = process.env.API_URL ?? 'http://localhost:3000';

const fichier = (nom: string) => new URL(`../cache/${nom}`, import.meta.url);
// La même liste que celle que le site propose (GET /api/demo)
const { demandes, modifications, suites, questions, salutations } = JSON.parse(
  readFileSync(fichier('parcours-demo.json'), 'utf8'),
) as {
  demandes: string[];
  modifications: Record<string, string[]>;
  suites: string[];
  questions: string[];
  salutations: string[];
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

const selections = new Map<string, Selection>();
for (const demande of demandes) {
  const selection = await echange(demande);
  if (selection) selections.set(demande, selection);
}
for (const message of [...salutations, ...questions]) {
  await echange(message);
}
// Demande modifiée : le visiteur ajoute des mots à sa propre phrase, qui est
// relue en entier. Même assemblage que le site (web/src/origine.ts, completer).
for (const [base, ajouts] of Object.entries(modifications)) {
  for (const ajout of ajouts) {
    await echange(`${base.replace(/[.\s]+$/, '')}. ${ajout}`);
  }
}
// Questions sur une sélection : répondues par le calcul, une seule sélection
// suffit pour enregistrer la compréhension du message
for (const message of suites) {
  await echange(message, selections.get(demandes[0]));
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
