import { boutonEffacer, examplesHTML, replyHTML } from '../components';
import { phrasesDemoHTML } from '../origine';
import { state } from '../state';
import { esc } from '../util';

export function accueil() {
  const reprise = state.actuelle
    ? '<p class="reprise"><button class="linkbtn" data-act="go" data-to="selection">← Reprendre ma dernière sélection</button></p>'
    : '';
  // Les exemples du catalogue ne servent que si le modèle répond en direct : en
  // mode cache, les phrases de la démo les remplacent
  const exemples = state.demo?.source === 'cache' ? '' : examplesHTML();
  return `<div class="hero">${reprise}<h1>Donner un <span class="mot-effet">parfum</span> à votre <span class="mot-effet">boutique</span></h1>
      <div class="card composer"><label for="desc" class="sr">Décrivez votre boutique</label>
      <p class="guide" id="guide">Votre boutique, vos clients, ce que vous voulez leur faire ressentir.</p>
      <div class="prompt"><textarea id="desc" aria-describedby="guide" rows="3" placeholder="Ex. : Je dirige une boutique de thés et je souhaite une ambiance chaleureuse et apaisante.">${esc(state.desc)}</textarea>
      <div class="prompt-foot"><span class="prompt-actions">${boutonEffacer()}<button class="btn" data-act="find">Trouver mon parfum</button></span></div></div>${replyHTML()}${phrasesDemoHTML()}</div>${exemples}</div>`;
}
