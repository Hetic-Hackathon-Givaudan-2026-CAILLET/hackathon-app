import { enregistrer, infoCache, lireCache } from './cache.js';
import {
  AI_API_KEY,
  AI_BASE_URL,
  AI_CACHE_RECORD,
  AI_MODEL,
} from './config.js';
import { HttpError } from './http.js';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

// D'où viennent les réponses : un modèle appelé en direct, ou le cache
export const AI_SOURCE = AI_BASE_URL ? 'direct' : 'cache';

// Origine affichée avec chaque réponse du modèle : le front ne la devine pas
export const origine = () => ({
  source: AI_SOURCE,
  modele: AI_MODEL,
  date: AI_BASE_URL ? undefined : infoCache().date,
});

// Même chose pour une recommandation, où `modele` désigne déjà le modèle de
// classement de l'équipe Data
export const origineLecture = () => {
  const { modele, ...reste } = origine();
  return { ...reste, modele_langage: modele };
};

// Demande absente du cache : un cas prévu, pas une erreur du serveur
export class HorsCache extends HttpError {
  constructor() {
    super(502, 'Aucune réponse préparée pour cette demande');
  }
}

export function journaliser(contexte: string, err: unknown) {
  if (err instanceof HorsCache) console.info(`${contexte} : hors cache`);
  else console.warn(`${contexte} :`, err);
}

// Schéma JSON imposé à la réponse (structured outputs) : le modèle ne peut
// renvoyer que les champs et les valeurs prévus
export type JsonSchema = { name: string; schema: Record<string, unknown> };

type Options = {
  // Réponse en JSON libre (json_object)
  json?: boolean;
  // Réponse conforme à ce schéma (json_schema) ; prioritaire sur `json`
  schema?: JsonSchema;
  // Longueur maximale de la réponse, en tokens : borne aussi le temps d'attente
  maxTokens?: number;
  timeoutMs?: number;
  model?: string;
};

// Appel à une API de chat compatible OpenAI : Ollama, Mistral, OpenAI…
// Seule la configuration (api/.env) change d'un fournisseur à l'autre.
// Un seul modèle (AI_MODEL) sert à toute l'application (ADR 0010).
export async function complete(
  messages: ChatMessage[],
  {
    json = false,
    schema,
    maxTokens,
    timeoutMs = 60_000,
    model = AI_MODEL,
  }: Options = {},
): Promise<string> {
  const format = schema
    ? {
        type: 'json_schema',
        json_schema: { name: schema.name, strict: true, schema: schema.schema },
      }
    : json
      ? { type: 'json_object' }
      : undefined;
  if (!AI_BASE_URL) {
    const connue = lireCache(messages, model);
    if (connue === undefined) throw new HorsCache();
    return connue;
  }
  let response: Response;
  try {
    response = await fetch(`${AI_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${AI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        messages,
        // Réponses reproductibles : un petit modèle local est plus fiable sans hasard
        temperature: 0,
        ...(maxTokens && { max_tokens: maxTokens }),
        ...(format && { response_format: format }),
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    console.error('IA injoignable :', err);
    throw new HttpError(502, "L'assistant est indisponible");
  }
  if (!response.ok) {
    console.error(`IA : ${response.status} ${await response.text()}`);
    throw new HttpError(502, "L'assistant est indisponible");
  }
  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') {
    throw new HttpError(502, "Réponse de l'assistant inexploitable");
  }
  if (AI_CACHE_RECORD) enregistrer(messages, model, content);
  return content;
}
