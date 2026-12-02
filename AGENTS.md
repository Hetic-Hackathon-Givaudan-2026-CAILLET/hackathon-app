# AGENTS.md

Application de démonstration : front web (Vite), API Node.js (Express), base PostgreSQL 17 et un seul modèle de langage local via Ollama (`qwen2.5:3b`, ADR 0010). Le guide d'installation complet est dans [README.md](README.md).

## Décisions déjà prises (ADR)

Les décisions d'architecture sont dans `docs/adr/`. Les citer (par numéro) quand on répond à « quelles décisions ce dépôt a-t-il déjà prises ? ». Ne pas les contredire sans proposer un nouvel ADR (modèle : `docs/adr/0000-modele.md`).

- [ADR 0001](docs/adr/0001-postgresql.md) : PostgreSQL 17 lancé par Compose, schéma et données initiales versionnés dans `db/init/`.
- [ADR 0002](docs/adr/0002-fournisseur-ia.md) : API de chat compatible OpenAI, avec Ollama en local. URL, modèle et clé éventuelle viennent des variables d'environnement, jamais codés en dur.
- [ADR 0003](docs/adr/0003-stack-applicative.md) : Node.js 24, TypeScript, Express (API) et Vite (front). ESLint, Prettier et la CI garantissent un style commun.
- [ADR 0004](docs/adr/0004-budget-zero.md) : budget à zéro, aucun service payant. Les questions envoyées à l'IA ne quittent pas la machine sans décision explicite.
- [ADR 0005](docs/adr/0005-perimetre-exclu.md) : hors périmètre, authentification et RAG (titre), limitation de débit, tests fonctionnels automatisés et service Python `ai/` dans l'application principale. Son exclusion du déploiement est remplacée par l'ADR 0008.
- [ADR 0006](docs/adr/0006-environnement-dev-container.md) : dev container avec Docker Compose.
- [ADR 0007](docs/adr/0007-recommandation-givaudan.md) (proposée) : recommandation Givaudan portée en TypeScript dans l'API (`api/src/reco.ts`), données exportées de `ai/` vers `db/init/005-006` par `python -m reco.exporter_sql`.
- [ADR 0008](docs/adr/0008-deploiement.md) (proposée) : une image (`Dockerfile`) sur Render, déployée depuis `main`, base PostgreSQL chez Neon.
- [ADR 0009](docs/adr/0009-cache-ia.md) (proposée) : en ligne, les réponses du modèle sont rejouées depuis `api/cache/reponses-ia.json`, jamais modifiées à la main, et leur origine est affichée.
- [ADR 0010](docs/adr/0010-modele-unique.md) (proposée) : un seul modèle de langage (`AI_MODEL`, `qwen2.5:3b`) qui comprend, lit et répond (`api/src/assistant.ts`, routes `/api/assistant`) ; le calcul choisit les formules. Remplace `llama3.2:1b` des ADR 0002 et 0004 et `RECO_MODEL` de l'ADR 0007.
- [ADR 0011](docs/adr/0011-echantillons-et-estimation.md) (proposée) : kit d'échantillons, quantités estimées avec des valeurs de diffusion simulées, et `db/init/007` rejoué par l'API au démarrage.
- [ADR 0012](docs/adr/0012-curseurs-adjectifs.md) (proposée) : trois curseurs d'adjectifs opposés parmi six, traduits dans le front en décalage des 5 notes (`web/src/curseurs.ts`).
- [ADR 0013](docs/adr/0013-catalogue-parfums.md) (proposée) : les cartes proposent les 18 parfums du catalogue de l'équipe, classés dans le front sur leurs six axes (`web/src/classement.ts`) ; `db/init/008` est rejoué par l'API au démarrage. Remplace, pour ce qui est proposé, les formules Givaudan de l'ADR 0007.

Le contrat de l'API est `openapi.yaml` : le mettre à jour avec les routes.

## Structure

- `api/` : API Express en TypeScript (`api/src/index.ts`).
- `web/` : front Vite en TypeScript.
- `db/init/` : scripts SQL joués au premier démarrage de la base (`001-schema.sql`, `002-seed.sql`, …). `006-givaudan-seed.sql` est généré depuis `ai/`, ne pas le modifier à la main. `007-retours-demo.sql` et `008-catalogue-parfums.sql`, qui ne font qu'ajouter ou mettre à jour, sont aussi rejoués au démarrage de l'API (ADR 0011, 0013). `db/data/` contient les données locales et est ignoré par git.
- `ai/` : service Python, hors de l'application principale (ADR 0005).
- `compose.yaml` : stack de développement (`dev` et `db`).
- `Dockerfile` : image de production, dont l'API sert aussi `web/dist`.
- `api/cache/` : réponses enregistrées du modèle et parcours de démonstration (ADR 0009).

## Commandes

Elles se lancent dans le dev container, à la racine, et une à la fois.

- `npm run dev` : API et front.
- `npm run build` : compilation des workspaces.
- `npm run lint` : ESLint.
- `npm run format:check` / `npm run format` : Prettier.
- `npm run cache:generer -w api` : enregistre les réponses du modèle (procédure dans l'ADR 0009), à refaire après un changement de prompt, de modèle ou de données.
- `npm run evaluer -w api` : mesure l'assistant (ADR 0010).

## Conventions

- Code en TypeScript, fins de ligne LF.
- Lint et format sont appliqués par le hook `pre-commit` (husky, lint-staged). Lancer `npm run lint` et `npm run format:check` avant de proposer un changement.
- Ne pas ajouter de dépendance payante ni d'appel à un service externe.
- Modifier le schéma ou les données de test dans `db/init/`. Ces scripts ne rejouent que si `db/data` est vide.

## Git

- Branche d'intégration : `develop`. Travailler sur des branches `feature/...`.
- `develop` rejoint `main` par pull request ; `main` est la branche à déployer (ADR 0008).
- Jalons livrés avec un tag ; `m3` se pose sur `main`, sur le commit en production.
