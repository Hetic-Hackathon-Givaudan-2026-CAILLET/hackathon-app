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
import { classer, type Proposition } from './classement';
import { simulateurHTML } from './estimation';
import { prixCarteFlaconHTML } from './prix';
import { garderRecherche } from './memoire';
import { state } from './state';
import { type RecoResult, type RecoScores, type Product } from './types';
import { esc } from './util';

// Sélection de parfums : le modèle de langage note la demande sur 5 axes (ADR 0007,
// 0010), les curseurs les ajustent (ADR 0012) et le front classe les parfums du
// catalogue sur leurs six axes (ADR 0013). La section se met à jour seule, sans
// redessiner la page.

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

// Image par défaut quand un parfum n'a pas de photo
const SAMPLE_IMAGE = '/images/sample.svg';

// Cartes révélées, par id de formule. Une carte révélée ne se retourne plus ;
// elles ne repassent de dos que pour une nouvelle sélection ou pendant le réglage
// des curseurs. L'état survit aux redessins de la page.
const revelees = new Set<string>();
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
  // Les curseurs et la phrase d'estimation s'ouvrent ensemble
  document
    .querySelectorAll('.reco-panneau')
    .forEach((el) => el.classList.add('ouvert'));
}

// US-58 : des cartes laissées de dos se retournent seules. Le délai de 3 s part
// de la fin de l'apparition des cartes (0,35 s + 0,06 s par carte, voir
// styles.css), pas du clic sur « Trouver mon parfum ».
const FIN_APPARITION = 500;
const ATTENTE_RETOURNEMENT = 3000;
let minuteurAuto: ReturnType<typeof setTimeout> | undefined;

function armerRetournementAuto(delai = FIN_APPARITION + ATTENTE_RETOURNEMENT) {
  clearTimeout(minuteurAuto);
  let essais = 0;
  const verifier = () => {
    const cartes = [...document.querySelectorAll<HTMLElement>('.flipcard')];
    // Vue pas affichée pour l'instant : on réessaie un moment
    if (!cartes.length) {
      if (++essais < 20) minuteurAuto = setTimeout(verifier, 500);
      return;
    }
    if (cartes.every((c) => c.classList.contains('is-revealed'))) return;
    // Curseur en cours de réglage : on attend qu'il soit relâché
    if (enReglage || relache) {
      minuteurAuto = setTimeout(verifier, 300);
      return;
    }
    reveler();
  };
  minuteurAuto = setTimeout(verifier, delai);
}

// Une carte qui se révèle entraîne les autres : elles se retournent une par
// une, de la gauche vers la droite
function reveler() {
  clearTimeout(minuteurAuto);
  const cartes = [...document.querySelectorAll<HTMLElement>('.flipcard')];
  cartes.forEach((card) => {
    revelees.add(card.dataset.id ?? '');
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
  clearTimeout(minuteurAuto);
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
    classer(data.scores_utilises).forEach((p) => revelees.add(p.produit.id));
    curseursOuverts = true;
  }
  finEntree = revelee ? 0 : Date.now() + DUREE_ENTREE;
  if (!revelee) armerRetournementAuto();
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
    armerRetournementAuto();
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
  // Un court instant, cartes face cachée, avant que la nouvelle sélection se dévoile
  await patienter(900);
  if (t !== ticket) return;
  enReglage = false;
  relache = false;
  if (reco.data) {
    version++;
    reco.data = { ...reco.data, scores_utilises: scores };
    reco.status = 'ok';
    reco.methode = null;
    noterVersion(state.desc, reco.data);
    majResultats();
    // La réponse de l'assistant parlait de l'ancienne sélection
    if (state.reply || state.replyLoading) {
      state.reply = MESSAGE_CURSEURS;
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
function majResultats() {
  const cartes = document.getElementById('reco-results');
  if (cartes) cartes.innerHTML = cartesHTML();
}

// --- Gabarits ---------------------------------------------------------------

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

function commanderHTML(produit: Product, recu: boolean) {
  const id = esc(produit.id);
  // Tant que l'échantillon n'est pas reçu, c'est lui qui est mis en avant
  return `<button class="btn ${recu ? '' : 'ghost '}small" data-act="add" data-id="${id}">Ajouter au panier</button>`;
}

function carteHTML(
  { rang, produit, correspondance_pct }: Proposition,
  i: number,
) {
  const on = revelees.has(produit.id);
  const recu = echantillonRecu(produit.id);
  const dos = `<button type="button" class="face face-dos" data-act="reveal" aria-label="Révéler la proposition ${rang}"${on ? ' inert' : ''}>
      <img src="/images/logo.png" alt=""><span class="dos-rang">Proposition ${rang}</span><span class="hint">Survolez ou touchez pour révéler</span>
    </button>`;
  const recto = `<div class="face face-recto"${on ? '' : ' inert'}>
      <div class="flip-photo"><img src="${esc(produit.image ?? SAMPLE_IMAGE)}" style="object-position:${esc(produit.imageFocus ?? '50% 50%')}" alt=""><h3 class="flip-nom">${esc(produit.name)}</h3></div>
      <div class="flip-info">${recu ? `<span class="recu">✓ Échantillon reçu le ${jourReception(recu)}</span>` : ''}<span class="hint">${matchLabel(correspondance_pct)}</span><p class="flip-desc">${esc(produit.desc)}</p>
        <div class="flip-actions">${commanderHTML(produit, recu !== null)}<span class="flip-flacon">${prixCarteFlaconHTML()}</span></div></div>
    </div>`;
  return `<article class="flipcard${on ? ' is-revealed' : ''}" data-id="${esc(produit.id)}" style="--i:${i}">${dos}${recto}</article>`;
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

// Les parfums proposés pour les notes en cours (celles du modèle, réglées par les curseurs)
const propositions = () => (reco.scores ? classer(reco.scores) : []);

function cartesHTML() {
  return `<div class="reco-grid${classeEntree()}">${propositions().map(carteHTML).join('')}</div>`;
}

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
  return `<div class="reco-corps">${head}<div class="reco-panneau${curseursOuverts ? ' ouvert' : ''}"><div class="reco-panneau-int"><h2>Souhaitez-vous ajuster votre requête ?</h2><div class="reco-curseurs">${curseursHTML(reco.reglage)}</div></div></div>
    <div class="reco-panneau reco-sim${curseursOuverts ? ' ouvert' : ''}"><div class="reco-panneau-int"><div id="reco-simulateur">${simulateurHTML()}</div></div></div>
    <div class="reco-scene"><div id="reco-results" aria-live="polite">${cartesHTML()}</div></div></div>`;
}

// Curseurs de réglage et parfums proposés
export function recoHTML() {
  return `<section class="adjust reco" id="reco">${recoInnerHTML()}</section>`;
}
