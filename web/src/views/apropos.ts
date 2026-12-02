import { state } from '../state';
import { esc } from '../util';

const DEPOT =
  'https://github.com/Hetic-Hackathon-Givaudan-2026-CAILLET/hackathon-app';

export function apropos() {
  const modele = esc(state.demo?.modele ?? '');
  const ia =
    state.demo?.source === 'cache'
      ? `Aucun modèle ne tourne en ligne : les réponses de l’IA ont été produites à l’avance par ${modele}, puis enregistrées. L’hébergement gratuit n’a pas les ressources pour le faire tourner.`
      : `Les réponses de l’IA sont générées en direct par ${modele}.`;
  return `<div class="page-centree"><h1>À propos</h1><div class="card formcard">
      <h2>Ce qui est réel</h2><p class="muted">Le classement des parfums est calculé en direct : les notes données par le modèle à votre demande sont placées sur six axes, puis comparées à la position de chacun des 18 parfums du catalogue. Les questions de fait (prix, ingrédients, comparaisons) sont répondues par calcul, sans IA.</p>
      <h2>Ce qui est pré-calculé</h2><p class="muted">${ia} Une demande non prévue est analysée par mots-clés, et le site le signale.</p>
      <h2>Ce qui est simulé</h2><p class="muted">Compte, connexion, paiement, commandes et livraison. L’envoi des échantillons. L’estimation des quantités et des coûts repose sur des valeurs de diffusion inventées pour la démonstration. Les références des parfums sont fictives.</p>
      <p><a class="linkbtn" href="${DEPOT}" target="_blank" rel="noreferrer">Voir le dépôt du projet</a></p></div></div>`;
}
