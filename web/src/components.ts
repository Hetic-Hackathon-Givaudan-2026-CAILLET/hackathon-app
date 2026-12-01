import { catalog } from './catalog';
import {
  demandesDeDepart,
  exemplesProposes,
  horsDemoHTML,
  info,
  suitesDisponibles,
} from './origine';
import { state } from './state';
import type { Product } from './types';
import { esc } from './util';

export function photo(p: Product, cls = '') {
  return p.image
    ? `<div class="photo ${cls}"><img src="${p.image}" alt="${esc(p.name)}"></div>`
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
    return `<p class="reply pending"><span class="sr">Assistant : </span>L’assistant rédige sa réponse…</p>`;
  }
  const reponse = state.reply
    ? `<p class="reply"><span class="sr">Assistant : </span>${esc(state.reply)}</p>${state.replyOrigine ? info(state.replyOrigine) : ''}`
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
