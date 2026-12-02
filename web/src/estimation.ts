import { state } from './state';
import type { Diffusion } from './types';
import { esc } from './util';

// Estimation des quantités de concentré à partir de valeurs SIMULÉES, gardées
// en base (ADR 0011). Chaque parfum est estimé comme s'il était diffusé seul
// pendant toute la durée.

export const DUREES = [1, 3, 6, 12];
export const dureeLabel = (m: number) => (m === 12 ? '1 an' : `${m} mois`);
// Contenance d'un flacon de concentré : valeur SIMULÉE, comme le reste
export const FLACON_ML = 100;
export const DIFFUSEURS_MAX = 50;

const nombre = (n: number, chiffres = 0) =>
  n.toLocaleString('fr-FR', { maximumFractionDigits: chiffres });

// Le simulateur ne demande pas la surface : une boutique type de 20 m², sauf si
// la boutique en connaît une
export const SURFACE_TYPE = 20;

export const MENTION_SIMULEE = 'Valeurs simulées pour la démonstration.';

export function estimer(
  d: Diffusion,
  surface: number,
  mois: number,
  installes: number | null,
) {
  const conseilles = Math.max(1, Math.ceil(surface / d.surfaceParDiffuseur));
  // Les diffuseurs déjà installés consomment ; sans appareil, ceux à prévoir
  const utilises = installes ?? conseilles;
  const jours = d.joursParMois * mois;
  const mlMin = utilises * d.mlParJourMin * jours;
  const mlMax = utilises * d.mlParJourMax * jours;
  return {
    conseilles,
    utilises,
    jours,
    mlMin,
    mlMax,
    coutMoisMin: ((mlMin / mois) * d.prixLitre) / 1000,
    coutMoisMax: ((mlMax / mois) * d.prixLitre) / 1000,
  };
}

// Ce que le visiteur a saisi, ou ce qu'il manque pour estimer
export function saisie() {
  const e = state.estimation;
  const connue = Number(String(state.shop.surface ?? '').replace(',', '.'));
  const surface = connue > 0 && connue <= 100000 ? connue : SURFACE_TYPE;
  if (!e.equipe) {
    return { manque: 'Dites-nous si votre boutique a déjà un diffuseur.' };
  }
  let installes: number | null = null;
  if (e.equipe === 'oui') {
    installes = Number(e.nombre);
    if (
      !Number.isInteger(installes) ||
      installes < 1 ||
      installes > DIFFUSEURS_MAX
    ) {
      return {
        manque: `Indiquez un nombre de diffuseurs entre 1 et ${DIFFUSEURS_MAX}.`,
      };
    }
  }
  return { surface, mois: e.mois, installes };
}

export const ARTICLE =
  '<button type="button" class="linkbtn" data-act="go" data-to="diffuseurs">Comment bien choisir son diffuseur ?</button>';

export const avisSansDiffuseur = () =>
  `<p class="avis">Le concentré ne s’utilise pas seul : il exige un <b>diffuseur</b>. Vos échantillons à sentir restent disponibles. ${ARTICLE}</p>`;

export function questionDiffuseur() {
  const { equipe, nombre: n } = state.estimation;
  const choix = (v: 'oui' | 'non', texte: string) =>
    `<button type="button" class="chip" data-act="equipe" data-v="${v}" aria-pressed="${equipe === v}">${texte}</button>`;
  return `<div class="field" role="group" aria-labelledby="lbl-equipe"><span class="lbl" id="lbl-equipe">Votre boutique a-t-elle déjà un diffuseur ?</span><div class="chips">${choix('oui', 'Oui')}${choix('non', 'Non')}</div></div>${
    equipe === 'oui'
      ? `<div class="field"><label for="est-nombre">Nombre de diffuseurs installés</label><input id="est-nombre" class="input court" type="number" min="1" max="50" step="1" inputmode="numeric" value="${esc(n)}" data-est="nombre"></div>`
      : equipe === 'non'
        ? avisSansDiffuseur()
        : ''
  }`;
}

const appareils = (n: number) => `${n} diffuseur${n > 1 ? 's' : ''}`;

// Résultat pour un parfum du panier ; le détail du calcul s'ouvre dessous
export function estimationLigneHTML() {
  const d = state.diffusion;
  const s = saisie();
  if (!d) return '<p class="hint">Estimation indisponible pour le moment.</p>';
  if ('manque' in s) {
    // Dans le panier, il n'y a plus de champ : on renvoie vers le simulateur
    const lien =
      document.body.dataset.view === 'panier'
        ? ' <button type="button" class="linkbtn" data-act="go" data-to="selection">Renseigner ma quantité</button>'
        : '';
    return `<p class="hint">${s.manque}${lien}</p>`;
  }
  const r = estimer(d, s.surface, s.mois, s.installes);
  const diffuseurs =
    s.installes === null
      ? `sans diffuseur installé, nous en comptons ${appareils(r.conseilles)} pour une boutique type`
      : `vous avez ${appareils(s.installes)}`;
  return `<dl class="est-chiffres"><div><dt>Diffuseurs ${s.installes === null ? 'à prévoir' : 'installés'}</dt><dd>${r.utilises}</dd></div><div><dt>Concentré pour ${dureeLabel(s.mois)}</dt><dd>${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml</dd></div><div><dt>Coût par mois</dt><dd>${nombre(r.coutMoisMin)} à ${nombre(r.coutMoisMax)} €</dd></div></dl>
    <details class="est-detail"><summary>Voir le détail du calcul</summary><ul><li><b>Nombre de diffuseurs :</b> ${diffuseurs}.</li><li><b>Jours de diffusion :</b> ${d.joursParMois} jours par mois, soit ${r.jours} jours sur ${dureeLabel(s.mois)}.</li><li><b>Parfum consommé :</b> un diffuseur utilise de ${nombre(d.mlParJourMin, 2)} à ${nombre(d.mlParJourMax, 2)} ml (millilitres) par jour. Avec ${appareils(r.utilises)} pendant ${r.jours} jours, cela fait ${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml.</li><li><b>Coût par mois :</b> la quantité d’un mois multipliée par le prix du litre (${nombre(d.prixLitre)} €).</li><li><b>À savoir :</b> chaque parfum est calculé comme s’il était diffusé seul. Ces chiffres sont inventés pour la démonstration : ils ne viennent ni de Givaudan ni d’un fabricant de diffuseurs, et aucun prix ne vous engage.</li></ul></details>`;
}

// Consommation d'un mois, en ml, au haut de la fourchette ; null sans diffuseur
function consommationMensuelleMax(): number | null {
  const d = state.diffusion;
  const s = saisie();
  if (!d || 'manque' in s || s.installes === null) return null;
  return s.installes * d.mlParJourMax * d.joursParMois;
}

// Nombre de flacons à l'ajout au panier (US-57) : le haut de la fourchette de la
// phrase d'estimation, arrondi au flacon supérieur. Sans diffuseur : un flacon.
export function flaconsConseilles() {
  const d = state.diffusion;
  const s = saisie();
  if (!d || 'manque' in s || s.installes === null) return 1;
  const r = estimer(d, s.surface, s.mois, s.installes);
  return Math.min(99, Math.max(1, Math.ceil(r.mlMax / FLACON_ML)));
}

// Pour combien de temps la quantité du panier suffit, arrondi au mois inférieur
export function dureeCouverte(ml: number) {
  const mensuel = consommationMensuelleMax();
  if (mensuel === null)
    return 'Un diffuseur est nécessaire pour estimer la durée';
  const mois = Math.floor(ml / mensuel + 1e-9);
  return mois < 1 ? 'Moins d’un mois' : `Environ ${mois} mois`;
}

// La fin de la phrase d'estimation : le nombre de flacons
function resumeHTML() {
  const d = state.diffusion;
  const s = saisie();
  if (!d || 'manque' in s) return '';
  const r = estimer(d, s.surface, s.mois, s.installes);
  const n = Math.max(1, Math.ceil(r.mlMax / FLACON_ML));
  return `≈ ${n} flacon${n > 1 ? 's' : ''} de ${FLACON_ML} ml`;
}

// Phrase d'estimation, entre les curseurs et les cartes : la durée et le nombre
// de diffuseurs se choisissent dans la phrase (US-48, US-51)
export function simulateurHTML() {
  const { mois, equipe, nombre: n } = state.estimation;
  const duree = `<select class="est-duree" data-est="mois" title="Cliquez pour changer la durée" aria-label="Durée d’utilisation">${DUREES.map((m) => `<option value="${m}"${m === mois ? ' selected' : ''}>${dureeLabel(m)}</option>`).join('')}</select>`;
  const coupe = (v: 'oui' | 'non', texte: string) =>
    `<button type="button" class="linkbtn" data-act="equipe" data-v="${v}">${texte}</button>`;
  const phrase =
    equipe === 'non'
      ? `Pour ${duree} d’utilisation, sans diffuseur : un diffuseur est nécessaire · <button type="button" class="linkbtn" data-act="go" data-to="diffuseurs">Guide ›</button> · ${coupe('oui', 'J’ai un diffuseur')}`
      : `Pour ${duree} d’utilisation, avec <button type="button" class="est-nombre" data-act="edit-nombre" title="Cliquez pour changer le nombre de diffuseurs" aria-label="Nombre de diffuseurs : ${esc(n)}, modifier">${appareils(Number(n) || 1)}</button> : <span data-est-resume>${resumeHTML()}</span> · <button type="button" class="linkbtn" data-act="go" data-to="diffuseurs">Sans diffuseur ?</button>`;
  return `<div class="phrase-est"><p>${phrase}</p><p class="est-erreur" role="alert" hidden></p></div>`;
}

// Redessine la phrase sans toucher au reste de la sélection
export function majSimulateur() {
  const el = document.getElementById('reco-simulateur');
  if (el) el.innerHTML = simulateurHTML();
  return !!el;
}

// Seuls les résultats changent : la saisie garde le focus
export function majEstimations() {
  document
    .querySelectorAll('[data-est-ligne]')
    .forEach((el) => (el.innerHTML = estimationLigneHTML()));
  document
    .querySelectorAll('[data-est-resume]')
    .forEach((el) => (el.innerHTML = resumeHTML()));
}

// Un appui sur « 1 diffuseur » : le texte devient un champ numérique. Entrée ou
// un clic ailleurs valide ; Échap rétablit la valeur d'avant.
export function editerNombre(bouton: HTMLElement) {
  const champ = document.createElement('input');
  champ.type = 'text';
  champ.inputMode = 'numeric';
  champ.className = 'est-saisie';
  champ.size = 3;
  champ.value = state.estimation.nombre;
  champ.setAttribute('aria-label', 'Nombre de diffuseurs');
  const erreur = document.querySelector<HTMLElement>('.est-erreur');
  let fini = false;
  const terminer = (valider: boolean, rendreFocus: boolean) => {
    if (fini) return;
    if (valider) {
      const texte = champ.value.trim();
      const n = Number(texte);
      if (!/^\d+$/.test(texte) || n < 1 || n > DIFFUSEURS_MAX) {
        if (erreur) {
          erreur.textContent = `Indiquez un nombre de diffuseurs entre 1 et ${DIFFUSEURS_MAX}.`;
          erreur.hidden = false;
        }
        champ.setAttribute('aria-invalid', 'true');
        return;
      }
      state.estimation.nombre = String(n);
    }
    fini = true;
    majSimulateur();
    majEstimations();
    if (rendreFocus)
      document.querySelector<HTMLElement>('.est-nombre')?.focus();
  };
  champ.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      terminer(true, true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      terminer(false, true);
    }
  });
  champ.addEventListener('blur', () => terminer(true, false));
  bouton.replaceWith(champ);
  champ.focus();
  champ.select();
}
