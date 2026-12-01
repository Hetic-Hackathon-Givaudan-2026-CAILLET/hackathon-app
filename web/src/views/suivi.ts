import { catalog } from '../catalog';
import { photo } from '../components';
import { jourReception } from '../givaudan';
import { pli } from '../pli';
import { state } from '../state';
import type { KitStatus } from '../types';
import { esc } from '../util';

const ETAPES_KIT: [KitStatus, string, string][] = [
  ['requested', 'Demandé', 'Votre kit est en préparation'],
  ['shipped', 'Expédié', 'Votre kit est en route'],
  ['received', 'Reçu', 'Vos échantillons sont arrivés'],
];

function kits() {
  return state.kits
    .map((k) => {
      const rang = ETAPES_KIT.findIndex(([code]) => code === k.status);
      const recu = k.status === 'received';
      const parfums = k.items
        .map((id) => {
          const p = catalog.productsById[id];
          return `<li><span>${esc(p?.name ?? id)}</span>${
            recu && p
              ? state.cart[id]
                ? '<button class="btn ghost small" data-act="gocart">✓ Dans le panier</button>'
                : `<button class="btn small" data-act="add" data-id="${esc(id)}">Commander en volume</button>`
              : ''
          }</li>`;
        })
        .join('');
      const frise = ETAPES_KIT.map(([, libelle], i) => {
        const c = recu
          ? 'done' + (i === rang ? ' final' : '')
          : i < rang
            ? 'done'
            : i === rang
              ? 'cur'
              : 'todo';
        return `<li class="st ${c}"${i === rang ? ' aria-current="step"' : ''}><span class="dot"></span><span>${libelle}</span></li>`;
      }).join('');
      return `<article class="card order"><div class="status${recu ? ' good' : ''}"><h2>${ETAPES_KIT[rang][2]}</h2><p class="hint">Kit n° ${esc(k.id)} · ${esc(k.boutique)}${recu && k.receivedAt ? ` · reçu le ${jourReception(k.receivedAt)}` : ''}</p></div>
        <ol class="stepper ok kit-frise" aria-label="Étapes du kit">${frise}</ol><ul class="kit-parfums">${parfums}</ul>
        ${pli(`kit-${esc(k.id)}`, 'Démonstration : changer d’étape', `<div class="chips">${ETAPES_KIT.map(([code, libelle]) => `<button class="chip" data-act="kit-step" data-k="${esc(k.id)}" data-s="${code}" aria-pressed="${code === k.status}">${libelle}</button>`).join('')}</div>`)}</article>`;
    })
    .join('');
}

export function suivi() {
  const cards = state.orders
    .map((o) => {
      const s =
        catalog.statuses.find((x) => x.code === o.step) ?? catalog.statuses[0];
      const items = o.items
        .map((it) => photo(catalog.productsById[it.id]))
        .join('');
      const names = o.items
        .map((it) => `${esc(catalog.productsById[it.id].name)} × ${it.qty}`)
        .join(', ');
      const last = catalog.orderSteps.length - 1;
      const st = catalog.orderSteps
        .map((label, i) => {
          let c: string;
          if (s.mode === 'cancel') c = i === 0 ? 'done' : 'todo';
          else if (s.current === last)
            c = 'done' + (i === last ? ' final' : '');
          else c = i < s.current ? 'done' : i === s.current ? 'cur' : 'todo';
          return `<li class="st ${c}" ${c === 'cur' ? 'aria-current="step"' : ''}><span class="dot"></span><span>${label}</span></li>`;
        })
        .join('');
      return `<article class="card order"><div class="otop"><div class="items">${items}</div><div><h3>${names}</h3><p class="hint">Commande n° ${esc(o.id)}${o.demo ? ' · données fictives de démonstration' : ''}</p></div></div>
        <div class="status ${s.tone ?? ''}"><h2>${s.head}</h2><p class="muted">${s.detail}</p></div>
        <ol class="stepper ${s.mode}" aria-label="Étapes de la commande">${st}</ol>
        ${pli(`commande-${esc(o.id)}`, 'Démonstration : changer d’étape', `<div class="chips">${catalog.statuses.map((x) => `<button class="chip" data-act="step" data-o="${esc(o.id)}" data-k="${x.code}" aria-pressed="${x.code === o.step}">${x.label}</button>`).join('')}</div>`)}</article>`;
    })
    .join('');
  const vide =
    '<div class="card empty"><h2>Aucune commande</h2><button class="btn" data-act="newchat">Trouver une fragrance</button></div>';
  const echantillons = state.kits.length
    ? `<h2 class="suivi-titre">Mes échantillons</h2><div class="orders">${kits()}</div><h2 class="suivi-titre">Mes commandes</h2>`
    : '';
  return `<h1 style="margin-bottom:28px">Suivi des commandes</h1>${echantillons}<div class="orders">${cards || vide}</div>`;
}
