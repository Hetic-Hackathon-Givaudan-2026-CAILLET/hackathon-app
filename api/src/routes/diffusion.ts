import { Router } from 'express';
import { db } from '../db.js';
import { HttpError } from '../http.js';

export const diffusion = Router();

// Public : valeurs SIMULÉES qui servent à estimer les quantités (ADR 0011)
diffusion.get('/diffusion', async (_req, res) => {
  const { rows } = await db.query(
    `SELECT surface_par_diffuseur_m2 AS "surfaceParDiffuseur",
            ml_par_jour_min::float8 AS "mlParJourMin",
            ml_par_jour_max::float8 AS "mlParJourMax",
            jours_par_mois AS "joursParMois",
            prix_eur_litre::float8 AS "prixLitre"
     FROM diffusion_reference WHERE id = 1`,
  );
  if (!rows.length) throw new HttpError(503, 'Valeurs de diffusion absentes');
  res.json({ ...rows[0], simule: true });
});
