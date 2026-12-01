import type { Version } from './types';

// La dernière recherche est gardée dans ce navigateur : à la réception des
// échantillons, le visiteur reprend où il s'était arrêté.
const CLE = 'recherche';

export type Recherche = {
  desc: string;
  demande: string;
  origine: Version | null;
  actuelle: Version;
};

export function garderRecherche(r: Recherche) {
  try {
    localStorage.setItem(CLE, JSON.stringify(r));
  } catch {
    // Stockage bloqué : la recherche ne vivra que le temps de la page
  }
}

export function relireRecherche(): Recherche | null {
  try {
    const r = JSON.parse(localStorage.getItem(CLE) ?? 'null') as Recherche;
    return r?.actuelle?.data?.formules?.length ? r : null;
  } catch {
    return null;
  }
}

export function oublierRecherche() {
  try {
    localStorage.removeItem(CLE);
  } catch {
    // Rien à oublier
  }
}
