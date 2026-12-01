# Rétrospective : la collaboration

- Équipe : 12
- Auteurs : Enzo et Lyes
- Période : du 9 novembre au 4 décembre

## Le contexte

Notre application aide un commerçant à choisir un parfum d'ambiance. Il décrit
avec ses mots l'ambiance qu'il recherche pour sa boutique ; l'IA traduit cette
demande en cinq notes (chaleur, fraîcheur, floral, boisé et intensité).
Il peut ensuite ajuster la sélection à l'aide de curseurs. L'application réunit
un front web, une API Node.js, une base PostgreSQL et un modèle de langage
exécuté en local avec Ollama. En ligne, aucun modèle ne tourne : avec un budget
de 0 € et sans GPU gratuit, nous utilisons des réponses de l'IA pré-calculées
pour les demandes préparées.

Le dépôt prévoit les équipes GitHub `tech-leads`, `product`, `data` et
`evaluation` ([README](../../README.md), section 10).

- **L'équipe Data** a développé et maintenu l'IA, avec l'objectif d'améliorer
  continuellement le modèle.
- **Les tech-leads** ont géré Git, le développement de l'application et la
  coordination autour de l'intégration de l'IA dans le projet.
- **L'équipe Product** a défini l'hypothèse et les fonctionnalités répondant à la
  problématique, et a cadré le projet pour y répondre au mieux. Elle a aussi mené
  des entretiens pour vérifier ses hypothèses ainsi que l'utilité et la valeur de
  la fonctionnalité, et réalisé la maquette de l'application.

Au départ, nous avions prévu un chatbot capable d'orienter les clients vers les
fragrances qui leur conviendraient le mieux selon des critères prédéfinis, avec
la possibilité d'ajuster les propositions à l'aide de curseurs.

## La chronologie

Dates et numéros tirés de `git log` et des pull requests.

| Date  | Fait                                                                                                  | Source           |
| ----- | ----------------------------------------------------------------------------------------------------- | ---------------- |
| 09/11 | Documentation de démarrage, `CODEOWNERS` et modèle de pull request                                    | #5 à #7          |
| 10/11 | Un commit « test » arrive sur `develop`, puis est annulé par une pull request                         | #16              |
| 10/11 | Première livraison de `develop` vers `main`                                                           | #12, #13         |
| 10/11 | ADR découpés à raison d'une décision par fichier ; `AGENTS.md` configuré                              | #19, #23         |
| 12/11 | Types et questions d'exemple côté front                                                               | #26, #28         |
| 12/11 | La Data/IA ajoute son modèle de recommandation dans `ai/`, puis il est intégré                        | #29, #48         |
| 30/11 | Image de production (11 h 09, heure de Paris)                                                         | #49              |
| 30/11 | La Data/IA propose un modèle unique, livré sous forme de correctif non appliqué (15 h 46)             | #50              |
| 30/11 | Cache des réponses fusionné sept minutes plus tard (15 h 53)                                          | #51              |
| 30/11 | Le correctif de #50 ne s'applique plus ; il est intégré à la main sur `feature/modele-unique`         | commit `9cbbcaa` |
| 01/12 | Mise en conformité préparée sur `feature/conformite-m3` : transparence sur l'IA, contrat d'API, cache | branche          |

## Avec la Data/IA

**Les difficultés.** Notre plus gros blocage a été la prise en main de Git
(cloner le projet, installer les dépendances, créer des branches), car l'équipe
Data connaissait encore peu GitHub. Malgré nos explications, elle n'est pas
devenue autonome avec cet outil, ce qui a freiné ses livraisons tout au long du
projet.

**Ce que nous avons fait.** Nous avons tout installé et leur avons expliqué
comment installer le projet et créer des branches.

**Ce qui s'est passé ensuite.** Malgré cela, l'équipe Data n'a pas utilisé le
projet configuré dans Visual Studio Code. Elle a travaillé dans un autre IDE, où
le projet n'était pas cloné, et a de nouveau amélioré le modèle en dehors du
dépôt. Nous avons dû copier les fichiers à la main pour les intégrer à notre
projet.

**Ce que nous aurions pu faire plus tôt.** En contrôlant plus tôt le travail de
l'équipe Data, nous aurions constaté plus vite qu'elle ne travaillait pas dans le
bon environnement, et nous aurions gagné du temps.

**Le résultat.** Malgré ces difficultés, l'IA a été livrée dans les temps.

## Avec le Product

Nous avons réussi à partager la même vision grâce à une bonne communication. La
priorité était de faire fonctionner le modèle d'IA avec les données Givaudan du
projet et de garantir une expérience utilisateur efficace.

**L'arbitrage principal.** Avec l'équipe Product, nous devions fixer les
priorités entre le chatbot et ses filtres d'un côté, et la création et la gestion
de compte de l'autre. Nous avons décidé ensemble que l'effet « wow » viendrait du
chatbot et de ses filtres, ainsi que de la fluidité et de l'accessibilité du
projet pour les utilisateurs. Secondaire et trop coûteuse pour le temps
disponible, la gestion de compte, avec ses fragrances personnalisées selon le
profil, a été mise de côté. Nous avons aussi arbitré le nombre de curseurs.

Nous n'avons pas eu de désaccord ni de divergence : nous avons toujours
échangé sur le projet et trouvé des compromis au fur et à mesure.

## Mes décisions de tech-lead

Plusieurs décisions sont tracées dans le dépôt : le déploiement sur Render et
Neon ([ADR 0008](../adr/0008-deploiement.md)), le cache des réponses
([ADR 0009](../adr/0009-cache-ia.md)) et le périmètre exclu
([ADR 0005](../adr/0005-perimetre-exclu.md)). La grille de critères de
l'ADR 0008 a été écrite après le premier déploiement.

**Ce qui a bien fonctionné.** Nous avons choisi Node.js pour le code de
l'application et Python pour le travail de l'équipe Data
([ADR 0007](../adr/0007-recommandation-givaudan.md)). Pour le déploiement, Render
était pour nous la solution la plus simple à mettre en place et la mieux adaptée
à notre projet. Nous avons également choisi Neon pour héberger la base de
données.

**Ce que nous regrettons.** Nous avons installé Ollama à part au lieu de
l'intégrer directement au conteneur : chaque personne qui voulait lancer le
projet devait tout réinstaller, ce qui était assez long.

Nous regrettons aussi de ne pas avoir assez utilisé GitHub Projects. Les tâches
se faisant au fil de l'eau, nous n'avons pas vraiment pris le temps de le
remplir. Nous nous interrogeons sur sa pertinence pour un projet à très court
terme, comme un hackathon, et pensons qu'il n'y est pas très utile.

## La prochaine fois

1. **Communiquer davantage avec l'équipe Data** pour mieux comprendre comment
   elle prévoit d'intégrer l'IA au projet. Vérification : un point d'intégration
   est fait à chaque étape importante, et les décisions prises sont notées.
2. **Mieux cadrer le travail dans le dépôt dès le départ**, car donner accès au
   projet GitHub n'a pas suffi : le modèle a continué d'être développé à part.
   Vérification : dès le premier jour, chaque membre de l'équipe Data clone le
   projet, le lance et ouvre une première pull request ; un tech-lead vérifie
   avec cette personne qu'elle travaille dans le bon environnement. Les
   changements du modèle passent ensuite par le dépôt.
3. **Sur un projet de plus grande ampleur, mettre en place et suivre un kanban**
   (GitHub Projects), avec des livrables organisés par lots et par niveaux de
   priorité. Vérification : avant le développement, chaque tâche a un lot, une
   priorité et une personne responsable, et le tableau est mis à jour à chaque
   point d'équipe.
