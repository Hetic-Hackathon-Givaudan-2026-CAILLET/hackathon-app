import { state } from './state';
import type { Diffusion } from './types';
import { esc } from './util';

// Estimation des quantités de concentré à partir de valeurs SIMULÉES, gardées
// en base (ADR 0011). Chaque parfum est estimé comme s'il était diffusé seul
// pendant toute la durée.

export const DUREES = [1, 3, 6, 12];

const nombre = (n: number, chiffres = 0) =>
  n.toLocaleString('fr-FR', { maximumFractionDigits: chiffres });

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
  const surface = Number(
    (e.surface || String(state.shop.surface ?? '')).replace(',', '.'),
  );
  if (!(surface > 0) || surface > 100000) {
    return { manque: 'Indiquez la surface de votre boutique en m².' };
  }
  if (!e.equipe) {
    return { manque: 'Dites-nous si votre boutique a déjà un diffuseur.' };
  }
  let installes: number | null = null;
  if (e.equipe === 'oui') {
    installes = Number(e.nombre);
    if (!Number.isInteger(installes) || installes < 1 || installes > 200) {
      return { manque: 'Indiquez le nombre de diffuseurs installés.' };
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
      ? `<div class="field"><label for="est-nombre">Nombre de diffuseurs installés</label><input id="est-nombre" class="input court" type="number" min="1" max="200" step="1" inputmode="numeric" value="${esc(n)}" data-est="nombre"></div>`
      : equipe === 'non'
        ? avisSansDiffuseur()
        : ''
  }`;
}

// Résultat pour un parfum du panier ; le détail du calcul s'ouvre dessous
export function estimationLigneHTML() {
  const d = state.diffusion;
  const s = saisie();
  if (!d) return '<p class="hint">Estimation indisponible pour le moment.</p>';
  if ('manque' in s) return `<p class="hint">${s.manque}</p>`;
  const r = estimer(d, s.surface, s.mois, s.installes);
  const appareils = (n: number) => `${n} diffuseur${n > 1 ? 's' : ''}`;
  const alerte =
    s.installes !== null && s.installes < r.conseilles
      ? `<p class="reco-alerte">Pour ${nombre(s.surface)} m², nous conseillons ${appareils(r.conseilles)} : votre équipement actuel couvrirait mal la surface.</p>`
      : '';
  return `<dl class="est-chiffres"><div><dt>Diffuseurs ${s.installes === null ? 'à prévoir' : 'installés'}</dt><dd>${r.utilises}</dd></div><div><dt>Concentré pour ${s.mois} mois</dt><dd>${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml</dd></div><div><dt>Coût par mois</dt><dd>${nombre(r.coutMoisMin)} à ${nombre(r.coutMoisMax)} €</dd></div></dl>${alerte}
    <details class="est-detail"><summary>Voir le détail du calcul</summary><ul><li>Diffuseurs conseillés : ${nombre(s.surface)} m² ÷ ${d.surfaceParDiffuseur} m² par appareil, arrondi au-dessus = ${r.conseilles}.</li><li>Jours de diffusion : ${d.joursParMois} par mois × ${s.mois} mois = ${r.jours} jours.</li><li>Concentré : ${appareils(r.utilises)} × ${nombre(d.mlParJourMin, 2)} à ${nombre(d.mlParJourMax, 2)} ml par jour × ${r.jours} jours = ${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml.</li><li>Coût mensuel : quantité d’un mois × ${nombre(d.prixLitre)} € le litre.</li><li>Chaque parfum est estimé comme s’il était diffusé seul. Ces valeurs ne viennent ni de Givaudan ni d’un fabricant de diffuseurs, et aucun prix n’engage qui que ce soit.</li></ul></details>`;
}
