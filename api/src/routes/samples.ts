import { Router } from 'express';
import { customerId } from '../customer.js';
import { db } from '../db.js';
import { asObject, HttpError, optText, type Json } from '../http.js';

// Kit d'échantillons à sentir (ADR 0011). Démonstration : rien n'est expédié.
export const samples = Router();

const STATUTS = ['requested', 'shipped', 'received'];
const KIT_MAX = 3;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Un kit vu par le front : `id` est le numéro affiché (ECH-100)
const SELECT = `SELECT k.reference AS id, k.status, k.boutique, k.adresse,
  k.email, k.created_at AS "createdAt", k.received_at AS "receivedAt",
  json_agg(i.product_id ORDER BY i.product_id) AS items
  FROM sample_kits k JOIN sample_kit_items i ON i.kit_id = k.id
  WHERE k.customer_id = $1`;
const GROUP = 'GROUP BY k.id ORDER BY k.created_at DESC, k.id DESC';

async function kit(client: string, reference: string) {
  const { rows } = await db.query(`${SELECT} AND k.reference = $2 ${GROUP}`, [
    client,
    reference,
  ]);
  return rows[0];
}

function requis(body: Json, key: string, max: number) {
  const valeur = optText(body, key, max);
  if (!valeur) throw new HttpError(400, `${key} : champ obligatoire`);
  return valeur;
}

samples.get('/samples', async (_req, res) => {
  const { rows } = await db.query(`${SELECT} ${GROUP}`, [customerId(res)]);
  res.json(rows);
});

// Seuls le nom de la boutique, une adresse et un courriel sont demandés
samples.post('/samples', async (req, res) => {
  const body = asObject(req.body);
  const boutique = requis(body, 'boutique', 120);
  const adresse = requis(body, 'adresse', 200);
  const email = requis(body, 'email', 200);
  if (!EMAIL.test(email)) {
    throw new HttpError(400, 'email : adresse invalide');
  }
  const { items } = body;
  if (!Array.isArray(items) || items.some((i) => typeof i !== 'string')) {
    throw new HttpError(400, 'items : liste de parfums attendue');
  }
  const ids = [...new Set(items as string[])];
  if (!ids.length || ids.length > KIT_MAX) {
    throw new HttpError(400, `items : 1 à ${KIT_MAX} parfums`);
  }
  const known = await db.query(
    'SELECT id FROM products WHERE active AND id = ANY($1)',
    [ids],
  );
  if (known.rowCount !== ids.length) {
    throw new HttpError(400, 'Parfum inconnu dans le kit');
  }

  const client = await db.connect();
  let reference: string;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO sample_kits (customer_id, boutique, adresse, email)
       VALUES ($1, $2, $3, $4) RETURNING id, reference`,
      [customerId(res), boutique, adresse, email],
    );
    for (const id of ids) {
      await client.query(
        'INSERT INTO sample_kit_items (kit_id, product_id) VALUES ($1, $2)',
        [rows[0].id, id],
      );
    }
    await client.query('COMMIT');
    reference = rows[0].reference;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  res.status(201).json(await kit(customerId(res), reference));
});

// Démonstration : l'étape se change à la main, comme pour les commandes
samples.patch('/samples/:reference/status', async (req, res) => {
  const { status } = asObject(req.body);
  if (typeof status !== 'string' || !STATUTS.includes(status)) {
    throw new HttpError(400, 'Statut inconnu');
  }
  const { rowCount } = await db.query(
    `UPDATE sample_kits SET status = $3,
       received_at = CASE WHEN $3 = 'received' THEN now() END
     WHERE customer_id = $1 AND reference = $2`,
    [customerId(res), req.params.reference, status],
  );
  if (!rowCount) throw new HttpError(404, 'Kit introuvable');
  res.json(await kit(customerId(res), req.params.reference));
});
