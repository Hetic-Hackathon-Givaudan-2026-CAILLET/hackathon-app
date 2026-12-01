import { demandeHTML } from '../components';
import { ingredientsHTML, recoHTML } from '../givaudan';
import { ensureDerived } from '../recommend';

// Curseurs du modèle Givaudan, formules recommandées (ADR 0007), puis la phrase
// du visiteur : c'est là qu'il affine. Seules les données de ai/data/raw sont
// affichées : aucune référence fictive.
export function selection() {
  ensureDerived();
  return `${recoHTML()}${demandeHTML()}${ingredientsHTML()}`;
}
