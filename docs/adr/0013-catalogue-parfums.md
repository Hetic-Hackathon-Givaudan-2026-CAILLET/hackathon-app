# ADR 0013 — Les parfums proposés viennent du catalogue de l'équipe

- Statut : proposée
- Date : 2 décembre 2026
- Remplace en partie : [ADR 0007](0007-recommandation-givaudan.md) (ce qui est proposé au visiteur)

## Contexte

L'équipe produit a fourni le catalogue des parfums : 18 fragrances (Vanille,
Caramel, Fève tonka, Figue, Cèdre, Santal, Ambre, Benjoin, Musc blanc, Fleur
d'oranger, Bergamote, Rose poudrée, Mandarine, Gingembre, Cannelle, Thé vert,
Menthe poivrée, Vétiver), chacune avec son nom, sa référence, sa description, sa
photo, son cadrage et sa position sur six axes (pétillant/apaisant,
chaleureux/raffiné, floral/gourmand, frais/boisé, léger/intense, doux/épicé).
Jusqu'ici, les cartes affichaient les 13 formules Givaudan de `ai/` (Blueberry
muffin, Mango peach…), dont les noms et les photos ne correspondaient pas à ce
que l'équipe attend (retours sur US-12 et US-13).

## Décision

- Les cartes proposent les 18 parfums du catalogue, avec leur vrai nom, leur
  description et leur photo, dans les cartes, le panier, les échantillons et le
  suivi.
- Le classement se fait dans le front (`web/src/classement.ts`). Le modèle de
  langage continue de noter la demande sur 5 notes (ADR 0010) et les curseurs de
  les ajuster (ADR 0012). Les notes sont traduites en position sur les six axes par
  `profil()` (`web/src/curseurs.ts`), la même lecture que les curseurs, puis on
  garde les trois parfums à l'écart moyen le plus faible sur les six axes.
- Les parfums et leurs six scores sont en base (`db/init/008-catalogue-parfums.sql`),
  rejoué au démarrage de l'API (`api/src/migrations.ts`). `GET /api/catalog` les
  renvoie avec leur position `v` sur les six axes.
- Les formules Givaudan (`006`) restent en base, sans position sur les axes : elles
  ne sont plus proposées, mais les commandes et kits déjà passés les retrouvent.
  L'API de classement des formules (`/api/recommandation`) reste en place : le
  front s'en sert encore pour les 5 notes.

## Conséquences

- Les noms et les photos sont ceux de l'équipe : plus de décalage entre le texte et
  l'image.
- Le classement est un choix de l'équipe, pas un calcul de parfumeur : les
  correspondances entre notes et axes sont à faire valider (comme dans l'ADR 0012).
- Les réponses enregistrées du modèle (ADR 0009) lisent toujours la demande en 5
  notes : elles restent valables. Seules les réponses rédigées qui citent des
  formules (questions sur « la première », prix) parlent de l'ancienne sélection.
- Les photos sont celles du catalogue fourni, sans autre source.
