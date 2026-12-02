# 0012. Ajuster la sélection avec trois curseurs d'adjectifs opposés

- Statut : proposée
- Date : 2026-12-01
- Décideurs : à compléter par l'équipe avant d'accepter

## Contexte

- Le site montrait cinq curseurs notés de 0 à 10 (chaleur, fraîcheur, floral,
  boisé, intensité), c'est-à-dire les axes du modèle de l'équipe Data
  (ADR 0007).
- Il est demandé de n'en montrer que trois, chacun allant d'un adjectif à son
  contraire, parmi six : pétillant ↔ apaisant, chaleureux ↔ raffiné, floral ↔
  gourmand, fruité ↔ boisé, léger ↔ intense, doux ↔ épicé.
- Les formules ne sont notées que sur les cinq axes. Le dépôt n'a aucune note
  pour « fruité », « gourmand », « raffiné » ou « épicé ».

## Options

1. Renoter les formules sur six nouveaux axes : fidèle aux mots, mais il faut un
   parfumeur, un nouvel entraînement et de nouvelles réponses enregistrées.
2. Traduire chaque curseur en décalage des cinq notes, dans le front : le calcul,
   l'API et le cache ne changent pas ; les correspondances sont un choix de
   l'équipe.
3. Demander au modèle de régler les curseurs : change le prompt, donc les
   réponses enregistrées (ADR 0009), sans garantie de cohérence.

## Décision

Nous choisissons l'option 2 (`web/src/curseurs.ts`) :

- trois curseurs sont affichés : d'abord ceux dont la demande cite un mot, puis
  ceux vers lesquels les notes lues penchent le plus ;
- leur position de départ est déduite de la demande et des notes, entre 2 et 8
  sur 10. Au départ, les notes envoyées au calcul sont exactement celles lues ;
  ramener les curseurs à ce point redonne la sélection d'origine ;
- chaque cran décale les notes, qui restent des entiers de 0 à 10, puis
  `POST /api/recommandation/curseurs` recalcule, sans modèle de langage ;
- la ligne d'origine indique alors « Curseurs réglés à la main ».

Cette décision remplace, dans l'ADR 0007, la phrase qui fait des curseurs
affichés les cinq axes du modèle. Le reste de l'ADR 0007 est inchangé.

Effet d'un cran vers le mot de droite (vers la gauche, l'effet est inverse) :

| Curseur              | Chaleur | Fraîcheur | Floral | Boisé | Intensité |
| -------------------- | ------- | --------- | ------ | ----- | --------- |
| pétillant → apaisant |         | -0,8      |        |       | -0,6      |
| chaleureux → raffiné | -0,8    |           | +0,3   | +0,3  | -0,3      |
| floral → gourmand    | +0,8    |           | -0,8   |       |           |
| fruité → boisé       | -0,2    | -0,3      |        | +1    |           |
| léger → intense      |         |           |        |       | +1        |
| doux → épicé         | +0,6    |           | -0,4   |       | +0,5      |

## Conséquences

- Positives : des mots à la place de notes chiffrées ; aucun changement de
  l'API, de la base ni des réponses enregistrées ; les pourcentages de la
  démonstration ne changent pas tant qu'on ne touche pas aux curseurs.
- Négatives, à accepter : « fruité », « gourmand », « raffiné » et « épicé » ne
  sont qu'approchés par les cinq notes, et ces correspondances n'ont pas été
  validées par un parfumeur ; certains réglages ne changent pas les trois
  formules proposées (il n'y en a que 13) ; la fenêtre « Voir les détails »
  montre toujours les cinq notes ; le glossaire donné au modèle
  (`api/src/assistant.ts`) parle encore des « cinq curseurs du site ». Le
  corriger invalide les réponses enregistrées : à faire au prochain
  `cache:generer`.
- À revoir si : les formules sont notées sur de nouveaux axes, ou si un parfumeur
  propose d'autres correspondances.
