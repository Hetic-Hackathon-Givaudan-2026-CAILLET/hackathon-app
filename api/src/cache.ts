// Cache de réponses réelles du modèle (ADR 0009). Sans AI_BASE_URL, l'API rejoue
// les réponses enregistrées au lieu d'appeler un modèle.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { ChatMessage } from './ai.js';

const FICHIER = fileURLToPath(
  new URL('../cache/reponses-ia.json', import.meta.url),
);

type Entree = {
  modele: string;
  // Empreinte du prompt (consigne et exemples) qui a produit la réponse
  prompt: string;
  // Jour de génération, AAAA-MM-JJ
  date: string;
  demande: string;
  reponse: string;
};

const entrees: Record<string, Entree> = existsSync(FICHIER)
  ? JSON.parse(readFileSync(FICHIER, 'utf8'))
  : {};

// Date des réponses enregistrées, affichée sur le site
export const infoCache = () => {
  const dates = Object.values(entrees).map((e) => e.date);
  return { date: dates.sort().at(-1) };
};

const empreinte = (valeur: unknown) =>
  createHash('sha256').update(JSON.stringify(valeur)).digest('hex');

// Majuscules, accents, ponctuation et espaces ne comptent pas
const normaliser = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// La clé couvre le modèle, le prompt (consigne et exemples) et le dernier
// message normalisé : changer l'un des trois invalide la réponse (ADR 0009)
function cle(messages: ChatMessage[], modele: string) {
  const prompt = messages.slice(0, -1);
  const demande = normaliser(messages.at(-1)!.content);
  return empreinte([modele, prompt, demande]);
}

export const lireCache = (
  messages: ChatMessage[],
  modele: string,
): string | undefined => entrees[cle(messages, modele)]?.reponse;

export function enregistrer(
  messages: ChatMessage[],
  modele: string,
  reponse: string,
) {
  entrees[cle(messages, modele)] = {
    modele,
    prompt: empreinte(messages.slice(0, -1)).slice(0, 12),
    date: new Date().toISOString().slice(0, 10),
    demande: messages.at(-1)!.content,
    reponse,
  };
  writeFileSync(FICHIER, `${JSON.stringify(entrees, null, 2)}\n`);
}
