# 0009. Rejouer en ligne des réponses du modèle enregistrées à l'avance

- Statut : proposée
- Date : 2026-11-30
- Décideurs : équipe projet

## Contexte

Aucun modèle n'est hébergé en ligne (ADR 0008) et le budget est nul (ADR 0004).
La démonstration doit pourtant montrer des réponses réelles du modèle.

## Options

1. API d'IA hébergée : réponses en direct, mais données envoyées à un tiers et
   quota ; le cours écarte les API commerciales.
2. Réponses écrites à la main : peu fidèles au comportement du modèle.
3. Cache de réponses réelles enregistrées avec le modèle local : fidèle et sans
   service tiers, mais limité aux demandes préparées.

## Décision

Nous choisissons l'option 3.

- Où : `api/cache/reponses-ia.json`, versionné, copié dans l'image et chargé au
  démarrage. Il est lu quand `AI_BASE_URL` n'est pas définie.
- Clé : SHA-256 du nom du modèle, du prompt (consigne et exemples) et du dernier
  message normalisé (casse, accents, ponctuation et espaces ignorés).
- Valeur : réponse, modèle, empreinte du prompt, date de génération et demande.
- Remplissage : par script, avec le vrai modèle. Les réponses ne sont jamais
  modifiées à la main.
- Transparence : l'API indique l'origine de chaque réponse du modèle (`source` :
  `cache` ou `direct`, avec le modèle et la date) et signale une demande absente
  (`horsCache`). Le contrat est décrit dans [openapi.yaml](../../openapi.yaml).
- Interface : l'origine des réponses est dite dans la page « À propos » ; le
  bandeau et les mentions sous les réponses ont été retirés à la demande de
  l'équipe produit (US-49). Message hors démo avec des phrases à essayer, phrases
  préparées cliquables près des champs de saisie.
- Entrées : 18 messages de démonstration (8 demandes, 3 demandes modifiées, 4
  questions sur une sélection, 2 questions générales, 1 salutation), dans
  `api/cache/parcours-demo.json`, lu à la fois par le site et par le script. Ils
  demandent 42 réponses du modèle.
- Demande modifiée : le visiteur ajoute des mots préparés à sa propre phrase,
  qui est relue en entier. Une phrase réécrite autrement sort de la
  démonstration.

Le 2026-12-01, le nom du modèle a été ajouté à la clé par un script temporaire,
sans changer les réponses. Le même jour, le cache est passé de plus de 200
réponses à 36 : seuls les messages les plus cohérents à la relecture sont gardés.
Puis le parcours du test utilisateur a été ajouté, sans changer les réponses
déjà enregistrées.

## Modèle utilisé pour le cache

Le cache est généré avec le modèle unique de l'application, `qwen2.5:3b`
(ADR 0010). Il couvre les trois appels de l'assistant : comprendre le message,
lire la demande et rédiger la réponse. Quand une réponse manque, les secours de
l'ADR 0010 (règles, mots-clés, réponse écrite par le code) prennent le relais.

## Générer le cache

Les demandes sont listées dans `api/cache/parcours-demo.json`. Télécharger le
modèle (`ollama pull qwen2.5:3b`). Avec Ollama lancé,
la base locale prête et `api/.env` renseigné, depuis la racine :

```sh
npm run build -w api
rm -f api/cache/reponses-ia.json
```

Dans un premier terminal, démarrer l'API en mode enregistrement (arrêter
`npm run dev` avant) :

```sh
AI_CACHE_RECORD=1 AI_MODEL=qwen2.5:3b npm run start -w api
```

Dans un second :

```sh
npm run cache:generer -w api
npx prettier --write api/cache
```

Relire ensuite `api/cache/relecture.md` dans la pull request. Régénérer après tout
changement de modèle, de prompt, de vocabulaire en base ou de liste de demandes.

Pour essayer le cache sans modèle : `AI_BASE_URL= npm run start -w api`.

## Conséquences

- Positives : réponses réelles du modèle en ligne, instantanées, gratuites et
  reproductibles.
- Négatives, à accepter : peu de demandes sont couvertes ; ce n'est pas une IA
  en direct ; seules les demandes
  préparées en profitent ; les erreurs du modèle sont rejouées telles quelles.
- À revoir si : un modèle peut être hébergé, ou une API hébergée est autorisée.
