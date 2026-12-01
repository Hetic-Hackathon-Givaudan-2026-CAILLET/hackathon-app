import { pli } from './pli';
import { state } from './state';
import type { Origine } from './types';
import { esc } from './util';

// Ce que le visiteur voit est dit (ADR 0009) : source de chaque réponse, demande
// hors démonstration et phrases préparées. Tout vient de l'API.

const jour = (iso: string) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  });

export function libelleOrigine({ source, modele, date }: Origine) {
  if (source === 'direct') return `Générée en direct · modèle ${modele}`;
  return [
    'Réponse pré-calculée',
    `modèle ${modele}`,
    ...(date ? [jour(date)] : []),
  ].join(' · ');
}

export const info = (texte: string) =>
  `<p class="origine"><span aria-hidden="true">ⓘ</span> ${esc(texte)}</p>`;

export function puces(titre: string, textes: string[]) {
  return textes.length
    ? `<div class="chips suggestions"><span>${titre}</span>${textes.map((t) => `<button type="button" class="chip" data-act="suggestion" data-texte="${esc(t)}">${esc(t)}</button>`).join('')}</div>`
    : '';
}

// Questions préparées : elles valent pour toute sélection
export const suitesDisponibles = () => state.demo?.suites ?? [];

// Mots préparés à ajouter à la phrase pour la modifier
export const modificationsDisponibles = () =>
  state.demo?.modifications[state.desc] ?? [];

// La demande modifiée : même assemblage que le script qui remplit le cache
// (api/scripts/generer-cache.ts)
export const completer = (base: string, ajout: string) =>
  `${base.replace(/[.\s]+$/, '')}. ${ajout}`;

export const demandesDeDepart = () =>
  state.demo ? [...state.demo.demandes, ...state.demo.questions] : [];

// Trois propositions suffisent pour repartir
export function horsDemoHTML(textes: string[]) {
  return `<div class="horsdemo">${info('Cette demande ne fait pas partie de la démo. En production, l’IA y répondrait.')}${puces('Essayez :', textes.slice(0, 3))}</div>`;
}

// Toutes les phrases préparées, cliquables, près du champ de saisie
export function phrasesDemoHTML() {
  const textes = demandesDeDepart();
  return textes.length
    ? pli(
        'phrases',
        `Phrases de la démo (${textes.length})`,
        `<ul class="phrases suggestions">${textes.map((t) => `<li><button type="button" data-act="suggestion" data-texte="${esc(t)}">${esc(t)}</button></li>`).join('')}</ul>`,
      )
    : '';
}

export function bandeauTexte() {
  return state.demo?.source === 'cache'
    ? 'Version de démonstration : certaines réponses de l’IA sont pré-calculées. En production, elles seraient générées en direct.'
    : '';
}

// En mode cache, seuls les exemples préparés sont proposés : les autres
// mèneraient à une réponse hors démonstration. Renvoie chaque exemple avec son
// rang dans le catalogue.
export function exemplesProposes<T extends { text: string }>(exemples: T[]) {
  const prepares = state.demo?.demandes ?? [];
  return exemples
    .map((x, i) => [x, i] as const)
    .filter(
      ([x]) => state.demo?.source !== 'cache' || prepares.includes(x.text),
    );
}
