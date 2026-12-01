import { esc } from './util';

// Attente « laboratoire » : une fiole verse trois liquides dans des éprouvettes.
// Décorative pour les lecteurs d'écran : le texte dit ce qui se passe.

// Les réponses pré-calculées sont presque instantanées : l'animation reste
// assez longtemps pour être vue
export const DUREE_ANIMATION = 1500;

export const patienter = (ms = DUREE_ANIMATION) =>
  new Promise<void>((fin) => setTimeout(fin, ms));

const tube = (x: number, n: number) =>
  `<g transform="translate(${x} 38)"><clipPath id="tube${n}"><path d="M0 0h16v34a8 8 0 0 1-16 0z"/></clipPath><g clip-path="url(#tube${n})"><rect class="liquide l${n}" x="0" y="0" width="16" height="42"/></g><path class="verre" d="M0 0h16v34a8 8 0 0 1-16 0zM-3 0h22"/></g>`;

const FIOLE = `<g class="fiole"><path class="contenu" d="M7 18h18l5 9H2z"/><path class="verre" d="M12 2h8M13 2v9L2 27a2 2 0 0 0 2 3h24a2 2 0 0 0 2-3L19 11V2"/></g>`;

export function chargementHTML(texte: string, classe = '') {
  return `<div class="labo ${classe}" role="status"><svg viewBox="0 0 132 84" aria-hidden="true">${FIOLE}<circle class="goutte g1" cx="34" cy="30" r="3"/><circle class="goutte g2" cx="66" cy="30" r="3"/><circle class="goutte g3" cx="98" cy="30" r="3"/>${tube(26, 1)}${tube(58, 2)}${tube(90, 3)}</svg><span>${esc(texte)}</span></div>`;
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
