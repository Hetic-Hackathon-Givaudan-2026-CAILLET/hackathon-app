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

Nous choisissons l'option 3. Sans `AI_BASE_URL`, l'API lit
`api/cache/reponses-ia.json` (versionné, copié dans l'image). La clé est le
SHA-256 du prompt (consigne et exemples) et du texte saisi, normalisé (casse,
accents, ponctuation et espaces ignorés). Chaque entrée garde le nom du modèle,
qui ne fait pas partie de la clé : le fichier est régénéré en entier quand le
modèle change. Les réponses ne sont pas modifiées à la main. L'API indique leur
origine (`source` : `cache` ou `direct`) et le site l'affiche. Une demande non
préparée est analysée par mots-clés, et le site le signale.

## Modèle utilisé pour le cache

Le cache est généré avec le modèle unique de l'application, `qwen2.5:3b`
(ADR 0010). Il couvre les trois appels de l'assistant : comprendre le message,
lire la demande et rédiger la réponse. Quand une réponse manque, les secours de
l'ADR 0010 (règles, mots-clés, réponse écrite par le code) prennent le relais.

## Générer le cache

Les demandes sont listées dans `api/cache/demandes-demo.json`. Télécharger le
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
- Négatives, à accepter : ce n'est pas une IA en direct ; seules les demandes
  préparées en profitent ; les erreurs du modèle sont rejouées telles quelles.
- À revoir si : un modèle peut être hébergé, ou une API hébergée est autorisée.
