# 0010. Utiliser un seul modèle de langage, qui comprend, lit et répond

- Statut : proposée
- Date : 2026-11-30
- Décideurs : équipe projet

## Contexte

Jusqu'ici, chaque message du commerçant appelait deux modèles différents :
`llama3.2:1b` pour le chat (ADR 0002 et 0004), qui reformulait la demande sans
pouvoir parler des parfums, et `qwen2.5:3b` (`RECO_MODEL`, ADR 0007) pour lire la
demande en 5 notes. `llama3.2:1b` n'a jamais été mesuré par le benchmark de
l'équipe Data (GR12_HEXA), qui a retenu `qwen2.5:3b` parce qu'il n'invente pas.
Deux modèles chargés, c'est aussi plus de mémoire et des bascules entre modèles
sur un PC sans GPU. Le commerçant attend un vrai assistant : qui comprend son
message, répond à ses questions et explique les formules proposées.

## Options

1. Garder deux modèles : rien à changer, mais un modèle non mesuré, un chat qui
   ne sait rien des parfums et deux modèles à faire tourner.
2. Un seul modèle qui choisit aussi les formules : le plus simple à décrire, mais
   le modèle pourrait inventer une formule ; plus de curseurs instantanés, plus
   d'explication vérifiable, plus de score mesuré.
3. Un seul modèle pour le langage, le calcul (ADR 0007) pour le choix : le
   modèle comprend le message, lit la demande et rédige la réponse à partir de la
   sélection calculée par le code.

En ligne, aucun modèle ne tourne : les réponses de cet assistant viennent du
cache de l'ADR 0009.

## Décision

Nous choisissons l'option 3, comme le recommandait le benchmark de l'équipe
Data. `AI_MODEL` (défaut et valeur de `api/.env.example` : `qwen2.5:3b`) est le
seul modèle de l'application et du service `ai/` (`MODEL`) ; `RECO_MODEL`
disparaît. Le modèle intervient à trois moments (`api/src/assistant.ts`) :

1. comprendre le message : demande, ajustement, question ou autre (schéma JSON
   imposé, 10 exemples) ;
2. lire la demande en 5 notes : consigne et exemples de l'équipe Data,
   identiques à `ai/reco/extraction.py`, schéma JSON imposé ;
3. rédiger la réponse à partir d'une fiche écrite par le code (formules,
   notes, comparaisons, ingrédients, prix indicatifs, informations non
   disponibles) et d'un glossaire écrit par l'équipe (familles olfactives,
   curseurs, vocabulaire), avec des exemples tirés du jeu d'entraînement.

Le calcul choisit toujours les formules. Pour présenter une sélection, le code
écrit les faits (noms, ordre, pourcentages, nuances entre formules) et le modèle
écrit l'explication : les essais ont montré qu'un modèle de 3 milliards de
paramètres explique bien mais recopie mal les chiffres et l'ordre. Pour une
question, le modèle répond seul et un garde-fou retire, phrase par phrase, ce
qui tutoie, conseille sans qu'on le demande, cite un chiffre absent de la fiche,
une formule non proposée ou un prix de formule (seuls des ingrédients ont un
prix). Chaque étape a un secours sans modèle (règles, mots-clés, réponse écrite
par le code) : l'assistant répond même si Ollama est arrêté.

Routes : `POST /api/assistant` (comprendre, lire, calculer : les formules
s'affichent tout de suite) puis `POST /api/assistant/reponse` (rédiger). Elles
remplacent `POST /api/chat`. `POST /api/recommandation` et
`/api/recommandation/curseurs` ne changent pas.

## Ajustements à l'intégration avec le cache (2026-11-30)

Après relecture des réponses enregistrées avec `qwen2.5:3b`, des réponses du
modèle aux questions sur la sélection se sont révélées fausses (ordre des
formules, notes). Les questions de fait (« pourquoi », prix, ingrédients, « la
plus fraîche ») sont désormais répondues par le code (méthode `calcul`). Le
garde-fou de l'explication écarte aussi des formes fautives et des qualités
contraires au profil de la formule ; il ne détecte pas toutes les erreurs. Les
mesures de `ai/propositions/modele-unique/` ont été faites avant ces
changements.

## Conséquences

- Positives : un seul modèle, celui qui a été mesuré ; un assistant qui répond
  aux questions sur la sélection et refuse ce qu'il ne sait pas ; la même
  consigne de lecture que le moteur Python (l'écart signalé par l'ADR 0007
  disparaît) ; mesure reproductible avec le vrai modèle :
  `npm run evaluer -w api`, résultats dans `ai/reports/evaluation_assistant.md`.
  Mesures du 2026-11-30 : sur les 14 cas de test, lecture identique au rapport
  de l'équipe Data (top 3 64 %, top 1 43 %) ; 14 présentations sur 14 exactes
  (faits écrits par le code), dont 11 expliquées par le modèle ; 6 pièges sur 6
  refusés ; 8 ajustements sur 9 dans le bon sens ; rédaction en 3 s environ une
  fois le modèle chargé.
- Négatives, à accepter : `qwen2.5:3b` est plus lourd que `llama3.2:1b`
  (environ 2 Go) ; trois appels au modèle par demande ; la réponse rédigée
  arrive quelques secondes après les formules ; le jeu
  `ai/data/eval/cas_conversation.csv` a servi à régler la consigne de
  compréhension, son score n'est donc pas une mesure indépendante.
- À revoir si : la latence devient gênante (réponse en flux, GPU), ou si un
  autre modèle fait mieux au benchmark : il suffit de changer `AI_MODEL` et de
  relancer l'évaluation.
