import { catalog } from './catalog';
import { resetReco } from './givaudan';
import type { Demo, Derived, Order, Shop, User } from './types';

export const state = {
  desc: '',
  extra: '',
  // Demande complète relue par le modèle (demande puis ajustements, ADR 0010)
  demande: '',
  // Dernière réponse de l'assistant, et réponse en cours de rédaction
  reply: null as string | null,
  replyLoading: false,
  // Origine affichée sous la réponse, et demande absente de la démonstration
  replyOrigine: '',
  horsDemo: false,
  demo: null as Demo | null,
  axes: [] as number[],
  sliders: [] as number[],
  derived: null as Derived | null,
  cart: {} as Record<string, number>,
  user: null as User | null,
  auth: 'signup' as 'signup' | 'login',
  // Numéro de la commande qu'on vient de confirmer
  confirm: null as string | null,
  prev: null as string | null,
  shop: {} as Shop,
  orders: [] as Order[],
};

// Nouvelle conversation : on repart du profil par défaut
export function resetSearch() {
  state.desc = '';
  state.extra = '';
  state.demande = '';
  state.reply = null;
  state.replyLoading = false;
  state.replyOrigine = '';
  state.horsDemo = false;
  state.derived = null;
  state.axes = catalog.defaultProfile.axes.slice();
  state.sliders = catalog.defaultProfile.vals.slice();
  state.confirm = null;
  resetReco();
}

// Texte lu par le modèle Givaudan : la demande en cours (ajustements compris)
export const recoDescription = () => state.demande || state.desc;
