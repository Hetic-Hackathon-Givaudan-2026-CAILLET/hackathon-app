import { catalog } from '../catalog';
import { questionDiffuseur } from '../estimation';
import { state } from '../state';
import { esc } from '../util';

const champ = (
  id: string,
  libelle: string,
  valeur: unknown,
  attributs: string,
) =>
  `<div class="field"><label for="${id}">${libelle}</label><input id="${id}" class="input" ${attributs} value="${esc(valeur)}"><span class="err" id="e-${id}"></span></div>`;

// Kit d'échantillons : seuls le nom de la boutique, une adresse et un courriel
export function echantillons() {
  if (state.kitConfirme) {
    return `<div class="card formcard confirme-kit"><div class="tick" aria-hidden="true">✓</div><h2>Votre kit est demandé</h2><p class="muted">Kit n° ${esc(state.kitConfirme)}. Démonstration : rien n’est réellement expédié.</p>
      <hr><p class="muted">Dernière question, pour préparer la suite :</p>${questionDiffuseur()}
      <div class="rangee"><button class="btn" data-act="go" data-to="suivi">Suivre mes échantillons</button><button class="btn ghost" data-act="go" data-to="selection">Retour à la sélection</button></div></div>`;
  }
  // Uniquement les fragrances choisies : celles du panier
  const choisies = Object.keys(state.cart)
    .map((id) => catalog.productsById[id])
    .filter(Boolean);
  if (!choisies.length) {
    return '<div class="card empty"><h2>Aucune fragrance choisie</h2><p class="muted">Ajoutez d’abord une fragrance au panier pour recevoir son échantillon.</p><button class="btn" data-act="go" data-to="selection">Retour à la sélection</button></div>';
  }
  return `<div class="card formcard"><h2>Recevoir mes échantillons</h2><p class="notice">Démonstration : rien n’est expédié. Saisissez uniquement des données fictives.</p>
      <fieldset class="kit-choix"><legend>${choisies.length > 1 ? 'Les fragrances à sentir' : 'La fragrance à sentir'}</legend>${choisies
        .map(
          (p) =>
            `<label><input type="checkbox" name="kit" value="${esc(p.id)}" checked> <span>${esc(p.name)}</span><span class="hint">${esc(p.ref)}</span></label>`,
        )
        .join('')}<span class="err" id="e-k-items"></span></fieldset>
      ${champ('k-boutique', 'Nom de votre boutique', state.shop.nom, 'autocomplete="organization" placeholder="Ex. : Atelier Floc"')}
      ${champ('k-adresse', 'Adresse de livraison', state.shop.adresse ?? state.user?.adresse, 'autocomplete="street-address" placeholder="12, rue des Tilleuls, Lyon"')}
      ${champ('k-email', 'Adresse e-mail', state.user?.email, 'type="email" autocomplete="email" placeholder="camille@example.fr"')}
      <button class="btn block" data-act="kit">Recevoir mes échantillons</button></div>`;
}
