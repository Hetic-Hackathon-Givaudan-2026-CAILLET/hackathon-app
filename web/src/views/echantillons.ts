import { catalog } from '../catalog';
import { questionDiffuseur } from '../estimation';
import { reco } from '../givaudan';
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
  const formules = reco.data?.formules ?? [];
  if (!formules.length) {
    return '<div class="card empty"><h2>Aucune sélection pour le moment</h2><button class="btn" data-act="newchat">Trouver une fragrance</button></div>';
  }
  return `<div class="card formcard"><h2>Recevoir mes échantillons</h2><p class="notice">Démonstration : rien n’est expédié. Saisissez uniquement des données fictives.</p>
      <fieldset class="kit-choix"><legend>Les touches à sentir</legend>${formules
        .map(
          (f) =>
            `<label><input type="checkbox" name="kit" value="${esc(f.produit_id)}" checked> <span>${esc(catalog.productsById[f.produit_id]?.name ?? f.nom)}</span><span class="hint">${Math.round(f.correspondance_pct)} %</span></label>`,
        )
        .join('')}<span class="err" id="e-k-items"></span></fieldset>
      ${champ('k-boutique', 'Nom de votre boutique', state.shop.nom, 'autocomplete="organization" placeholder="Ex. : Atelier Floc"')}
      ${champ('k-adresse', 'Adresse de livraison', state.shop.adresse ?? state.user?.adresse, 'autocomplete="street-address" placeholder="12, rue des Tilleuls, Lyon"')}
      ${champ('k-email', 'Adresse e-mail', state.user?.email, 'type="email" autocomplete="email" placeholder="camille@example.fr"')}
      <button class="btn block" data-act="kit">Recevoir mes échantillons</button></div>`;
}
