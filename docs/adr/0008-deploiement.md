# 0008. Déployer une image unique sur Render avec PostgreSQL chez Neon

- Statut : proposée
- Date : 2026-11-30, complétée le 2026-12-01
- Décideurs : Enzo et Lyes

## Contexte

- Le jury demande un lien public qui fonctionne sans les machines de l'équipe, de
  la démo du 3 décembre au 31 décembre 2026.
- Budget nul (ADR 0004) et projet conteneurisé.
- Trois briques à placer : front Vite, API Express, base PostgreSQL (ADR 0001 et
  0003).
- Aucun secret dans l'image ni dans le dépôt.
- Aucun GPU gratuit : le modèle `qwen2.5:3b` ne tourne pas en ligne (ADR 0009).
- L'ADR 0005 excluait le déploiement de production.

## Critères

La grille a été formalisée le 2026-12-01, après le premier déploiement : elle
rend le choix discutable, elle ne l'a pas précédé.

Éliminatoires : coût réel de 0 € sans carte bancaire ; Dockerfile accepté ;
données et service disponibles jusqu'au 31 décembre.

Pondérés, notés de 1 à 3 :

| Critère                                       | Poids |
| --------------------------------------------- | ----- |
| Effort jusqu'au premier déploiement           | 3     |
| Réveil après inactivité                       | 2     |
| Déploiement automatique et retour arrière     | 2     |
| Secrets en variables, hors du dépôt           | 2     |
| 512 Mo de mémoire suffisants pour notre image | 2     |
| Données dans l'Union européenne               | 1     |
| Réversibilité (changer d'hébergeur)           | 1     |

## Options

Offres de Render et Neon consultées le 2026-12-01 sur
[render.com/docs/free](https://render.com/docs/free) et
[neon.com/pricing](https://neon.com/pricing). Celles des autres hébergeurs
viennent du relevé de novembre 2026 du cours.

Écartées par un critère éliminatoire :

- Base PostgreSQL gratuite de Render : elle expire 30 jours après sa création et
  ne couvre pas décembre.
- Koyeb, Fly.io, Google Cloud Run : carte bancaire demandée.
- Railway : essai de 30 jours puis crédit mensuel limité.
- Serveur virtuel avec Compose : il pourrait héberger le modèle, mais demande
  presque toujours une carte bancaire, et l'équipe devrait gérer TLS, mises à
  jour et pare-feu.

Restent deux architectures sur Render, avec la base chez Neon :

- A : une seule image, l'API sert aussi le front construit.
- B : front en site statique, API en conteneur.

| Critère (poids)            | A      | B      |
| -------------------------- | ------ | ------ |
| Effort (3)                 | 3      | 2      |
| Réveil (2)                 | 1      | 2      |
| Déploiement et retour (2)  | 3      | 2      |
| Secrets (2)                | 3      | 3      |
| Mémoire (2)                | 3      | 3      |
| Union européenne (1)       | 3      | 3      |
| Réversibilité (1)          | 3      | 2      |
| **Total pondéré (sur 39)** | **35** | **31** |

B affiche le front pendant le réveil de l'API, mais ajoute un service, une
configuration CORS et une adresse d'API à fixer à la construction.

## Décision

| Brique         | Hébergeur                                             |
| -------------- | ----------------------------------------------------- |
| Front et API   | Render, service web gratuit, une image (`Dockerfile`) |
| Base           | Neon, PostgreSQL gratuit                              |
| Modèle de l'IA | aucun en ligne : cache de réponses réelles (ADR 0009) |

Région visée pour les deux : Francfort. Nous choisissons l'architecture A : un
seul service, une seule adresse, pas de CORS. Cette décision remplace
l'exclusion du déploiement de production de l'ADR 0005 ; le reste de ce périmètre
est inchangé.

## Stratégie de déploiement

- Déclenchement : `develop` est fusionnée dans `main` par pull request avec la CI
  verte ; Render construit et déploie `main` à chaque mise à jour.
- Image : construction en plusieurs étapes, Node 24 sur Debian trixie, `npm ci`
  puis `--omit=dev`, utilisateur `node`, port lu dans `PORT`. L'absence de secret
  et de `.env` se vérifie depuis un poste avec Docker, par `docker history` et
  une recherche des fichiers `.env` dans l'image.
- Secrets : `DATABASE_URL` est saisie dans la console de Render, avec les
  paramètres TLS fournis par Neon. Seules les personnes ayant accès à cette
  console la lisent. `AI_BASE_URL` n'est pas définie.
- Base : `db/init/` n'est pas joué chez Neon. Les six scripts sont appliqués une
  fois, dans l'ordre, avec
  `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <script>`. Données synthétiques
  uniquement. Exception : l'API rejoue au démarrage les ajouts arrivés ensuite
  ([ADR 0011](0011-echantillons-et-estimation.md)).
- IA : le cache de l'ADR 0009. Seules les demandes préparées reçoivent une
  réponse du modèle ; pour les autres, le site le dit et se rabat sur des règles
  et des mots-clés.
- Health check de Render : `/api/health`.
- Vérification : `/api/health` répond `"status":"ok"`, puis le parcours de
  [phrases-demo.txt](../demo/phrases-demo.txt) en navigation privée sur un
  téléphone en 4G. Les journaux de Render ne montrent pas d'erreur. Le lien est
  rouvert chaque semaine jusqu'au 31 décembre.
- Retour arrière : redéployer la version précédente depuis la console de Render,
  puis annuler le commit fautif par une pull request. Après le tag `m3`, la
  production ne change plus.

## Conséquences

- Positives : 0 €, aucun serveur à administrer, une seule image, pas de CORS.
- Négatives, à accepter : réveil d'environ une minute après 15 minutes sans
  visite, pendant lequel tout le site attend ; base mise en veille après 5
  minutes ; 750 heures gratuites par mois, partagées par les services de l'espace
  Render ; ni authentification ni limitation de débit ; les données des visiteurs
  passent par deux fournisseurs ; Neon fournit PostgreSQL 18 alors que le
  développement utilise PostgreSQL 17 (ADR 0001).
- À revoir si : une offre gratuite change, des abus apparaissent, des données
  personnelles réelles sont collectées ou un modèle peut être hébergé.
