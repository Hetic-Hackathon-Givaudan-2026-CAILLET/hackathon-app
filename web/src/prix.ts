import { FLACON_ML } from './estimation';
import { state } from './state';

// Prix des fragrances (US-55). Valeurs SIMULÉES, comme le reste du calcul : un
// flacon coûte sa contenance au prix du litre de la base (ADR 0011). Un même
// parfum a donc le même prix sur sa carte et dans le panier.

// Format français : virgule pour les décimales, espace avant « € »
export const euros = (n: number) =>
  n.toLocaleString('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
  });

export const SUR_DEMANDE = 'Prix sur demande';

// Prix d'un flacon, ou null quand il n'est pas connu
export function prixFlacon(): number | null {
  const d = state.diffusion;
  return d && d.prixLitre > 0 ? (d.prixLitre * FLACON_ML) / 1000 : null;
}

// Près du nom, sur la carte : le prix d'un flacon et sa contenance
export function prixFlaconHTML() {
  const p = prixFlacon();
  return p === null ? SUR_DEMANDE : `${euros(p)} / flacon ${FLACON_ML} ml`;
}

// Sur la carte, à droite du bouton : montant, puis « / flacon 100 ml » qui passe
// dessous quand la place manque
export function prixCarteFlaconHTML() {
  const p = prixFlacon();
  return p === null
    ? `<b>${SUR_DEMANDE}</b>`
    : `<b>${euros(p)}</b> <span>/ flacon ${FLACON_ML} ml</span>`;
}
