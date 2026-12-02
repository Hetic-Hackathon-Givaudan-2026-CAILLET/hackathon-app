// db/init/ n'est joué que sur une base vide. Les ajouts arrivés après sont
// rejoués ici au démarrage, pour la base locale comme pour la base en ligne
// (ADR 0011). Seuls des scripts rejouables, qui ne font qu'ajouter, ont leur
// place dans cette liste.
import { readFile } from 'node:fs/promises';
import { db } from './db.js';

const SCRIPTS = ['007-retours-demo.sql', '008-catalogue-parfums.sql'];

export async function migrer() {
  for (const nom of SCRIPTS) {
    try {
      await db.query(
        await readFile(
          new URL(`../../db/init/${nom}`, import.meta.url),
          'utf8',
        ),
      );
    } catch (err) {
      // Le reste du site reste utilisable : seuls les échantillons en dépendent
      console.error(`Mise à jour de la base impossible (${nom}) :`, err);
    }
  }
}
