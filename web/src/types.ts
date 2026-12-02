// Formes échangées avec l'API (voir api/src/routes) et utilisées par le front
import type { Reglage } from './curseurs';

export type Axis = { id: number; left: string; right: string; name: string };

export type Product = {
  id: string;
  name: string;
  ref: string;
  desc: string;
  tags: string[];
  image: string | null;
  imageFocus: string;
  // Position sur chacun des six axes, de 0 (mot de gauche) à 1 (mot de droite)
  v: number[];
};

export type ShopType = {
  label: string;
  pattern: string | null;
  flags: string;
  axes: number[];
  vals: number[];
  isDefault: boolean;
};

export type LexiconEntry = {
  pattern: string;
  flags: string;
  adj: string;
  tag: string;
  axis: number;
  value: number;
};

export type Example = { key: string; title: string; text: string };

export type OrderStatus = {
  code: string;
  label: string;
  current: number;
  mode: 'ok' | 'late' | 'cancel';
  head: string;
  detail: string;
  tone: 'good' | 'bad' | null;
};

export type CatalogDTO = {
  axes: Axis[];
  products: Product[];
  shopTypes: ShopType[];
  lexicon: LexiconEntry[];
  examples: Example[];
  orderSteps: string[];
  orderStatuses: OrderStatus[];
};

export type OrderItem = { id: string; qty: number };
export type Order = {
  // Numéro affiché, par exemple 2026-1001
  id: string;
  // Code d'un OrderStatus
  step: string;
  demo: boolean;
  items: OrderItem[];
};

export type User = {
  prenom: string | null;
  nom: string | null;
  adresse: string | null;
  email: string | null;
  tel: string | null;
};

// Origine d'une réponse du modèle, donnée par l'API (ADR 0009). `date` : jour
// de génération des réponses pré-calculées
export type Origine = {
  source?: 'cache' | 'direct';
  modele?: string;
  date?: string;
};

// GET /api/demo : mode de l'IA et parcours de démonstration préparés
export type Demo = Origine & {
  demandes: string[];
  // Mots à ajouter à une demande préparée pour la modifier
  modifications: Record<string, string[]>;
  suites: string[];
  questions: string[];
};

// Assistant Givaudan (ADR 0010) : ce que le modèle a compris du message
export type Intention = 'demande' | 'ajustement' | 'question' | 'autre';

// Réponse de POST /api/assistant : la sélection calculée (demande ou
// ajustement), ou une réponse immédiate (message sans demande)
export type AssistantResult = {
  intention: Intention;
  comprehension: 'llm' | 'règles';
  horsCache: boolean;
  // Demande complète relue par le modèle, à renvoyer au message suivant
  demande: string | null;
  recommandation: RecoResult | null;
  reponse: string | null;
};

// Réponse de POST /api/assistant/reponse : la réponse rédigée
export type AssistantReponse = Origine & {
  reponse: string;
  methode: 'modèle' | 'calcul' | 'secours';
  horsCache: boolean;
};

// Informations de la boutique (adresse, surface…) : seules les clés
// renseignées sont présentes
export type Shop = Record<string, string | number>;

// Lecture de la demande : mots retenus et position des curseurs
export type Derived = {
  adjs: string[];
  tags: string[];
  axes: number[];
  sliders: number[];
  type: string | null;
};

// Recommandation Givaudan (POST /api/recommandation, ADR 0007) : 5 notes de 0 à 10
export const RECO_AXES = [
  'chaleur',
  'fraicheur',
  'floral',
  'boise',
  'intensite',
] as const;
export type RecoAxe = (typeof RECO_AXES)[number];
export type RecoScores = Record<RecoAxe, number>;

export type RecoFormule = {
  rang: number;
  id_formule: number;
  // Identifiant du produit à ajouter au panier
  produit_id: string;
  nom: string;
  application: string;
  correspondance_pct: number;
  profil: RecoScores;
  famille_dominante: string;
  familles_principales: string;
  part_givaudan_pct: number;
  ingredients_givaudan_principaux: string;
  alerte_catalogue: string | null;
  pourquoi: string;
};

export type RecoIngredient = {
  nom: string;
  famille: string;
  correspondance_pct: number;
  utilise_dans_une_formule_recommandee: boolean;
  prix_indicatif_eur_kg: number | null;
};

export type RecoResult = {
  scores_utilises: RecoScores;
  methode_lecture?: 'llm' | 'mots-clés';
  source?: 'cache' | 'direct';
  modele_langage?: string;
  date?: string;
  formules: RecoFormule[];
  ingredients: RecoIngredient[];
  modele: { version: string; poids_axes: RecoScores };
  note_prix: string;
};

// Kit d'échantillons à sentir (ADR 0011)
export type KitStatus = 'requested' | 'shipped' | 'received';
export type SampleKit = {
  // Numéro affiché, par exemple ECH-100
  id: string;
  status: KitStatus;
  boutique: string;
  adresse: string;
  email: string;
  createdAt: string;
  receivedAt: string | null;
  items: string[];
};
export type KitDemande = Pick<
  SampleKit,
  'boutique' | 'adresse' | 'email' | 'items'
>;

// Valeurs SIMULÉES de diffusion (GET /api/diffusion)
export type Diffusion = {
  surfaceParDiffuseur: number;
  mlParJourMin: number;
  mlParJourMax: number;
  joursParMois: number;
  prixLitre: number;
  simule: true;
};

// Une sélection affichée : la phrase et les formules calculées pour elle
export type Version = { desc: string; data: RecoResult; reglage?: Reglage };
