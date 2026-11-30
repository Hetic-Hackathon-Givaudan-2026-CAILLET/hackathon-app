# 0008. Déployer une image unique sur Render avec PostgreSQL chez Neon

- Statut : proposée
- Date : 2026-11-30
- Décideurs : équipe projet

## Contexte

Le jury demande un lien public qui fonctionne sans les machines de l'équipe, de
la démo du 3 décembre au 31 décembre 2026. Le budget est nul (ADR 0004). Trois
briques sont à placer : front, API et base. L'ADR 0005 excluait le déploiement
de production.

## Critères

Éliminatoires : coût nul, accepte un Dockerfile, données conservées jusqu'au
31 décembre. Ensuite : carte bancaire, mise en veille, région européenne,
gestion des secrets, déploiement automatique, effort et réversibilité.

## Options

Les offres sont à revérifier : elles changent.

1. Render (application) et Neon (base) : gratuit ; le service s'endort après
   15 minutes sans visite, la base après 5 minutes.
2. Render avec sa base gratuite : un seul fournisseur, mais la base expire après
   30 jours.
3. Serveur virtuel avec Compose : permet d'héberger un modèle, mais demande en
   général une carte bancaire et une administration système.
4. Front statique séparé et API en conteneur : un service de plus et du CORS à
   configurer.

## Décision

Nous choisissons l'option 1, avec une seule image (`Dockerfile`) où l'API sert
aussi le front compilé, dans la région de Francfort. Cette décision remplace
l'exclusion du déploiement de production de l'ADR 0005 ; le reste de ce
périmètre est inchangé.

## Stratégie de déploiement

- Déclenchement : Render construit et déploie la branche `develop` à chaque
  mise à jour. Les changements y arrivent par pull request avec la CI verte. Le
  cours préconise `main` ; l'équipe retient `develop`.
- Secrets : `DATABASE_URL` est saisie dans la console de Render, jamais dans
  l'image ni dans Git.
- Base : les scripts de `db/init/` ne sont pas joués automatiquement chez Neon.
  Les appliquer une fois, dans l'ordre de leur numéro, avec
  `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f <script>`. Données de
  démonstration uniquement.
- IA : aucun modèle n'est hébergé. En attendant un cache de réponses réelles (à
  décider dans un autre ADR), la recommandation se rabat sur les mots-clés et le
  chat répond que l'assistant est indisponible.
- Vérification : `/api/health` répond `"status":"ok"` et le parcours de démo
  fonctionne en navigation privée et sur téléphone.
- Retour arrière : redéployer la version précédente depuis la console de Render.

## Conséquences

- Positives : aucun serveur à administrer, une seule image, pas de CORS.
- Négatives, à accepter : réveil lent après une période sans visite ; ni
  authentification ni limitation de débit ; dépendance aux offres gratuites de
  deux fournisseurs, qui traitent les données des visiteurs.
- À revoir si : une offre gratuite change, des abus apparaissent ou des données
  personnelles réelles sont collectées.
