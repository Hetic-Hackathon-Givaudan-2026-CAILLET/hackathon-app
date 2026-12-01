import './styles.css';
import { api, ApiError } from './api';
import { bindEvents, toUser } from './actions';
import { setCatalog } from './catalog';
import { render } from './render';
import { resetSearch, state } from './state';
import { $, esc } from './util';

// Tout ce qu'il faut pour afficher la première vue : le catalogue et les
// données du visiteur
async function load() {
  // `me` d'abord : à la première visite, il crée le visiteur et sa commande
  // fictive, que `orders` doit déjà trouver
  const user = await api.me();
  const [dto, demo, shop, orders] = await Promise.all([
    api.catalog(),
    api.demo(),
    api.shop(),
    api.orders(),
  ]);
  setCatalog(dto);
  state.demo = demo;
  state.user = toUser(user);
  state.shop = shop;
  state.orders = orders;
  resetSearch();
}

async function start() {
  // L'hébergement gratuit s'endort : le premier chargement peut être long
  $('#view').textContent =
    'Chargement… Le serveur peut mettre environ une minute à se réveiller.';
  try {
    await load();
  } catch (e) {
    const detail =
      e instanceof ApiError ? e.message : 'Réponse inattendue du serveur.';
    $('#view').innerHTML =
      `<div class="card empty"><h2>Impossible de charger l’application</h2><p class="muted">${esc(detail)}</p><button class="btn" data-act="reload">Réessayer</button></div>`;
    bindEvents();
    return;
  }
  bindEvents();
  window.addEventListener('hashchange', render);
  render();
}

start();
