-- Kit d'échantillons et valeurs de diffusion (ADR 0011).
-- Ce script ne fait qu'ajouter et peut être rejoué : l'API le joue à chaque
-- démarrage, pour les bases déjà créées (db/data en local, Neon en ligne).

-- Valeurs SIMULÉES pour la démonstration : aucune ne vient de Givaudan ni d'un
-- fabricant de diffuseurs. Le site le dit partout où il les utilise.
CREATE TABLE IF NOT EXISTS diffusion_reference (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  surface_par_diffuseur_m2 INTEGER NOT NULL CHECK (surface_par_diffuseur_m2 > 0),
  ml_par_jour_min NUMERIC(5, 2) NOT NULL CHECK (ml_par_jour_min > 0),
  ml_par_jour_max NUMERIC(5, 2) NOT NULL,
  jours_par_mois SMALLINT NOT NULL CHECK (jours_par_mois BETWEEN 1 AND 31),
  prix_eur_litre NUMERIC(8, 2) NOT NULL CHECK (prix_eur_litre > 0),
  CHECK (ml_par_jour_max >= ml_par_jour_min)
);

INSERT INTO diffusion_reference VALUES (1, 60, 1.50, 2.50, 26, 180)
ON CONFLICT (id) DO NOTHING;

CREATE SEQUENCE IF NOT EXISTS sample_kit_reference_seq START 100;

-- Kit d'échantillons à sentir, demandé par un visiteur (données fictives)
CREATE TABLE IF NOT EXISTS sample_kits (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE
    DEFAULT 'ECH-' || nextval('sample_kit_reference_seq'),
  customer_id UUID NOT NULL REFERENCES customers (id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'requested'
    CHECK (status IN ('requested', 'shipped', 'received')),
  boutique TEXT NOT NULL,
  adresse TEXT NOT NULL,
  email TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS sample_kit_items (
  kit_id BIGINT NOT NULL REFERENCES sample_kits (id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products (id),
  PRIMARY KEY (kit_id, product_id)
);
