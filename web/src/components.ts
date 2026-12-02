import { catalog } from './catalog';
import { chargementHTML } from './loader';
import {
  completer,
  demandesDeDepart,
  exemplesProposes,
  horsDemoHTML,
  modificationsDisponibles,
  suitesDisponibles,
} from './origine';
import { state } from './state';
import type { Product, RecoScores } from './types';
import { esc } from './util';

// Image du produit : la photo de la fragrance, la même que sur sa carte. Sans
// photo, un visuel par défaut garde la mise en page.
export function photo(p: Product, cls = '') {
  return p.image
    ? `<div class="photo ${cls}"><img src="${esc(p.image)}" style="object-position:${esc(p.imageFocus ?? '50% 50%')}" alt="${esc(p.name)}"></div>`
    : `<div class="photo ph ${cls}"><span>${esc(p.tags[0] ?? p.name)}</span></div>`;
}

export function stepsHeader(active: string) {
  return `<div class="steps" aria-label="Étapes de commande">${[
    'Panier',
    'Compte',
    'Paiement',
  ]
    .map(
      (s) => `<span ${s === active ? 'aria-current="step"' : ''}>${s}</span>`,
    )
    .join('')}</div>`;
}

export function examplesHTML() {
  return `<div class="exs"><p>Essayer avec un exemple</p><div class="exgrid">${exemplesProposes(
    catalog.examples,
  )
    .map(
      ([x, i]) =>
        `<button class="ex" data-act="ex" data-i="${i}"><b>${x.title}</b><span class="s">${esc(x.text)}</span></button>`,
    )
    .join('')}</div></div>`;
}

function replyInner() {
  if (state.replyLoading) {
    return chargementHTML('L’assistant rédige sa réponse…', 'compact');
  }
  const reponse = state.reply
    ? `<p class="reply"><span class="sr">Assistant : </span>${esc(state.reply)}</p>`
    : '';
  if (!state.horsDemo) return reponse;
  const selection = document.body.dataset.view === 'selection';
  return (
    reponse + horsDemoHTML(selection ? suitesDisponibles() : demandesDeDepart())
  );
}

// Dernière réponse de l'assistant, annoncée aux lecteurs d'écran. Le conteneur
// est toujours présent : la réponse rédigée y arrive sans redessiner la page.
export function replyHTML() {
  return `<div id="assistant-reply" role="status" aria-live="polite">${replyInner()}</div>`;
}

export function updateReply() {
  const el = document.getElementById('assistant-reply');
  if (el) el.innerHTML = replyInner();
}

// Bouton « effacer » : repartir d'un champ vide sans supprimer à la main
export const boutonEffacer = () =>
  `<button type="button" class="icone" data-act="effacer" aria-label="Effacer le texte" title="Effacer le texte"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3"/><path d="M3 3.5v5h5"/></svg></button>`;

// Ce que le modèle a compris de la phrase, en mots, d'après ses cinq notes
export function compris(s: RecoScores) {
  const mots: string[] = [];
  const noter = (v: number, fort: string, leger: string) => {
    if (v >= 7) mots.push(fort);
    else if (v >= 4) mots.push(leger);
  };
  noter(s.chaleur, 'chaleureux', 'une pointe de chaleur');
  noter(s.fraicheur, 'frais', 'une pointe de fraîcheur');
  noter(s.floral, 'floral', 'une touche florale');
  noter(s.boise, 'boisé', 'une touche boisée');
  mots.push(
    s.intensite >= 7
      ? 'une présence marquée'
      : s.intensite <= 3
        ? 'une présence discrète'
        : 'une présence modérée',
  );
  return mots.join(', ');
}

// La phrase du visiteur, sous les cartes : une seule façon d'affiner, la modifier
function demandeInner() {
  const edition = state.brouillon !== null && !state.vueOrigine;
  const phrase = edition
    ? state.brouillon!
    : state.vueOrigine
      ? state.origine!.desc
      : state.desc;
  const lignes = Math.min(6, Math.max(2, Math.ceil(phrase.length / 90)));
  const actions = state.vueOrigine
    ? ''
    : edition
      ? `${boutonEffacer()}<button type="button" class="btn ghost" data-act="annuler">Annuler</button><button type="button" class="btn" data-act="find">Mettre à jour ma sélection</button>`
      : `${boutonEffacer()}<button type="button" class="btn" data-act="modifier">Modifier</button>`;
  const ajouts = edition
    ? modificationsDisponibles().filter(
        (a) => state.brouillon !== completer(state.desc, a),
      )
    : [];
  // Le titre reste seul à l'écran : le reste se déplie au survol ou au focus
  return `<div class="demande-tete"><span class="demande-titre"><label for="desc" class="lbl">Votre demande</label><svg class="demande-fleche" aria-hidden="true" viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1.5l5 5 5-5"/></svg></span><span class="hint demande-aide" aria-hidden="true">Survolez ou touchez pour modifier</span></div>
    <div class="demande-corps"><div class="demande-corps-int"><div class="prompt${edition ? '' : ' fige'}"><textarea id="desc" rows="${lignes}" placeholder="Décrivez votre boutique et l’ambiance recherchée"${edition ? '' : ' readonly'}>${esc(phrase)}</textarea>
      <div class="prompt-foot"><span class="hint">${edition ? 'Entrée pour envoyer · Maj + Entrée pour un retour à la ligne' : state.vueOrigine ? 'Votre première version, pour comparer' : ''}</span><span class="prompt-actions">${actions}</span></div></div>
    ${ajouts.length ? `<div class="chips suggestions"><span>Ajouter à votre phrase :</span>${ajouts.map((a) => `<button type="button" class="chip" data-act="completer" data-texte="${esc(a)}">+ ${esc(a)}</button>`).join('')}</div>` : ''}</div></div>`;
}

export function demandeHTML() {
  return `<section class="card demande"><div id="demande">${demandeInner()}</div></section>`;
}

export function updateDemande() {
  const el = document.getElementById('demande');
  if (el) el.innerHTML = demandeInner();
}
