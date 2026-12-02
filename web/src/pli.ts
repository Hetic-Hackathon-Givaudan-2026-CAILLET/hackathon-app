// Contenu secondaire replié : la page reste lisible, tout reste à un clic.
// L'ouverture survit aux redessins de la page.
const ouverts = new Set<string>();

export const pli = (id: string, titre: string, contenu: string) =>
  `<details class="pli" data-pli="${id}"${ouverts.has(id) ? ' open' : ''}><summary>${titre}</summary><div class="pli-corps">${contenu}</div></details>`;

export function noterPli(el: HTMLDetailsElement) {
  const id = el.dataset.pli;
  if (!id) return;
  if (el.open) ouverts.add(id);
  else ouverts.delete(id);
}
