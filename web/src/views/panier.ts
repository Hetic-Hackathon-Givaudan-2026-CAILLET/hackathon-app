import { catalog } from '../catalog';
import { photo, stepsHeader } from '../components';
import {
  DUREES,
  estimationLigneHTML,
  MENTION_SIMULEE,
  questionDiffuseur,
} from '../estimation';
import { echantillonRecu, jourReception, kitHTML, reco } from '../givaudan';
import { state } from '../state';
import { esc } from '../util';

function criteres() {
  const { surface, mois } = state.estimation;
  return `<section class="card criteres"><h2>Estimer mes quantités</h2><div class="criteres-champs">
      <div class="field"><label for="est-surface">Surface de la boutique (m²)</label><input id="est-surface" class="input court" type="number" min="1" step="any" inputmode="decimal" placeholder="20" value="${esc(surface || state.shop.surface)}" data-est="surface"></div>
      <div class="field"><label for="est-mois">Durée souhaitée</label><select id="est-mois" class="input court" data-est="mois">${DUREES.map((d) => `<option value="${d}"${d === mois ? ' selected' : ''}>${d} mois</option>`).join('')}</select></div>
      ${questionDiffuseur()}</div><p class="hint">${MENTION_SIMULEE}</p></section>`;
}

export function panier() {
  const ids = Object.keys(state.cart);
  if (!ids.length) {
    return `${stepsHeader('Panier')}<div class="card empty"><h2>Votre panier est vide</h2><button class="btn" data-act="go" data-to="selection">Retour à la sélection</button></div>`;
  }
  const lines = ids
    .map((id) => {
      const p = catalog.productsById[id];
      const recu = echantillonRecu(id);
      return `<div class="card line">${photo(p)}<div><h3>${esc(p.name)}</h3><span class="ref">Formule Givaudan ${p.ref}</span>${recu ? `<span class="recu">✓ Échantillon reçu le ${jourReception(recu)}</span>` : '<span class="hint">Pas encore senti : <button class="linkbtn" data-act="go" data-to="echantillons">recevoir l’échantillon</button></span>'}</div><button class="linkbtn rm" data-act="remove" data-id="${id}">Retirer</button><div class="est" data-est-ligne aria-live="polite">${estimationLigneHTML()}</div></div>`;
    })
    .join('');
  const kit = reco.data?.formules.length ? kitHTML(reco.data) : '';
  return `${stepsHeader('Panier')}${criteres()}<div class="lines">${lines}</div>${kit}<div class="card sum"><div class="row"><span>Prix de la commande</span><b style="font-weight:500">Sur devis</b></div><p class="hint">Démonstration : aucun paiement ni livraison.</p><button class="btn" data-act="checkout">Commander</button></div>`;
}
