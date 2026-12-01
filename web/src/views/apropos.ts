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
  return `<h1 style="margin-bottom:28px">À propos</h1><div class="card formcard">
      <h2>Ce qui est réel</h2><p class="muted">Le classement des formules Givaudan est calculé en direct à partir des données du projet (13 formules de démonstration). Les questions de fait (prix, ingrédients, comparaisons) sont répondues par calcul, sans IA.</p>
      <h2>Ce qui est pré-calculé</h2><p class="muted">${ia} Une demande non prévue est analysée par mots-clés, et le site le signale.</p>
      <h2>Ce qui est simulé</h2><p class="muted">Compte, connexion, paiement, commandes et livraison. L’envoi des échantillons. L’estimation des quantités et des coûts repose sur des valeurs de diffusion inventées pour la démonstration. Les photos évoquent une note, ce ne sont pas des photos des produits.</p>
      <p><a class="linkbtn" href="${DEPOT}" target="_blank" rel="noreferrer">Voir le dépôt du projet</a></p></div>`;
}
