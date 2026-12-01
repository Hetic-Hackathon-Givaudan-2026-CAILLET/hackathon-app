import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Router } from 'express';
import { origine } from '../ai.js';

export const demo = Router();

// Parcours de démonstration préparés (ADR 0009) : le site les propose près des
// champs de saisie. `demandes` ouvrent une sélection, `ajustements` et `suites`
// (questions) la complètent, `questions` se posent avant toute sélection.
const parcours = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../cache/parcours-demo.json', import.meta.url)),
    'utf8',
  ),
) as {
  demandes: string[];
  // Ajustements préparés, par demande de départ
  ajustements: Record<string, string[]>;
  suites: string[];
  questions: string[];
};

// Public : indique au front si le modèle répond en direct ou depuis le cache
demo.get('/demo', (_req, res) => {
  res.json({ ...origine(), ...parcours });
});
