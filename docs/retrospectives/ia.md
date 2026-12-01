# Rétrospective : l'IA

- Équipe : 12
- Auteurs : Enzo et Lyes

## Ce que j'ai appris

Faits observés sur le modèle du produit :

- Comparaison du 30/11 sur 37 cas annotés (version de l'ADR 0009 fusionnée avec
  #51, commit `485bfd0`) : `qwen2.5:3b` place plus souvent que `llama3.2:1b` une
  formule pertinente en tête (17 contre 14), mais moins souvent dans les trois
  premières (26 contre 28). Leur erreur moyenne est presque identique (1,43 et
  1,42 sur 10). La relecture des phrases de démo les a départagés.
- « plus de bois » a été compris comme un retrait du bois ; la phrase préparée
  est devenue sans ambiguïté.
- Le mot « épicerie » déclenchait le mot-clé « épicée » dans l'ancien front.
- Aux questions sur une sélection, `qwen2.5:3b` a inventé ou confondu des faits.
  Par exemple, il a désigné Grenadine mandarin comme première formule, avec 10
  sur 10 en chaleur, alors que Blueberry muffin était en tête. C'est désormais le
  code qui répond à ces questions
  ([ADR 0010](../adr/0010-modele-unique.md)).
- Certaines explications étaient mal formées (« frasére », « elle est
  fraîcheur ») : un filtre les remplace par une phrase produite par le code, sans
  pour autant tout détecter.

En conclusion, le modèle a bien quelques lacunes, mais je pense honnêtement que
`qwen2.5:3b` est le mieux adapté à notre projet. Les mesures ne le placent pas
devant `llama3.2:1b` sur tous les critères, mais il met plus souvent une formule
pertinente en première position.

**Sur le prompt.** La consigne donnée au modèle influence ses réponses : avant
l'intégration du modèle unique, une phrase de plus dans la version TypeScript
donnait des notes un peu différentes de celles de la version Python
([documentation du service Data](../../ai/README.md)). Après un changement de
consigne, il faut aussi régénérer le cache
([ADR 0009](../adr/0009-cache-ia.md)).

**Sur les données et l'évaluation.** Le modèle ne choisit pas la formule : il
note la demande, puis un calcul compare ces notes aux profils de 13 formules
([ADR 0007](../adr/0007-recommandation-givaudan.md)). La qualité du résultat
dépend donc aussi de ces profils, et certaines notes qui servent à les construire
sont des choix de l'équipe qu'un parfumeur doit encore valider. Sur
[14 boutiques de test](../../ai/reports/evaluation_test.md), le service de
l'équipe Data place une formule pertinente dans les trois premières dans 64 % des
cas, contre 57 % avec des mots-clés sans IA. En première position, les deux
obtiennent 43 %. Le gain reste donc modeste et mesuré sur un petit échantillon.

## Ce que j'ai construit pour la Data/IA, ou avec elle

L'équipe Data a développé et amélioré l'IA. En tant que tech-leads, nous avons
travaillé sur son intégration dans l'application :

- le déploiement : une image de production unique sur Render, configurée par des
  variables d'environnement, avec la base de données chez Neon
  ([ADR 0008](../adr/0008-deploiement.md)) ;
- le [contrat d'API](../../openapi.yaml), qui décrit les routes et la façon dont
  l'API indique l'origine des réponses du modèle ;
- un cache de réponses réelles, rempli par un script
  (`api/scripts/generer-cache.ts`), qui permet d'indiquer l'origine des réponses
  du modèle. Sa clé a changé deux fois : l'indice du front en a été retiré, car
  une saisie différente faisait manquer la réponse, puis le nom du modèle y a été
  ajouté. Le cache contient 36 réponses du modèle, pour 16 messages de
  démonstration ;
- l'intégration de l'assistant proposé par l'équipe Data.

## Mes nouvelles compétences en IA

Grâce à l'intégration de l'IA réalisée avec l'équipe Data, j'ai pu comprendre
comment une IA s'intègre dans une application et découvrir différents modèles,
comme Llama et Qwen. Il y a deux semaines, nous ne savions pas du tout le faire.
Grâce à l'aide de l'équipe Data, nous avons pu nous en sortir assez facilement.

**Intégrer une IA dans un projet.** Nous avons appris que le modèle n'est qu'une
partie de l'application. L'API l'appelle par une interface compatible OpenAI, et
son adresse comme son nom viennent de variables d'environnement
([ADR 0002](../adr/0002-fournisseur-ia.md)). Dans la recommandation, il traduit
la demande en cinq notes et le code classe les formules
([ADR 0010](../adr/0010-modele-unique.md)). Il faut aussi prévoir les cas où le
modèle ne répond pas ou se trompe, avec des solutions de secours dans le code, et
la manière de le remplacer en ligne, ici par un cache.

**Guider l'IA avec des fichiers Markdown.** Nous avons appris à utiliser des
fichiers `.md` pour guider notre assistant. Les ADR, qui gardent les décisions du
projet, et [AGENTS.md](../../AGENTS.md) ont permis de le guider de façon plus
cohérente.

## L'IA dans de futurs projets

Je pense que l'IA apporte un réel atout au projet, car elle permet de comprendre
le besoin que le client exprime avec ses propres mots, puis de l'ajuster si
nécessaire. Sans elle, le projet aurait été beaucoup plus difficile à réaliser et
n'aurait pas offert la même expérience.

**Quand elle ne vaut pas son coût.** Elle n'est pas le bon outil pour ce qu'un
calcul simple fait de façon exacte. Dans notre projet, c'est le code qui répond
aux questions sur les prix, les ingrédients et les comparaisons, et les curseurs
recalculent la sélection sans modèle. Son hébergement compte aussi : avec notre
budget de 0 €, le cache ne fournit des réponses du modèle que pour les demandes
préparées. Pour un produit qui doit répondre librement en ligne, je prévoirais le
budget d'hébergement avant de choisir d'utiliser une IA.

## L'IA pour coder

Outil : Claude Code, guidé par [AGENTS.md](../../AGENTS.md).

**Ce qui a marché**, d'après les contrôles exécutés :

- rejouer toutes les demandes préparées sans modèle et comparer les réponses,
  puis les tester en majuscules, sans accents et sans ponctuation ;
- faire tourner le front dans un navigateur simulé, ce qui a révélé que « Suivi
  des commandes » pouvait être vide à la première visite.

**Ce qui a échoué.** Quand notre demande n'était pas assez cadrée, l'assistant
prenait trop d'initiatives en modifiant des éléments. Lorsqu'on lui laissait trop
de liberté, il cherchait à approfondir trop vite au lieu de procéder par étapes.

Par exemple, le 30/11, pour préparer la démo, nous avons demandé un bon nombre de
questions en cache afin d'être assez libres dans nos saisies, sans fixer de
limite. L'assistant a vu beaucoup trop grand : le cache est passé de 140 réponses
(#51) à 260 (commit `9cbbcaa`), un volume bien trop coûteux en temps pour une
simple démo. Le 01/12, nous l'avons limité aux parcours de démonstration, soit
16 messages et 36 réponses du modèle. Nous en retenons qu'il faut fixer les
parcours et le nombre d'entrées avant de lancer la génération.

## Les risques à surveiller, en tech-lead

Il faudrait mettre en place une meilleure gestion de GitHub, car son utilisation
peut être compliquée pour certaines personnes du groupe. De plus, il arrive que
l'IA soit utilisée sans que l'on sache pour autant ce qui a été modifié dans le
code.

**Ce que nous avons observé.** L'équipe Data a modifié des fichiers sans pouvoir
expliquer ce qui avait changé, ni quels fichiers étaient concernés. Nous avons
utilisé l'IA pour retrouver les modifications, puis les comprendre.

**La règle à mettre en place.** Chaque modification passe par une pull request
dont la description liste les fichiers modifiés et explique les changements.
Avant la fusion, son auteur doit pouvoir les expliquer à la personne qui relit,
même si une IA l'a aidé à les écrire.
