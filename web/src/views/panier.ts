import { catalog } from '../catalog';
import { photo, stepsHeader } from '../components';
import { dureeCouverte, estimationLigneHTML, FLACON_ML } from '../estimation';
import { echantillonRecu, jourReception, kitHTML } from '../givaudan';
import { euros, prixFlacon, prixFlaconHTML, SUR_DEMANDE } from '../prix';
import { state } from '../state';
import { esc } from '../util';

export function panier() {
  const ids = Object.keys(state.cart);
  if (!ids.length) {
    return `${stepsHeader('Panier')}<div class="card empty"><h2>Votre panier est vide</h2><button class="btn" data-act="go" data-to="selection">Retour à la sélection</button></div>`;
  }
  const unite = prixFlacon();
  const lines = ids
    .map((id) => {
      const p = catalog.productsById[id];
      const recu = echantillonRecu(id);
      const qte = state.cart[id];
      const prix = `<span class="line-prix">${prixFlaconHTML()}</span>`;
      const stepper = `<div class="qty" role="group" aria-label="Quantité de ${esc(p.name)}"><button type="button" data-act="qty" data-id="${id}" data-d="-1" aria-label="Retirer un flacon"${qte <= 1 ? ' disabled' : ''}>−</button><output aria-live="polite">${qte}</output><button type="button" data-act="qty" data-id="${id}" data-d="1" aria-label="Ajouter un flacon"${qte >= 99 ? ' disabled' : ''}>+</button></div>`;
      const sous =
        unite === null
          ? ''
          : `<b class="line-total" data-sous-total>Sous-total ${euros(unite * qte)}</b>`;
      return `<div class="card line">${photo(p)}<div><h3>${esc(p.name)}</h3><span class="ref">Réf. ${p.ref}</span><div class="line-achat">${prix}${stepper}<span class="line-qte">${qte} flacon${qte > 1 ? 's' : ''} · ${qte * FLACON_ML} ml</span>${sous}</div><p class="line-duree">${dureeCouverte(qte * FLACON_ML)}</p>${recu ? `<span class="recu">✓ Échantillon reçu le ${jourReception(recu)}</span>` : '<span class="hint">Pas encore senti : <button class="linkbtn" data-act="go" data-to="echantillons">recevoir l’échantillon</button></span>'}</div><button class="linkbtn rm" data-act="remove" data-id="${id}">Retirer</button><div class="est" data-est-ligne aria-live="polite">${estimationLigneHTML()}</div></div>`;
    })
    .join('');
  const total =
    unite === null
      ? SUR_DEMANDE
      : euros(ids.reduce((somme, id) => somme + unite * state.cart[id], 0));
  const kit = kitHTML();
  return `${stepsHeader('Panier')}<div class="lines">${lines}</div>${kit}<div class="card sum"><div class="row"><span>Total de la commande</span><b style="font-weight:500">${total}</b></div><p class="hint">Démonstration : prix simulés, aucun paiement ni livraison.</p><button class="btn" data-act="checkout">Commander</button></div>`;
}
