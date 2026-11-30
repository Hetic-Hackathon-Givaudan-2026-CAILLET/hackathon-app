// Cache de réponses réelles du modèle (ADR 0009). Sans AI_BASE_URL, l'API rejoue
// les réponses enregistrées au lieu d'appeler un modèle.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ChatMessage } from './ai.js';

const FICHIER = fileURLToPath(
  new URL('../cache/reponses-ia.json', import.meta.url),
);

type Entree = { modele: string; demande: string; reponse: string };

const entrees: Record<string, Entree> = existsSync(FICHIER)
  ? JSON.parse(readFileSync(FICHIER, 'utf8'))
  : {};

// Majuscules, accents, ponctuation et espaces ne comptent pas
const normaliser = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// La clé couvre le prompt (consigne et exemples) et le dernier message,
// normalisé : un prompt modifié invalide ses réponses
function cle(messages: ChatMessage[]) {
  const prompt = messages.slice(0, -1);
  const demande = normaliser(messages.at(-1)!.content);
  return createHash('sha256')
    .update(JSON.stringify([prompt, demande]))
    .digest('hex');
}

export const lireCache = (messages: ChatMessage[]): string | undefined =>
  entrees[cle(messages)]?.reponse;

export function enregistrer(
  messages: ChatMessage[],
  modele: string,
  reponse: string,
) {
  entrees[cle(messages)] = {
    modele,
    demande: messages.at(-1)!.content,
    reponse,
  };
  writeFileSync(FICHIER, `${JSON.stringify(entrees, null, 2)}\n`);
}
