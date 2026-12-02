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
  if ('manque' in s) {
    // Dans le panier, il n'y a plus de champ : on renvoie vers le simulateur
    const lien =
      document.body.dataset.view === 'panier'
        ? ' <button type="button" class="linkbtn" data-act="go" data-to="selection">Renseigner ma quantité</button>'
        : '';
    return `<p class="hint">${s.manque}${lien}</p>`;
  }
  const r = estimer(d, s.surface, s.mois, s.installes);
  const appareils = (n: number) => `${n} diffuseur${n > 1 ? 's' : ''}`;
  const alerte =
    s.installes !== null && s.installes < r.conseilles
      ? `<p class="reco-alerte">Pour ${nombre(s.surface)} m², nous conseillons ${appareils(r.conseilles)} : votre équipement actuel couvrirait mal la surface.</p>`
      : '';
  return `<dl class="est-chiffres"><div><dt>Diffuseurs ${s.installes === null ? 'à prévoir' : 'installés'}</dt><dd>${r.utilises}</dd></div><div><dt>Concentré pour ${s.mois} mois</dt><dd>${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml</dd></div><div><dt>Coût par mois</dt><dd>${nombre(r.coutMoisMin)} à ${nombre(r.coutMoisMax)} €</dd></div></dl>${alerte}
    <details class="est-detail"><summary>Voir le détail du calcul</summary><ul><li><b>Nombre de diffuseurs :</b> un diffuseur parfume environ ${d.surfaceParDiffuseur} m². Pour ${nombre(s.surface)} m², il en faut ${appareils(r.conseilles)}.</li><li><b>Jours de diffusion :</b> ${d.joursParMois} jours par mois, soit ${r.jours} jours sur ${s.mois} mois.</li><li><b>Parfum consommé :</b> un diffuseur utilise de ${nombre(d.mlParJourMin, 2)} à ${nombre(d.mlParJourMax, 2)} ml (millilitres) par jour. Avec ${appareils(r.utilises)} pendant ${r.jours} jours, cela fait ${nombre(r.mlMin)} à ${nombre(r.mlMax)} ml.</li><li><b>Coût par mois :</b> la quantité d’un mois multipliée par le prix du litre (${nombre(d.prixLitre)} €).</li><li><b>À savoir :</b> chaque parfum est calculé comme s’il était diffusé seul. Ces chiffres sont inventés pour la démonstration : ils ne viennent ni de Givaudan ni d’un fabricant de diffuseurs, et aucun prix ne vous engage.</li></ul></details>`;
}

// Simulateur de quantité, sous les curseurs de la sélection : durée, diffuseur
// (et combien) et surface, pour connaître le coût avant d'ajouter au panier
export function simulateurHTML() {
  const { surface, mois } = state.estimation;
  return `<section class="simulateur" aria-labelledby="sim-titre"><h3 id="sim-titre">Estimer ma quantité</h3>
    <div class="sim-champs">
      <div class="field"><label for="est-surface">Surface (m²)</label><input id="est-surface" class="input court" type="number" min="1" step="any" inputmode="decimal" placeholder="20" value="${esc(surface || state.shop.surface)}" data-est="surface"></div>
      <div class="field"><label for="est-mois">Durée</label><select id="est-mois" class="input court" data-est="mois">${DUREES.map((d) => `<option value="${d}"${d === mois ? ' selected' : ''}>${d} mois</option>`).join('')}</select></div>
      ${questionDiffuseur()}
    </div>
    <div class="est" data-est-ligne aria-live="polite">${estimationLigneHTML()}</div>
    <p class="hint">${MENTION_SIMULEE}</p></section>`;
}

// Redessine le simulateur sans toucher au reste de la sélection
export function majSimulateur() {
  const el = document.getElementById('reco-simulateur');
  if (el) el.innerHTML = simulateurHTML();
  return !!el;
}
