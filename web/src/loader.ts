import { esc } from './util';

// Attente « laboratoire » : une fiole verse trois liquides dans des éprouvettes.
// Décorative pour les lecteurs d'écran : le texte dit ce qui se passe.

// Les réponses pré-calculées sont presque instantanées : l'animation reste
// assez longtemps pour être vue
export const DUREE_ANIMATION = 1500;

// Gestes brefs (enregistrer un formulaire) : le temps de voir la fiole verser
export const DUREE_COURTE = 900;

export const patienter = (ms = DUREE_ANIMATION) =>
  new Promise<void>((fin) => setTimeout(fin, ms));

// Éprouvette graduée : le liquide monte pendant que la fiole verse
const tube = (x: number, n: number) =>
  `<g transform="translate(${x} 38)"><clipPath id="tube${n}"><path d="M0 0h16v34a8 8 0 0 1-16 0z"/></clipPath><g clip-path="url(#tube${n})"><rect class="liquide l${n}" x="0" y="0" width="16" height="42"/><circle class="bulle b${n}" cx="${n === 2 ? 10 : 6}" cy="38" r="1.6"/></g><path class="graduation" d="M11 12h5M13 18h3M11 24h5M13 30h3"/><path class="verre" d="M0 0h16v34a8 8 0 0 1-16 0zM-3 0h22"/></g>`;

const FIOLE = `<g class="fiole"><path class="contenu" d="M7 18h18l5 9H2z"/><path class="verre" d="M12 2h8M13 2v9L2 27a2 2 0 0 0 2 3h24a2 2 0 0 0 2-3L19 11V2"/></g>`;

// Filet de liquide qui tombe dans chaque éprouvette, puis la goutte
const jet = (x: number, n: number) =>
  `<path class="jet g${n}" d="M${x} 27v20"/><circle class="goutte g${n}" cx="${x}" cy="30" r="2.6"/>`;

// Portoir des trois éprouvettes
const PORTOIR =
  '<path class="portoir" d="M16 62h8M44 62h12M76 62h12M108 62h8M18 62v22M114 62v22M12 84h108"/>';

export function chargementHTML(texte: string, classe = '') {
  return `<div class="labo ${classe}" role="status"><svg viewBox="0 0 132 88" aria-hidden="true">${FIOLE}${jet(34, 1)}${jet(66, 2)}${jet(98, 3)}${tube(26, 1)}${tube(58, 2)}${tube(90, 3)}${PORTOIR}</svg><span>${esc(texte)}</span></div>`;
}

// Voile plein écran le temps d'un appel au serveur
export async function avecVoile<T>(
  texte: string,
  travail: Promise<T>,
  duree = DUREE_ANIMATION,
) {
  voile(texte);
  try {
    const [resultat] = await Promise.all([travail, patienter(duree)]);
    return resultat;
  } finally {
    voile(null);
  }
}

// Voile plein écran pendant l'analyse d'une demande saisie ou modifiée
export function voile(texte: string | null) {
  document.getElementById('voile')?.remove();
  if (texte === null) return;
  const v = document.createElement('div');
  v.id = 'voile';
  v.innerHTML = chargementHTML(texte);
  document.body.append(v);
}
