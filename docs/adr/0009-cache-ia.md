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

Le cache est généré avec `qwen2.5:3b`, le modèle retenu par l'équipe Data, pour
le chat comme pour la recommandation. Il reste local et gratuit (ADR 0004) ; en
développement, le modèle par défaut ne change pas.

Comparaison du 2026-11-30 avec `llama3.2:1b`, sur les 37 cas de
`ai/data/eval/cas_boutiques.csv` absents du prompt (jeux d'entraînement et de
test confondus : ce n'est pas une évaluation indépendante) :

| Modèle      | Erreur moyenne par note | Formule pertinente en 1re position | Dans les 3 premières |
| ----------- | ----------------------- | ---------------------------------- | -------------------- |
| llama3.2:1b | 1,42 / 10               | 14 / 37                            | 28 / 37              |
| qwen2.5:3b  | 1,43 / 10               | 17 / 37                            | 26 / 37              |

Les scores globaux sont proches. Le choix repose sur la relecture des demandes de
démonstration, où `qwen2.5:3b` donne des notes et des phrases plus cohérentes.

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
AI_CACHE_RECORD=1 AI_MODEL=qwen2.5:3b RECO_MODEL=qwen2.5:3b npm run start -w api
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
