import express from 'express';
import { fileURLToPath } from 'node:url';
import { complete } from './ai.js';
import { PORT } from './config.js';
import { customer } from './customer.js';
import { db } from './db.js';
import { errorHandler } from './http.js';
import { migrer } from './migrations.js';
import { assistant } from './routes/assistant.js';
import { catalog } from './routes/catalog.js';
import { demo } from './routes/demo.js';
import { diffusion } from './routes/diffusion.js';
import { me } from './routes/me.js';
import { orders } from './routes/orders.js';
import { recommandation } from './routes/recommandation.js';
import { samples } from './routes/samples.js';
import { shop } from './routes/shop.js';

const app = express();
app.use(express.json());

const production = process.env.NODE_ENV === 'production';

// En production, l'API sert aussi le front compilé (ADR 0008). En
// développement, c'est Vite qui s'en charge.
if (production) {
  app.use(
    express.static(fileURLToPath(new URL('../../web/dist', import.meta.url))),
  );
  // Démonstration réservée au développement : en ligne, elle montrerait à tous
  // les dernières questions
  app.use('/api/questions', (_req, res) => {
    res.status(404).json({ error: 'Route indisponible' });
  });
}

app.get('/api/health', async (_req, res) => {
  const { rows } = await db.query('SELECT version()');
  res.json({ status: 'ok', db: rows[0].version });
});

app.get('/api/questions', async (_req, res) => {
  const { rows } = await db.query(
    'SELECT * FROM questions ORDER BY id DESC LIMIT 10',
  );
  res.json(rows);
});

app.post('/api/questions', async (req, res) => {
  const question = String(req.body?.question ?? '').trim();
  if (!question) {
    res.status(400).json({ error: 'Question manquante' });
    return;
  }
  const answer = await ask(question);
  const { rows } = await db.query(
    'INSERT INTO questions (question, answer) VALUES ($1, $2) RETURNING *',
    [question, answer],
  );
  res.status(201).json(rows[0]);
});

// Catalogue : public. Le reste est rattaché au visiteur (en-tête X-Customer-Id)
app.use('/api', catalog, demo, diffusion, assistant, recommandation);
app.use('/api', customer, me, shop, orders, samples);

// Même appel pour Ollama, Mistral, OpenAI… : seule la configuration change
const ask = (question: string) =>
  complete([{ role: 'user', content: question }]);

// Doit rester après les routes
app.use(errorHandler);

await migrer();

// Sans adresse, Node écoute sur toutes les interfaces : joignable hors du conteneur
app.listen(PORT, () => console.log(`API sur http://localhost:${PORT}`));
