import { catalog } from '../catalog';
import { replyHTML } from '../components';
import { recoHTML } from '../givaudan';
import { exemplesProposes, puces, suitesDisponibles } from '../origine';
import { ensureDerived } from '../recommend';
import { state } from '../state';
import { esc } from '../util';

// Demande, curseurs du modèle Givaudan et formules recommandées (ADR 0007).
// Seules les données de ai/data/raw sont affichées : aucune référence fictive.
export function selection() {
  const d = ensureDerived();
  const type =
    d.type ||
    (state.shop.type ? String(state.shop.type).toLowerCase() : 'boutique');
  return `<section class="card req"><div><span class="reqlbl">Votre demande</span><p class="reqtxt">${esc(state.desc)}</p>${replyHTML()}<p class="hint">Recommandation pour votre ${esc(type)}, parmi les formules de démonstration Givaudan.</p></div><button class="btn ghost" data-act="go" data-to="accueil">Modifier</button></section>
      <div class="chips" style="margin-bottom:32px"><span>Autre exemple :</span>${exemplesProposes(
        catalog.examples,
      )
        .map(
          ([x, i]) =>
            `<button class="chip" data-act="ex" data-i="${i}" aria-pressed="${state.desc === x.text}">${x.title}</button>`,
        )
        .join('')}</div>
      ${recoHTML()}
      ${puces('Phrases de la démo :', suitesDisponibles())}
      <div class="prompt row"><label class="sr" for="extra">Ajustez votre demande ou posez une question à l’assistant</label><input id="extra" placeholder="Ajustez ou posez une question, par exemple : plus boisé, ou quel ingrédient est le moins cher ?" value="${esc(state.extra)}"><button class="btn" data-act="refine">Envoyer</button></div>`;
}
