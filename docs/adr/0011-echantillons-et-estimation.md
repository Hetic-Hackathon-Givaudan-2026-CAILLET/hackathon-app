# 0011. Proposer un kit d'échantillons et estimer les quantités avec des valeurs simulées

- Statut : proposée
- Date : 2026-12-01
- Décideurs : à compléter par l'équipe avant d'accepter

## Contexte

- Au test utilisateur (« Scénario du test : Adrien »), la quantité a été choisie
  par affinité et la commande n'aurait pas été finalisée sans informations sur la
  quantité, la durée et la diffusion.
- Le dépôt ne contient aucune donnée sur la consommation d'un diffuseur ni sur
  le prix des formules.
- La base en ligne existe déjà : `db/init/` n'y est pas rejoué (ADR 0008).
- La démonstration a lieu le 3 décembre ; budget nul (ADR 0004).

## Options

1. Ne rien chiffrer : honnête, mais le blocage observé reste entier.
2. Estimer avec des valeurs simulées, gardées en base et déclarées comme telles :
   le parcours se démontre en entier ; les chiffres n'ont aucune valeur réelle.
3. Attendre des valeurs mesurées : fiables, mais indisponibles avant la démo.

Pour créer les nouvelles tables en ligne : appliquer le script à la main avec
l'adresse secrète de la base, ou laisser l'API le rejouer au démarrage.

## Décision

Nous choisissons l'option 2 :

- un kit d'au plus 3 échantillons à sentir est proposé avant la commande en
  volume ; seuls le nom de la boutique, une adresse et un courriel sont demandés
  (`/api/samples`, tables `sample_kits` et `sample_kit_items`) ;
- les quantités sont estimées à partir de la surface, de la durée et du nombre de
  diffuseurs, avec les valeurs de la table `diffusion_reference`
  (`GET /api/diffusion`). Le site dit partout qu'elles sont simulées et montre le
  détail du calcul ;
- l'API rejoue au démarrage `db/init/007-retours-demo.sql`, qui ne fait
  qu'ajouter et peut être rejoué. Cela complète, pour ce script seulement, la
  règle de l'ADR 0008.

Valeurs simulées : un diffuseur pour 60 m², 1,5 à 2,5 ml de concentré par
appareil et par jour, 26 jours par mois, 180 € le litre.

## Conséquences

- Positives : réponse au blocage observé ; aucune commande à lancer sur la base
  en ligne ; les valeurs se remplacent dans une seule table.
- Négatives, à accepter : estimations sans valeur réelle ; envoi des
  échantillons et réception simulés ; l'adresse et le courriel saisis sont
  enregistrés sans authentification, d'où la consigne de n'utiliser que des
  données fictives ; un démarrage de l'API modifie la structure de la base.
- À revoir si : des valeurs de diffusion mesurées sont disponibles, ou si un
  changement de base ne peut plus se limiter à des ajouts.
