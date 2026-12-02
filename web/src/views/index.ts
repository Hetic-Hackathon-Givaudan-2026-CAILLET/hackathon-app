import { accueil } from './accueil';
import { apropos } from './apropos';
import { compte } from './compte';
import { diffuseurs } from './diffuseurs';
import { echantillons } from './echantillons';
import { paiement } from './paiement';
import { panier } from './panier';
import { selection } from './selection';
import { suivi } from './suivi';

export const VIEWS: Record<string, () => string> = {
  accueil,
  apropos,
  selection,
  panier,
  compte,
  paiement,
  suivi,
  echantillons,
  diffuseurs,
};
