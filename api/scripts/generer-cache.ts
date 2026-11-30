// Enregistre les réponses du vrai modèle pour les demandes de démonstration
// (ADR 0009). Les demandes passent par l'API, comme depuis le site : les clés du
// cache sont donc exactement celles de la production.
// Utilisation : voir docs/adr/0009-cache-ia.md.
import { readFileSync, writeFileSync } from 'node:fs';

const API = process.env.API_URL ?? 'http://localhost:3000';

const fichier = (nom: string) => new URL(`../cache/${nom}`, import.meta.url);
const { demandes, ajustements, ajustables, salutations } = JSON.parse(
  readFileSync(fichier('demandes-demo.json'), 'utf8'),
) as Record<string, string[]>;

type Motif = { pattern: string | null; flags: string };
const catalogue = (await (await fetch(`${API}/api/catalog`)).json()) as {
  shopTypes: (Motif & { label: string })[];
  lexicon: (Motif & { tag: string })[];
  examples: { text: string }[];
};
const correspond = (m: Motif, texte: string) =>
  m.pattern !== null && new RegExp(m.pattern, m.flags).test(texte);

// Même analyse par mots-clés que le front (web/src/recommend.ts, derive)
const indice = (texte: string) => ({
  type: catalogue.shopTypes.find((t) => correspond(t, texte))?.label ?? null,
  ambiance: catalogue.lexicon
    .filter((l) => correspond(l, texte))
    .map((l) => l.tag),
});

async function envoyer(route: string, corps: object) {
  const reponse = await fetch(`${API}/api/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  });
  return { ok: reponse.ok, json: await reponse.json() };
}

const lignes: string[] = [];
const cellule = (texte: unknown) => String(texte ?? '—').replace(/[|\n]/g, ' ');

async function chat(message: string) {
  const { ok, json } = await envoyer('chat', {
    message,
    hint: indice(message),
  });
  return ok ? `${json.type ?? '—'} : ${json.reply ?? '—'}` : 'ÉCHEC';
}

async function reco(description: string) {
  const { ok, json } = await envoyer('recommandation', { description });
  if (!ok || json.methode_lecture !== 'llm') {
    return { notes: 'ÉCHEC (mots-clés)', formules: '—' };
  }
  return {
    notes: Object.values(json.scores_utilises).join(' / '),
    formules: json.formules.map((f: { nom: string }) => f.nom).join(', '),
  };
}

async function ligne(demande: string, reponseChat: string) {
  const { notes, formules } = await reco(demande);
  lignes.push(
    `| ${[demande, reponseChat, notes, formules].map(cellule).join(' | ')} |`,
  );
  console.log(`${lignes.length}. ${demande} → ${notes}`);
}

const exemples = catalogue.examples.map((e) => e.text);
for (const demande of new Set([...exemples, ...ajustables, ...demandes])) {
  await ligne(demande, await chat(demande));
}
for (const salutation of salutations) {
  await ligne(salutation, await chat(salutation));
}
// Un ajustement : le chat reçoit l'ajout seul, la recommandation reçoit
// « demande. ajout » (web/src/state.ts, recoDescription)
for (const ajout of ajustements) {
  const reponseChat = await chat(ajout);
  for (const base of ajustables) {
    await ligne(`${base}. ${ajout}`, reponseChat);
  }
}

writeFileSync(
  fichier('relecture.md'),
  [
    '# Réponses à relire',
    '',
    'Notes : chaleur / fraîcheur / floral / boisé / intensité (sur 10).',
    '',
    '| Demande | Réponse du chat | Notes | Formules recommandées |',
    '| --- | --- | --- | --- |',
    ...lignes,
    '',
  ].join('\n'),
);
