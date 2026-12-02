// Photos des fragrances : les 18 images du catalogue fourni par l'équipe
// (web/public/images/products), avec le cadrage indiqué pour chacune. La même
// photo sert sur la carte de proposition, dans le panier et dans le suivi.

// Cadrage de chaque image (object-position), tel que donné dans le catalogue
const CADRAGE: Record<string, string> = {
  vanille: '35% 45%',
  caramel: '50% 28%',
  tonka: '50% 50%',
  figue: '45% 62%',
  cedre: '50% 55%',
  santal: '50% 30%',
  ambre: '50% 50%',
  benjoin: '80% 55%',
  musc: '50% 55%',
  oranger: '50% 50%',
  bergamote: '50% 58%',
  rose: '50% 40%',
  mandarine: '55% 62%',
  gingembre: '45% 55%',
  cannelle: '50% 50%',
  theVert: '40% 55%',
  menthe: '50% 45%',
  vetiver: '50% 50%',
};

// L'image dont la description du catalogue colle le mieux à chaque formule, par
// id de formule (db/init/006-givaudan-seed.sql). Pas de photo de mangue, de
// pêche ni de myrtille dans le catalogue : la mandarine (fruit juteux) et le
// caramel (gourmand) s'en approchent le plus.
const FORMULES: Record<number, string> = {
  1: 'caramel', // Blueberry muffin : fruité gourmand
  2: 'musc', // Fabric conditioner : « linge doux »
  3: 'mandarine', // Grenadine mandarin
  4: 'bergamote', // Key Lime cream : agrume vif et frais
  5: 'mandarine', // Mango peach : fruit rond, sucré, juteux
  6: 'benjoin', // Quince rum : baume tiède, sucré
  7: 'theVert', // Shampoo : floral, herbacé, très propre
  8: 'oranger', // Shower gel : fleurs blanches
  9: 'figue', // Vert de figue basilic
  10: 'rose', // Feminine FG : floral
  11: 'vanille', // Feminine FM : floral musqué, fleur blanche
  12: 'cedre', // Masculine : boisé
  13: 'vetiver', // AP Roll-on : boisé, herbacé
};

export type Image = { src: string; focus: string };

const image = (cle: string | undefined): Image | null =>
  cle ? { src: `/images/products/${cle}.jpg`, focus: CADRAGE[cle] } : null;

export const imageFormule = (id: number) => image(FORMULES[id]);

// Produit du panier : « formule-5 » est la formule 5
export const imageProduit = (produitId: string) =>
  imageFormule(Number(/^formule-(\d+)$/.exec(produitId)?.[1]));
