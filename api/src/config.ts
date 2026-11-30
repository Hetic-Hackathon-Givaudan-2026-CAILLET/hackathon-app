// En dev, la configuration vient de api/.env ; en production, de l'hébergeur.
// Ce module doit être importé avant tout code qui lit process.env.
try {
  process.loadEnvFile();
} catch {
  // Pas de .env : on garde l'environnement tel quel
}

// Un seul modèle de langage pour toute l'application (ADR 0010) : il lit les
// demandes, les comprend et y répond. qwen2.5:3b, choisi par le benchmark de
// l'équipe Data.
export const {
  DATABASE_URL,
  AI_BASE_URL,
  AI_MODEL = 'qwen2.5:3b',
  AI_API_KEY = '',
} = process.env;
// « 1 » : chaque réponse du modèle est ajoutée au cache (npm run cache:generer)
export const AI_CACHE_RECORD = process.env.AI_CACHE_RECORD === '1';
export const PORT = Number(process.env.PORT ?? 3000);
