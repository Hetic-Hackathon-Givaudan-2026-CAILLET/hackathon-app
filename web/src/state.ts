import { catalog } from './catalog';
import { resetReco } from './givaudan';
import { oublierRecherche } from './memoire';
import type {
  Demo,
  Derived,
  Diffusion,
  Order,
  SampleKit,
  Shop,
  User,
  Version,
} from './types';

export const state = {
  desc: '',
  // Demande complète relue par le modèle (ADR 0010)
  demande: '',
  // Dernière réponse de l'assistant, et réponse en cours de rédaction
  reply: null as string | null,
  replyLoading: false,
  // Origine affichée sous la réponse, et demande absente de la démonstration
  replyOrigine: '',
  horsDemo: false,
  demo: null as Demo | null,
  // La phrase se modifie sous les cartes : texte en cours de frappe, ou null
  brouillon: null as string | null,
  // Première version de la demande et version actuelle, à comparer
  origine: null as Version | null,
  actuelle: null as Version | null,
  vueOrigine: false,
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
  kits: [] as SampleKit[],
  diffusion: null as Diffusion | null,
  // Numéro du kit qu'on vient de demander
  kitConfirme: null as string | null,
  // Réponses qui servent à estimer les quantités. Texte vide : pas de réponse
  estimation: {
    surface: '',
    mois: 3,
    equipe: '' as '' | 'oui' | 'non',
    nombre: '1',
  },
};

// Nouvelle recherche : on repart du profil par défaut
export function resetSearch() {
  state.desc = '';
  state.demande = '';
  state.reply = null;
  state.replyLoading = false;
  state.replyOrigine = '';
  state.horsDemo = false;
  state.brouillon = null;
  state.origine = null;
  state.actuelle = null;
  state.vueOrigine = false;
  state.derived = null;
  state.axes = catalog.defaultProfile.axes.slice();
  state.sliders = catalog.defaultProfile.vals.slice();
  state.confirm = null;
  state.kitConfirme = null;
  resetReco();
  oublierRecherche();
}

// Texte lu par le modèle Givaudan : la demande en cours
export const recoDescription = () => state.demande || state.desc;
