import { api, ApiError } from './api';
import { catalog } from './catalog';
import { updateDemande, updateReply } from './components';
import {
  animerMot,
  copierReglage,
  creerReglage,
  curseursHTML,
  type CurseurId,
  notes,
  type Reglage,
  reglageValide,
  relacherMots,
} from './curseurs';
import { chargementHTML, patienter } from './loader';
import { garderRecherche } from './memoire';
import { info, libelleOrigine } from './origine';
import { pli } from './pli';
import { state } from './state';
import {
  RECO_AXES,
  type RecoAxe,
  type RecoFormule,
  type RecoResult,
  type RecoScores,
} from './types';
import { esc } from './util';

// Recommandation de formules Givaudan (ADR 0007). Le modèle de langage note la
// demande sur 5 axes ; l'API classe les formules et ingrédients par distance.
// La section se met à jour seule, sans redessiner la page.

// Les 5 notes du calcul, détaillées pour chaque formule
const NOMS: Record<RecoAxe, string> = {
  chaleur: 'Chaleur',
  fraicheur: 'Fraîcheur',
  floral: 'Floral',
  boise: 'Boisé',
  intensite: 'Intensité',
};

type RecoState = {
  status: 'idle' | 'loading' | 'ok' | 'error';
  // Texte analysé : une nouvelle demande relance la lecture
  description: string;
  data: RecoResult | null;
  scores: RecoScores | null;
  // Les trois curseurs affichés et leur position
  reglage: Reglage | null;
  methode: RecoResult['methode_lecture'] | null;
  error: string | null;
};

export const reco: RecoState = {
  status: 'idle',
  description: '',
  data: null,
  scores: null,
  reglage: null,
  methode: null,
  error: null,
};

// Photos d'ambiance : elles évoquent une note ou un ingrédient de la formule, ce
// ne sont pas des photos des produits. Par id de formule
// (db/init/006-givaudan-seed.sql).
const PHOTOS: Record<number, string> = {
  1: 'caramel', // Blueberry muffin : gourmand
  2: 'musc', // Fabric conditioner : linge doux, musc
  3: 'mandarine', // Grenadine mandarin
  4: 'bergamote', // Key Lime cream : agrumes
  5: 'mandarine', // Mango peach : fruit juteux (pas de photo de mangue)
  6: 'benjoin', // Quince rum : floral et chaleureux
  7: 'theVert', // Shampoo : floral et herbes
  8: 'oranger', // Shower gel : fleurs blanches
  9: 'figue', // Vert de figue basilic
  10: 'rose', // Feminine FG : floral
  11: 'vanille', // Feminine FM : floral musqué, fleurs blanches
  12: 'cedre', // Masculine : boisé
  13: 'vetiver', // AP Roll-on : boisé et frais
};
// Description courte de chaque fragrance (1 à 2 lignes sur la carte), écrite
// d'après le nom et les familles de la formule
const DESCRIPTIONS: Record<number, string> = {
  1: 'Myrtille gourmande, comme un muffin sorti du four.',
  2: 'Floral doux et propre, comme du linge frais.',
  3: 'Mandarine acidulée et grenadine, vive et sucrée.',
  4: 'Citron vert frais et crémeux, très pétillant.',
  5: 'Mangue et pêche juteuses, fruitées et douces.',
  6: 'Coing floral et chaleureux, une pointe de rhum.',
  7: 'Floral et herbacé, une fraîcheur propre et vive.',
  8: 'Fleurs blanches et musc, doux et enveloppant.',
  9: 'Figue verte et basilic, floral frais et naturel.',
  10: 'Cologne florale et musquée, féminine et élégante.',
  11: 'Floral musqué aux notes boisées, rond et féminin.',
  12: 'Bois profonds et intenses, une signature masculine.',
  13: 'Fraîcheur boisée et florale, légère et propre.',
};

// Image commune pour les formules sans photo adaptée
const SAMPLE_IMAGE = '/images/sample.svg';

const photo = (id: number) =>
  PHOTOS[id] ? `/images/products/${PHOTOS[id]}.jpg` : SAMPLE_IMAGE;

// Cartes révélées, par id de formule. Une carte révélée ne se retourne plus ;
// elles ne repassent de dos que pour une nouvelle sélection ou pendant le réglage
// des curseurs. L'état survit aux redessins de la page.
const revelees = new Set<number>();
// Le survol ne révèle qu'une fois l'apparition vue : le curseur de la souris est
// souvent déjà à l'endroit où les cartes arrivent
let survolPermisA = 0;
// Curseurs en cours de réglage : les cartes restent de dos
let enReglage = false;
// Curseur relâché, nouvel assemblage en cours de calcul
let relache = false;
// Entrée en scène d'une nouvelle sélection : les cartes arrivent de dos et
// scintillent, puis les curseurs montent. Jouée une fois, pas aux redessins
const DUREE_ENTREE = 3000;
let finEntree = 0;
const classeEntree = () => (Date.now() < finEntree ? ' entree' : '');

function poser(card: HTMLElement, revelee: boolean) {
  card.classList.toggle('is-revealed', revelee);
  card.querySelector('.face-dos')?.toggleAttribute('inert', revelee);
  card.querySelector('.face-recto')?.toggleAttribute('inert', !revelee);
}

// Les curseurs se créent leur place au-dessus des cartes une fois les trois
// cartes retournées. Durées en phase avec styles.css (retournement et décalage).
let curseursOuverts = false;
let minuteurCurseurs: ReturnType<typeof setTimeout> | undefined;
const DUREE_RETOURNEMENT = 900;
const DECALAGE_CARTES = 450;

function ouvrirCurseurs() {
  curseursOuverts = true;
  document.querySelector('.reco-panneau')?.classList.add('ouvert');
}

// Une carte qui se révèle entraîne les autres : elles se retournent une par
// une, de la gauche vers la droite
function reveler() {
  const cartes = [...document.querySelectorAll<HTMLElement>('.flipcard')];
  cartes.forEach((card) => {
    revelees.add(Number(card.dataset.id));
    poser(card, true);
  });
  if (!curseursOuverts && cartes.length) {
    clearTimeout(minuteurCurseurs);
    minuteurCurseurs = setTimeout(
      ouvrirCurseurs,
      (cartes.length - 1) * DECALAGE_CARTES + DUREE_RETOURNEMENT + 100,
    );
  }
}

// Clic, toucher ou clavier sur le dos d'une carte
export function revealCard(card: HTMLElement) {
  if (enReglage) return;
  const auClavier = card.contains(document.activeElement);
  reveler();
  // Le focus suit la face visible
  if (auClavier) {
    card.querySelector<HTMLElement>('.face-recto [data-act]')?.focus();
  }
}

export function survolCarte() {
  if (!enReglage && Date.now() >= survolPermisA) {
    reveler();
  }
}

// Cartes de dos : elles apparaissent puis scintillent chacune à leur tour
function retournerTout() {
  revelees.clear();
  curseursOuverts = false;
  clearTimeout(minuteurCurseurs);
  survolPermisA = Date.now() + 900;
}

// Seule la dernière requête lancée a le droit de mettre à jour l'affichage
let ticket = 0;

// Change à chaque nouvelle sélection affichée (assistant ou curseurs) : une
// réponse rédigée pour une ancienne sélection n'est pas affichée (ADR 0010)
let version = 0;
export const versionSelection = () => version;

export const MESSAGE_CURSEURS =
  'Sélection recalculée avec vos curseurs. Posez-moi une question si vous voulez que je la commente.';

// La sélection affichée devient la version actuelle, gardée dans ce navigateur.
// La première reste disponible pour comparer.
export function noterVersion(desc: string, data: RecoResult) {
  const v = {
    desc,
    data,
    ...(reco.reglage && { reglage: copierReglage(reco.reglage) }),
  };
  state.origine ??= v;
  state.actuelle = v;
  state.vueOrigine = false;
  garderRecherche({
    desc: state.desc,
    demande: state.demande,
    origine: state.origine,
    actuelle: v,
  });
}

// Sélection déjà calculée (assistant, version comparée, recherche reprise) :
// affichée telle quelle, sans relire la demande. `revelee` : déjà vue.
// `reglage` : les curseurs tels qu'ils étaient pour cette sélection
export function setReco(
  data: RecoResult,
  description: string,
  revelee = false,
  reglage?: Reglage,
) {
  ticket++;
  version++;
  enReglage = false;
  retournerTout();
  if (revelee) {
    data.formules.forEach((f) => revelees.add(f.id_formule));
    curseursOuverts = true;
  }
  finEntree = revelee ? 0 : Date.now() + DUREE_ENTREE;
  Object.assign(reco, {
    status: 'ok',
    description,
    data,
    scores: { ...data.scores_utilises },
    reglage: reglageValide(reglage)
      ? copierReglage(reglage)
      : creerReglage(data.scores_utilises, description),
    methode: data.methode_lecture ?? null,
    error: null,
  });
  refresh();
}

export function resetReco() {
  ticket++;
  enReglage = false;
  revelees.clear();
  curseursOuverts = false;
  clearTimeout(minuteurCurseurs);
  Object.assign(reco, {
    status: 'idle',
    description: '',
    data: null,
    scores: null,
    reglage: null,
    methode: null,
    error: null,
  });
}

function refresh() {
  const el = document.getElementById('reco');
  if (el) el.innerHTML = recoInnerHTML();
  const bas = document.getElementById('reco-ingredients');
  if (bas) bas.innerHTML = ingredientsInnerHTML();
  updateDemande();
}

export async function loadReco(description: string) {
  const t = ++ticket;
  reco.status = 'loading';
  reco.description = description;
  reco.error = null;
  enReglage = false;
  retournerTout();
  refresh();
  try {
    const [data] = await Promise.all([
      api.recommandation(description),
      patienter(),
    ]);
    if (t !== ticket) return;
    version++;
    survolPermisA = Date.now() + 900;
    finEntree = Date.now() + DUREE_ENTREE;
    Object.assign(reco, {
      status: 'ok',
      data,
      scores: { ...data.scores_utilises },
      reglage: creerReglage(data.scores_utilises, description),
      methode: data.methode_lecture ?? null,
    });
    noterVersion(state.desc, data);
  } catch (e) {
    if (t !== ticket) return;
    reco.status = 'error';
    reco.error =
      e instanceof ApiError ? e.message : 'Recommandation indisponible.';
  }
  refresh();
}

// Lance la lecture si la demande affichée n'a pas encore été analysée
export function ensureReco(description: string) {
  if (description && reco.description !== description) {
    void loadReco(description);
  }
}

// Pendant que le curseur bouge, les cartes se retournent
export function moveRecoSlider(champ: HTMLInputElement) {
  const curseur = reco.reglage?.curseurs.find(
    (c) => c.id === (champ.dataset.curseur as CurseurId),
  );
  if (!reco.reglage || !curseur) return;
  const valeur = Number(champ.value);
  animerMot(champ, curseur.valeur, valeur);
  curseur.valeur = valeur;
  reco.scores = notes(reco.reglage);
  // Un recalcul en cours est périmé
  ticket++;
  relache = false;
  finEntree = 0;
  if (enReglage) return;
  enReglage = true;
  revelees.clear();
  document
    .querySelectorAll<HTMLElement>('.flipcard')
    .forEach((c) => poser(c, false));
}

// Curseur relâché : recalcul sans modèle de langage, puis les cartes se
// dévoilent d'elles-mêmes, chacune à leur tour. Appelée à la fois à la fin du
// geste et au changement de valeur : un seul recalcul part
export async function releaseRecoSlider() {
  if (!enReglage || relache || !reco.scores) return;
  relache = true;
  relacherMots();
  const t = ++ticket;
  const scores = { ...reco.scores };
  let data: RecoResult | null = null;
  try {
    [data] = await Promise.all([
      api.recommandationCurseurs(scores),
      patienter(900),
    ]);
  } catch (e) {
    console.warn('Recommandation indisponible :', e);
  }
  if (t !== ticket) return;
  enReglage = false;
  relache = false;
  if (data) {
    version++;
    reco.data = data;
    reco.status = 'ok';
    reco.methode = null;
    noterVersion(state.desc, data);
    majResultats(data);
    // La réponse de l'assistant parlait de l'ancienne sélection
    if (state.reply || state.replyLoading) {
      state.reply = MESSAGE_CURSEURS;
      state.replyOrigine = '';
      state.horsDemo = false;
      state.replyLoading = false;
      updateReply();
    }
    updateDemande();
  }
  setTimeout(() => {
    if (!enReglage) reveler();
  }, 500);
}

// Seules les cartes et le kit changent : les curseurs gardent le focus
function majResultats(data: RecoResult) {
  const cartes = document.getElementById('reco-results');
  if (cartes) cartes.innerHTML = cartesHTML(data);
  const origine = document.getElementById('reco-origine');
  if (origine) origine.innerHTML = info(lecture());
  const bas = document.getElementById('reco-ingredients');
  if (bas) bas.innerHTML = ingredientsInnerHTML();
}

// --- Gabarits ---------------------------------------------------------------

function profilHTML(f: RecoFormule) {
  return `<dl class="reco-profil">${RECO_AXES.map(
    (a) =>
      `<div><dt>${NOMS[a]}</dt><dd><span class="bar" style="--v:${f.profil[a] * 10}%"></span><span class="n">${f.profil[a]}</span></dd></div>`,
  ).join('')}</dl>`;
}

const matchLabel = (pct: number) =>
  pct >= 80
    ? 'Correspondance forte'
    : pct >= 70
      ? 'Correspondance bonne'
      : 'Correspondance possible';

export const jourReception = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
  });

// Échantillon de ce parfum reçu : date de réception, sinon null
export function echantillonRecu(produitId: string) {
  return (
    state.kits.find(
      (k) => k.status === 'received' && k.items.includes(produitId),
    )?.receivedAt ?? null
  );
}

const nomFormule = (f: RecoFormule) =>
  catalog.productsById[f.produit_id]?.name ?? f.nom;

function commanderHTML(f: RecoFormule, recu: boolean) {
  if (!catalog.productsById[f.produit_id]) return '';
  const id = esc(f.produit_id);
  // Tant que l'échantillon n'est pas reçu, c'est lui qui est mis en avant
  return `<button class="btn ${recu ? '' : 'ghost '}small" data-act="add" data-id="${id}">Ajouter au panier</button>`;
}

function formuleHTML(f: RecoFormule, i: number) {
  const nom = esc(nomFormule(f));
  const desc = esc(
    DESCRIPTIONS[f.id_formule] ??
      catalog.productsById[f.produit_id]?.desc ??
      f.application,
  );
  const on = revelees.has(f.id_formule);
  const recu = echantillonRecu(f.produit_id);
  const dos = `<button type="button" class="face face-dos" data-act="reveal" aria-label="Révéler la proposition ${f.rang}"${on ? ' inert' : ''}>
      <img src="/images/logo.png" alt=""><span class="dos-rang">Proposition ${f.rang}</span><span class="hint">Survolez ou touchez pour révéler</span>
    </button>`;
  const recto = `<div class="face face-recto"${on ? '' : ' inert'}>
      <span class="flip-photo"><img src="${photo(f.id_formule)}" alt=""></span>
      <div class="flip-info">${recu ? `<span class="recu">✓ Échantillon reçu le ${jourReception(recu)}</span>` : ''}<h3 class="flip-name">${nom}</h3><span class="hint">${matchLabel(f.correspondance_pct)}</span><p class="flip-desc">${desc}</p>
        <div class="flip-actions">${commanderHTML(f, recu !== null)}</div></div>
    </div>`;
  return `<article class="flipcard${on ? ' is-revealed' : ''}" data-id="${f.id_formule}" style="--i:${i}">${dos}${recto}</article>`;
}

// Détails d'une formule, dans une fenêtre : la carte, elle, ne se retourne plus
export function ouvrirDetails(id: number) {
  const f = reco.data?.formules.find((x) => x.id_formule === id);
  if (!f) return;
  fermerDetails();
  const d = document.createElement('dialog');
  d.id = 'details';
  d.setAttribute('aria-labelledby', 'details-titre');
  d.innerHTML = `<div class="reco-head"><span class="reco-rang">${f.rang}</span><div><h3 id="details-titre">${esc(nomFormule(f))}</h3><span class="hint">${esc(f.application)}</span></div><span class="reco-pct">${Math.round(f.correspondance_pct)} %</span></div>
    <p class="reco-why">${esc(f.pourquoi)}</p>${profilHTML(f)}
    <p class="hint"><b>Familles :</b> ${esc(f.familles_principales)}</p>
    <p class="hint"><b>Ingrédients Givaudan principaux :</b> ${esc(f.ingredients_givaudan_principaux)} · ${f.part_givaudan_pct} % de la formule</p>
    ${f.alerte_catalogue ? `<p class="reco-alerte">${esc(f.alerte_catalogue)}</p>` : ''}
    <button type="button" class="btn ghost" data-act="fermer-details" autofocus>Fermer</button>`;
  // Clic sur le fond assombri
  d.addEventListener('click', (e) => {
    if (e.target === d) fermerDetails();
  });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  if (d.showModal) d.showModal();
  else d.setAttribute('open', '');
}

export function fermerDetails() {
  document.getElementById('details')?.remove();
}

// L'échantillon, proposé au moment de la commande (panier) : uniquement les
// fragrances choisies, c'est-à-dire celles du panier
export function kitHTML() {
  const ids = Object.keys(state.cart);
  const kit = state.kits.find((k) => ids.every((id) => k.items.includes(id)));
  if (kit) {
    const recu = kit.status === 'received';
    return `<div class="kit"><div><h3>${recu ? 'Vos échantillons sont arrivés' : 'Votre kit est demandé'}</h3><p>Kit n° ${esc(kit.id)}</p></div><button class="btn grand" data-act="go" data-to="suivi">Suivre mes échantillons</button></div>`;
  }
  const noms = ids
    .map((id) => catalog.productsById[id]?.name)
    .filter(Boolean)
    .map((n) => esc(n));
  return `<div class="kit"><div><h3>Sentez avant de choisir</h3><p>Recevez ${ids.length > 1 ? 'les échantillons' : 'l’échantillon'} de ${noms.join(', ')} dans votre boutique.</p></div><button class="btn grand" data-act="go" data-to="echantillons">Recevoir mes échantillons</button></div>`;
}

function cartesHTML(d: RecoResult) {
  return `<div class="reco-grid${classeEntree()}">${d.formules.map(formuleHTML).join('')}</div>`;
}

function ingredientsInnerHTML() {
  const d = reco.status === 'ok' ? reco.data : null;
  if (!d?.ingredients.length) return '';
  const table = `<div class="reco-table"><table><thead><tr><th scope="col">Ingrédient</th><th scope="col">Famille</th><th scope="col">Correspondance</th><th scope="col">Prix indicatif</th></tr></thead><tbody>${d.ingredients
    .map(
      (i) =>
        `<tr><td>${esc(i.nom)}${i.utilise_dans_une_formule_recommandee ? ' <span class="reco-tag">dans une formule</span>' : ''}</td><td>${esc(i.famille)}</td><td>${Math.round(i.correspondance_pct)} %</td><td>${i.prix_indicatif_eur_kg === null ? '—' : i.prix_indicatif_eur_kg.toLocaleString('fr-FR') + ' €/kg'}</td></tr>`,
    )
    .join(
      '',
    )}</tbody></table></div><p class="hint reco-note">${esc(d.note_prix)}</p>`;
  return pli(
    'ingredients',
    `Ingrédients Givaudan au catalogue 2024 (${d.ingredients.length})`,
    table,
  );
}

export const ingredientsHTML = () =>
  `<section class="reco" id="reco-ingredients">${ingredientsInnerHTML()}</section>`;

// D'où viennent les réglages : dit en une ligne (ADR 0009)
const lecture = () =>
  reco.methode === 'llm'
    ? libelleOrigine({ ...reco.data, modele: reco.data?.modele_langage })
    : reco.methode === 'mots-clés'
      ? 'Hors démo : curseurs réglés par mots-clés, sans IA'
      : 'Curseurs réglés à la main';

function recoInnerHTML() {
  const head = '<h1 class="sr">Votre sélection</h1>';
  if (reco.status === 'loading' || reco.status === 'idle') {
    return `${head}${chargementHTML('Le modèle Givaudan analyse votre demande…')}`;
  }
  if (reco.status === 'error' || !reco.data || !reco.reglage) {
    return `${head}<p class="hint" role="status">${esc(reco.error ?? 'Recommandation indisponible.')}</p><button class="btn ghost small" data-act="reco-retry">Réessayer</button>`;
  }
  // Les curseurs sont au-dessus des cartes : fermés d'abord, ils se créent leur
  // place quand les cartes sont retournées
  return `<div class="reco-corps">${head}<div class="reco-panneau${curseursOuverts ? ' ouvert' : ''}"><div class="reco-panneau-int"><h2>Souhaitez-vous ajuster votre requête ?</h2><div class="reco-curseurs">${curseursHTML(reco.reglage)}</div><div id="reco-origine">${info(lecture())}</div></div></div>
    <div class="reco-scene"><div id="reco-results" aria-live="polite">${cartesHTML(reco.data)}</div></div></div>`;
}

// Curseurs du modèle, formules Givaudan recommandées et ingrédients
export function recoHTML() {
  return `<section class="adjust reco" id="reco">${recoInnerHTML()}</section>`;
}
