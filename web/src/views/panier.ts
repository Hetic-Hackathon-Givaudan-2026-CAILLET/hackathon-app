import { catalog } from '../catalog';
import { photo, stepsHeader } from '../components';
import { estimationLigneHTML } from '../estimation';
import { echantillonRecu, jourReception, kitHTML } from '../givaudan';
import { state } from '../state';
import { esc } from '../util';

export function panier() {
  const ids = Object.keys(state.cart);
  if (!ids.length) {
    return `${stepsHeader('Panier')}<div class="card empty"><h2>Votre panier est vide</h2><button class="btn" data-act="go" data-to="selection">Retour à la sélection</button></div>`;
  }
  const lines = ids
    .map((id) => {
      const p = catalog.productsById[id];
      const recu = echantillonRecu(id);
      return `<div class="card line">${photo(p)}<div><h3>${esc(p.name)}</h3><span class="ref">Réf. ${p.ref}</span>${recu ? `<span class="recu">✓ Échantillon reçu le ${jourReception(recu)}</span>` : '<span class="hint">Pas encore senti : <button class="linkbtn" data-act="go" data-to="echantillons">recevoir l’échantillon</button></span>'}</div><button class="linkbtn rm" data-act="remove" data-id="${id}">Retirer</button><div class="est" data-est-ligne aria-live="polite">${estimationLigneHTML()}</div></div>`;
    })
    .join('');
  const kit = kitHTML();
  return `${stepsHeader('Panier')}<div class="lines">${lines}</div>${kit}<div class="card sum"><div class="row"><span>Prix de la commande</span><b style="font-weight:500">Sur devis</b></div><p class="hint">Démonstration : aucun paiement ni livraison.</p><button class="btn" data-act="checkout">Commander</button></div>`;
}
