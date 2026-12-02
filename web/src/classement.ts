import { catalog } from './catalog';
import { profil } from './curseurs';
import type { Product, RecoScores } from './types';

// Les parfums du catalogue les plus proches de la demande (ADR 0013). Le modèle
// de langage note la demande sur 5 notes ; chaque parfum est placé sur six axes
// (pétillant/apaisant, chaleureux/raffiné, floral/gourmand, frais/boisé,
// léger/intense, doux/épicé). On traduit les notes en position sur ces six axes,
// comme le font les curseurs, puis on garde les parfums à l'écart moyen le plus
// faible. Calcul pur : mêmes notes, même sélection.

export type Proposition = {
  rang: number;
  produit: Product;
  correspondance_pct: number;
};

export const NOMBRE_PROPOSITIONS = 3;

export function classer(
  scores: RecoScores,
  produits: Product[] = catalog.products,
  nombre = NOMBRE_PROPOSITIONS,
): Proposition[] {
  const cible = profil(scores);
  return produits
    .filter((p) => p.v?.length === cible.length)
    .map((produit) => ({
      produit,
      ecart:
        cible.reduce((somme, c, k) => somme + Math.abs(produit.v[k] - c), 0) /
        cible.length,
    }))
    .sort(
      (a, b) => a.ecart - b.ecart || a.produit.ref.localeCompare(b.produit.ref),
    )
    .slice(0, nombre)
    .map(({ produit, ecart }, i) => ({
      rang: i + 1,
      produit,
      correspondance_pct: Math.round(100 * (1 - ecart)),
    }));
}
