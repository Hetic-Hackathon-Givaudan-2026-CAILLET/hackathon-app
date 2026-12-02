import { RECO_AXES, type RecoScores } from './types';
import { esc } from './util';

// Réglage par adjectifs (ADR 0012) : trois curseurs « un mot ↔ son contraire »,
// choisis parmi six d'après la demande. Le calcul garde ses 5 notes (ADR 0007) :
// chaque cran d'un curseur les décale. Au point de départ, elles ne bougent pas.
// Les correspondances entre mots et notes sont des CHOIX de l'équipe, à faire
// valider par un parfumeur.

export type CurseurId =
  'energie' | 'style' | 'bouquet' | 'matiere' | 'force' | 'epices';

type Definition = {
  id: CurseurId;
  gauche: string;
  droite: string;
  // Mots de la demande (sans accents) qui désignent chaque côté
  motsGauche: RegExp;
  motsDroite: RegExp;
  // Vers quel côté penchent les notes : négatif à gauche, positif à droite
  penche: (s: RecoScores) => number;
  // Effet d'un cran vers la droite ; vers la gauche, l'effet est inverse
  effet: Partial<RecoScores>;
};

const CURSEURS: Definition[] = [
  {
    id: 'energie',
    gauche: 'Pétillant',
    droite: 'Apaisant',
    motsGauche: /\b(petillant|dynami|energi|energique|vif|vive|tonique|festi)/,
    motsDroite: /\b(apais|calme|zen|relax|detente|serein)/,
    penche: (s) => 2 * (5 - s.intensite) - (s.fraicheur - 3),
    effet: { fraicheur: -0.8, intensite: -0.6 },
  },
  {
    id: 'style',
    gauche: 'Chaleureux',
    droite: 'Raffiné',
    motsGauche:
      /\b(chaleur|chaleureu|chaud|cosy|cocon|reconfort|accueillant|convivial)/,
    motsDroite: /\b(raffin|elegan|chic|sobre|luxe|sophisti|haut de gamme)/,
    penche: (s) => (s.boise + s.floral) / 2 - s.chaleur,
    effet: { chaleur: -0.8, floral: 0.3, boise: 0.3, intensite: -0.3 },
  },
  {
    id: 'bouquet',
    gauche: 'Floral',
    droite: 'Gourmand',
    motsGauche: /\b(floral|fleur|rose|jasmin|muguet|pivoine)/,
    motsDroite: /\b(gourmand|vanill|caramel|patisser|sucre|gateau|chocolat)/,
    penche: (s) => s.chaleur - s.floral,
    effet: { floral: -0.8, chaleur: 0.8 },
  },
  {
    id: 'matiere',
    gauche: 'Fruité',
    droite: 'Boisé',
    motsGauche: /\b(fruit|mangue|peche|fraise|myrtille|agrume)/,
    motsDroite: /\b(boise|boisee|bois\b|cedre|santal|vetiver|cuir|foret)/,
    penche: (s) => s.boise - (s.chaleur + s.fraicheur) / 2,
    effet: { boise: 1, fraicheur: -0.3, chaleur: -0.2 },
  },
  {
    id: 'force',
    gauche: 'Léger',
    droite: 'Intense',
    motsGauche: /\b(leger|discret|subtil|pas trop fort)/,
    motsDroite: /\b(intense|fort\b|forte\b|puissant|marquant|prononce)/,
    penche: (s) => 2 * (s.intensite - 5),
    effet: { intensite: 1 },
  },
  {
    id: 'epices',
    gauche: 'Doux',
    droite: 'Épicé',
    motsGauche: /\b(doux|douce|delicat)/,
    motsDroite: /\b(epice|cannelle|poivre|girofle|cardamome)/,
    penche: (s) => (s.chaleur + s.intensite) / 2 - 5,
    effet: { chaleur: 0.6, intensite: 0.5, floral: -0.4 },
  },
];

// Où se place la demande sur chacun des six axes, de 0 (mot de gauche) à 1 (mot
// de droite) : la même lecture que les curseurs, dans le même ordre que les
// axes des parfums (ADR 0013). Les notes de départ restent celles du modèle.
// `portee` : l'écart de `penche` qui amène la demande au bout de l'axe.
const PORTEE: Record<CurseurId, number> = {
  energie: 12,
  style: 12,
  bouquet: 10,
  matiere: 8,
  force: 10,
  epices: 6,
};

export const profil = (s: RecoScores): number[] =>
  CURSEURS.map((c) => borner(0.5 + c.penche(s) / (2 * PORTEE[c.id]), 0, 1));

const NOMBRE_AFFICHE = 3;

const definition = (id: CurseurId) => CURSEURS.find((c) => c.id === id)!;

// Positions de 0 (mot de gauche) à 10 (mot de droite)
export type Reglage = {
  // Notes lues dans la demande : le réglage s'applique par-dessus
  base: RecoScores;
  curseurs: { id: CurseurId; depart: number; valeur: number }[];
};

const borner = (v: number, min: number, max: number) =>
  Math.min(max, Math.max(min, v));

const sansAccents = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

// Les trois curseurs d'une nouvelle sélection : d'abord ceux dont la demande
// cite un mot, puis ceux vers lesquels les notes penchent le plus
export function creerReglage(base: RecoScores, demande: string): Reglage {
  const texte = sansAccents(demande);
  const curseurs = CURSEURS.map((c, ordre) => {
    // « Pas trop fort » ne demande pas une odeur forte
    const droite = c.motsDroite.test(texte.replace(/pas trop forte?/g, ''));
    const gauche = c.motsGauche.test(texte);
    const penche = c.penche(base);
    // Jamais en butée : il reste de la course des deux côtés
    let depart = borner(Math.round(5 + penche / 2), 2, 8);
    if (gauche && !droite) depart = Math.min(depart, 3);
    if (droite && !gauche) depart = Math.max(depart, 7);
    const poids = (gauche || droite ? 100 : 0) + Math.abs(penche);
    return { id: c.id, depart, valeur: depart, poids, ordre };
  })
    .sort((a, b) => b.poids - a.poids || a.ordre - b.ordre)
    .slice(0, NOMBRE_AFFICHE)
    // Toujours affichés dans le même ordre
    .sort((a, b) => a.ordre - b.ordre)
    .map(({ id, depart, valeur }) => ({ id, depart, valeur }));
  return { base: { ...base }, curseurs };
}

export const copierReglage = (r: Reglage): Reglage => ({
  base: { ...r.base },
  curseurs: r.curseurs.map((c) => ({ ...c })),
});

// Un réglage relu dans le navigateur peut dater d'une ancienne version
export const reglageValide = (r: Reglage | undefined): r is Reglage =>
  !!r?.base &&
  r.curseurs?.length === NOMBRE_AFFICHE &&
  r.curseurs.every((c) => CURSEURS.some((d) => d.id === c.id));

// Les 5 notes envoyées au calcul : entiers de 0 à 10
export function notes({ base, curseurs }: Reglage): RecoScores {
  const s = { ...base };
  for (const c of curseurs) {
    const crans = c.valeur - c.depart;
    for (const a of RECO_AXES) s[a] += crans * (definition(c.id).effet[a] ?? 0);
  }
  for (const a of RECO_AXES) s[a] = borner(Math.round(s[a]), 0, 10);
  return s;
}

// La piste se remplit du milieu vers le bouton : aucun des deux mots n'est
// « plus » que l'autre
const piste = (v: number) =>
  `--a:${Math.min(50, v * 10)}%;--b:${Math.max(50, v * 10)}%`;

function description({ gauche, droite }: Definition, v: number) {
  if (v === 5) return 'à mi-chemin';
  const mot = (v < 5 ? gauche : droite).toLowerCase();
  const ecart = Math.abs(v - 5);
  return `${ecart >= 4 ? 'très' : ecart >= 2 ? 'plutôt' : 'un peu'} ${mot}`;
}

export function curseursHTML({ curseurs }: Reglage) {
  return curseurs
    .map((c, i) => {
      const d = definition(c.id);
      return `<div class="duo" style="--i:${i}"><span class="mot g" aria-hidden="true">${d.gauche}</span><input type="range" min="0" max="10" step="1" value="${c.valeur}" data-curseur="${c.id}" aria-label="De ${esc(d.gauche.toLowerCase())} à ${esc(d.droite.toLowerCase())}" aria-valuetext="${esc(description(d, c.valeur))}" style="${piste(c.valeur)}"><span class="mot d" aria-hidden="true">${d.droite}</span></div>`;
    })
    .join('');
}

const finEffet = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

// Pendant le geste, le mot vers lequel va le curseur grossit, d'autant plus
// que le bouton s'en approche
export function animerMot(
  champ: HTMLInputElement,
  avant: number,
  apres: number,
) {
  const d = definition(champ.dataset.curseur as CurseurId);
  champ.setAttribute('style', piste(apres));
  champ.setAttribute('aria-valuetext', description(d, apres));
  const ligne = champ.closest<HTMLElement>('.duo');
  if (!ligne || apres === avant) return;
  clearTimeout(finEffet.get(ligne));
  const sens = apres > avant ? 'd' : 'g';
  ligne.dataset.sens = sens;
  ligne.style.setProperty(
    '--proche',
    String(sens === 'd' ? apres / 10 : 1 - apres / 10),
  );
  ligne.classList.add('actif');
}

// Geste terminé : le mot reprend sa taille, après un court instant pour que
// l'effet se voie aussi au clavier
export function relacherMots() {
  document.querySelectorAll<HTMLElement>('.duo.actif').forEach((ligne) => {
    clearTimeout(finEffet.get(ligne));
    finEffet.set(
      ligne,
      setTimeout(() => ligne.classList.remove('actif'), 700),
    );
  });
}
