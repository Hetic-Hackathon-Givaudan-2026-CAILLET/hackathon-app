import { demandeHTML } from '../components';
import { recoHTML } from '../givaudan';
import { ensureDerived } from '../recommend';

// Curseurs de réglage, parfums proposés (ADR 0013), puis la phrase
// du visiteur : c'est là qu'il affine. Seules les données de ai/data/raw sont
// affichées : aucune référence fictive.
export function selection() {
  ensureDerived();
  return `${recoHTML()}${demandeHTML()}`;
}
