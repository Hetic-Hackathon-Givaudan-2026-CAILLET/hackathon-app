import { enregistrer, lireCache } from './cache.js';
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

// Appel à une API de chat compatible OpenAI : Ollama, Mistral, OpenAI…
// Seule la configuration (api/.env) change d'un fournisseur à l'autre.
export async function complete(
  messages: ChatMessage[],
  {
    json = false,
    timeoutMs = 60_000,
    model = AI_MODEL,
    // Texte saisi par le visiteur, qui identifie la demande dans le cache
    demande = messages.at(-1)!.content,
  } = {},
): Promise<string> {
  if (!AI_BASE_URL) {
    const connue = lireCache(messages, demande);
    if (connue === undefined) {
      throw new HttpError(502, 'Aucune réponse préparée pour cette demande');
    }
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
        ...(json && { response_format: { type: 'json_object' } }),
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
  if (AI_CACHE_RECORD) enregistrer(messages, demande, model ?? '', content);
  return content;
}
