import { api, ApiError } from './api';
import { volerVersPanier } from './animation';
import { catalog } from './catalog';
import { updateDemande, updateReply } from './components';
import { estimationLigneHTML } from './estimation';
import { applyDerived, derive, exampleText } from './recommend';
import {
  fermerDetails,
  loadReco,
  MESSAGE_CURSEURS,
  moveRecoSlider,
  noterVersion,
  ouvrirDetails,
  reco,
  releaseRecoSlider,
  revealCard,
  setReco,
  survolCarte,
  versionSelection,
} from './givaudan';
import {
  avecVoile,
  DUREE_ANIMATION,
  DUREE_COURTE,
  patienter,
  voile,
} from './loader';
import { completer, libelleOrigine } from './origine';
import { noterPli } from './pli';
import { fermerMenu, go, render, setErr, toast } from './render';
import { SHOP } from './shopForm';
import { recoDescription, resetSearch, state } from './state';
import type { AssistantResult, KitStatus, Shop, User } from './types';
import { $ } from './util';

const input = (id: string) => document.getElementById(id) as HTMLInputElement;
const zoneDemande = () =>
  document.getElementById('desc') as HTMLTextAreaElement | null;
const surSelection = () => document.body.dataset.view === 'selection';

// Place le curseur à la fin du texte à modifier
function editer() {
  updateDemande();
  const zone = zoneDemande();
  zone?.focus();
  zone?.setSelectionRange(zone.value.length, zone.value.length);
}

function errorMessage(e: unknown) {
  return e instanceof ApiError
    ? e.message
    : 'Une erreur est survenue. Réessayez.';
}

// Un compte vide (aucun champ renseigné) vaut « pas de compte »
export function toUser(u: User): User | null {
  return Object.values(u).some(Boolean) ? u : null;
}

// Le bouton est désactivé le temps que l'assistant réponde
function busy(on: boolean) {
  const button = document.querySelector<HTMLButtonElement>('[data-act="find"]');
  if (button) button.disabled = on;
}

// Un échange avec l'assistant (ADR 0010) : un seul modèle de langage, qui
// comprend le message, lit la demande et rédige la réponse. La sélection
// s'affiche dès qu'elle est calculée ; la réponse rédigée arrive ensuite.
// `suite` : le message est une question sur la sélection affichée.
let echange = 0;

async function envoyer(message: string, suite: boolean) {
  const t = ++echange;
  // Hors de la sélection, c'est une nouvelle recherche
  const nouvelleRecherche = !surSelection();
  const selection =
    suite && reco.status === 'ok' && reco.scores
      ? { demande: recoDescription(), scores: { ...reco.scores } }
      : null;
  busy(true);
  if (suite) {
    state.reply = null;
    state.horsDemo = false;
    state.replyLoading = true;
    updateReply();
  } else {
    voile('Analyse de votre demande…');
  }
  let res: AssistantResult;
  try {
    [res] = await Promise.all([
      api.assistant({ message, ...selection }),
      patienter(suite ? 0 : DUREE_ANIMATION),
    ]);
  } catch (e) {
    if (t === echange) {
      state.replyLoading = false;
      updateReply();
      toast(errorMessage(e));
    }
    return;
  } finally {
    if (t === echange) {
      busy(false);
      voile(null);
    }
  }
  if (t !== echange) return;
  const intention = res.intention;

  // Salutation, remerciement, hors sujet : réponse immédiate, rien ne change
  if (intention === 'autre') {
    if (nouvelleRecherche) state.desc = message;
    state.brouillon = null;
    state.reply = res.reponse;
    state.replyOrigine = res.horsCache ? '' : 'Réponse écrite par le site';
    state.horsDemo = res.horsCache;
    state.replyLoading = false;
    render();
    return;
  }

  // Nouvelle demande : la sélection calculée s'affiche, cartes de dos
  if (res.recommandation && res.demande) {
    if (nouvelleRecherche) state.origine = null;
    state.demande = res.demande;
    state.desc = res.demande;
    applyDerived(derive(res.demande));
    setReco(res.recommandation, res.demande);
    noterVersion(res.demande, res.recommandation);
  } else if (nouvelleRecherche) {
    // Question générale, avant toute sélection
    state.desc = message;
  }
  state.brouillon = null;
  state.reply = null;
  state.replyOrigine = '';
  state.horsDemo = res.horsCache;
  state.replyLoading = true;
  const version = versionSelection();
  if (res.recommandation) go('selection');
  else render();

  const scores = res.recommandation?.scores_utilises ?? selection?.scores;
  try {
    const [r] = await Promise.all([
      api.assistantReponse({
        message,
        intention,
        ...(state.demande ? { demande: state.demande } : {}),
        ...(scores ? { scores } : {}),
      }),
      patienter(),
    ]);
    if (t !== echange) return;
    // Curseurs déplacés pendant la rédaction : la réponse serait périmée
    state.reply = versionSelection() === version ? r.reponse : MESSAGE_CURSEURS;
    state.horsDemo = res.horsCache || r.horsCache;
    state.replyOrigine =
      r.methode === 'modèle'
        ? libelleOrigine(r)
        : r.methode === 'calcul'
          ? 'Réponse calculée par le site à partir des données, sans IA'
          : 'Réponse écrite par le site, sans IA';
  } catch (e) {
    if (t !== echange) return;
    console.warn('Réponse de l’assistant indisponible :', e);
    state.reply = null;
    toast('Réponse de l’assistant indisponible : la sélection reste valable.');
  }
  state.replyLoading = false;
  updateReply();
}

async function find() {
  const zone = zoneDemande();
  const texte = zone?.value.trim() ?? '';
  if (!surSelection()) {
    // Champ vide : la première demande préparée
    await envoyer(texte || state.demo?.demandes[0] || exampleText(), false);
  } else if (!texte) {
    toast('Écrivez votre demande avant de mettre à jour la sélection.');
    zone?.focus();
  } else if (texte === state.desc) {
    state.brouillon = null;
    updateDemande();
  } else {
    // Dans la même zone : une question reçoit une réponse, le reste modifie
    await envoyer(texte, /\?\s*$/.test(texte));
  }
}

async function demanderKit() {
  const items = [
    ...document.querySelectorAll<HTMLInputElement>('input[name="kit"]:checked'),
  ].map((i) => i.value);
  const boutique = input('k-boutique').value.trim();
  const adresse = input('k-adresse').value.trim();
  const email = input('k-email').value.trim();
  let ok = setErr(
    'k-items',
    items.length ? '' : 'Gardez au moins une touche à sentir.',
  );
  ok =
    setErr('k-boutique', boutique ? '' : 'Indiquez le nom de la boutique.') &&
    ok;
  ok =
    setErr('k-adresse', adresse ? '' : 'Indiquez l’adresse de livraison.') &&
    ok;
  ok =
    setErr(
      'k-email',
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ? ''
        : 'Saisissez une adresse e-mail valide, par exemple camille@example.fr.',
    ) && ok;
  if (!ok) return;
  try {
    const kit = await avecVoile(
      'Préparation de votre kit…',
      api.createSample({ boutique, adresse, email, items }),
    );
    state.kits.unshift(kit);
    state.kitConfirme = kit.id;
    render();
  } catch (e) {
    toast(errorMessage(e));
  }
}

// Seuls les résultats changent : la saisie garde le focus
function majEstimations() {
  document
    .querySelectorAll('[data-est-ligne]')
    .forEach((el) => (el.innerHTML = estimationLigneHTML()));
}

function saisirEstimation(champ: HTMLInputElement) {
  const cle = champ.dataset.est as 'surface' | 'mois' | 'nombre';
  if (cle === 'mois') state.estimation.mois = Number(champ.value);
  else state.estimation[cle] = champ.value;
  majEstimations();
}

type Action = (t: HTMLElement) => void | Promise<void>;

const actions: Record<string, Action> = {
  go: (t) => go(t.dataset.to!),
  newchat: () => {
    // Une réponse encore attendue ne doit pas s'afficher dans la nouvelle recherche
    echange++;
    voile(null);
    resetSearch();
    go('accueil');
  },
  find,
  // Phrase préparée : question sur la sélection affichée, sinon nouvelle demande
  suggestion: (t) => envoyer(t.dataset.texte!, surSelection()),
  ex: (t) => envoyer(catalog.examples[+t.dataset.i!].text, false),
  modifier: () => {
    state.brouillon = state.desc;
    editer();
  },
  annuler: () => {
    state.brouillon = null;
    updateDemande();
  },
  effacer: () => {
    if (surSelection()) {
      state.brouillon = '';
      editer();
      return;
    }
    state.desc = '';
    const zone = zoneDemande();
    if (zone) {
      zone.value = '';
      zone.focus();
    }
  },
  completer: (t) => {
    state.brouillon = completer(state.desc, t.dataset.texte!);
    editer();
  },
  version: (t) => {
    const origine = t.dataset.v === 'origine';
    const v = origine ? state.origine : state.actuelle;
    if (!v) return;
    state.vueOrigine = origine;
    state.brouillon = null;
    setReco(v.data, recoDescription(), true, v.reglage);
    render();
  },
  add: (t) => {
    const id = t.dataset.id!;
    const depart = t.getBoundingClientRect();
    const image = t.closest('.flipcard, .order')?.querySelector('img')?.src;
    state.cart[id] = 1;
    render();
    volerVersPanier(depart, image);
    toast(
      catalog.productsById[id].name + ' ajouté au panier',
      'gocart',
      'Voir le panier',
    );
  },
  gocart: () => {
    $('#toastZone').innerHTML = '';
    go('panier');
  },
  remove: (t) => {
    delete state.cart[t.dataset.id!];
    render();
  },
  checkout: () => go('compte'),
  authmode: (t) => {
    state.auth = t.dataset.m as 'signup' | 'login';
    render();
  },
  pw: (t) => {
    const i = input(t.dataset.for!);
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    t.textContent = show ? 'Masquer' : 'Afficher';
    t.setAttribute('aria-pressed', String(show));
  },
  auth: async () => {
    const email = input('a-email').value.trim();
    const pw = input('a-pw').value;
    let ok = true;
    if (state.auth === 'signup') {
      ok =
        setErr(
          'a-prenom',
          input('a-prenom').value.trim() ? '' : 'Indiquez votre prénom.',
        ) && ok;
      ok =
        setErr(
          'a-nom',
          input('a-nom').value.trim() ? '' : 'Indiquez votre nom.',
        ) && ok;
    }
    ok =
      setErr(
        'a-email',
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          ? ''
          : 'Saisissez une adresse e-mail valide, par exemple camille@example.fr.',
      ) && ok;
    // Le mot de passe n'est contrôlé que pour la forme : il n'est ni envoyé ni
    // enregistré tant qu'il n'y a pas d'authentification (ADR 0004)
    ok =
      setErr('a-pw', pw.length >= 8 ? '' : 'Utilisez au moins 8 caractères.') &&
      ok;
    if (!ok) return;
    const user: Partial<User> =
      state.auth === 'signup'
        ? {
            prenom: input('a-prenom').value.trim(),
            nom: input('a-nom').value.trim(),
            adresse: input('a-adr').value.trim(),
            email,
            tel: input('a-tel').value.trim(),
          }
        : { ...state.user, email };
    try {
      state.user = toUser(
        await avecVoile(
          'Enregistrement de votre compte…',
          api.saveMe(user),
          DUREE_COURTE,
        ),
      );
    } catch (e) {
      toast(errorMessage(e));
      return;
    }
    if (Object.keys(state.cart).length) go('paiement');
    else {
      go('selection');
      toast('Compte enregistré');
    }
  },
  pay: async (t) => {
    const nom = input('p-nom').value.trim();
    const num = input('p-num').value.replace(/\s/g, '');
    const exp = input('p-exp').value;
    const cvc = input('p-cvc').value;
    let ok = true;
    ok = setErr('p-nom', nom ? '' : 'Indiquez le nom du titulaire.') && ok;
    ok =
      setErr(
        'p-num',
        /^\d{16}$/.test(num) ? '' : 'Le numéro doit comporter 16 chiffres.',
      ) && ok;
    const m = /^(\d{2})\/(\d{2})$/.exec(exp);
    let expMsg = 'Saisissez la date au format MM/AA, par exemple 12/28.';
    if (m) {
      const mm = +m[1];
      const yy = 2000 + +m[2];
      const now = new Date();
      if (mm < 1 || mm > 12)
        expMsg = 'Le mois doit être compris entre 01 et 12.';
      else if (
        yy < now.getFullYear() ||
        (yy === now.getFullYear() && mm < now.getMonth() + 1)
      ) {
        expMsg =
          'Cette carte est expirée : saisissez une date à venir, par exemple 12/28.';
      } else expMsg = '';
    }
    ok = setErr('p-exp', expMsg) && ok;
    ok =
      setErr(
        'p-cvc',
        /^\d{3,4}$/.test(cvc) ? '' : 'Le code comporte 3 ou 4 chiffres.',
      ) && ok;
    if (!ok) return;
    // Seul le panier part au serveur ; les données de carte restent ici
    (t as HTMLButtonElement).disabled = true;
    try {
      const order = await avecVoile(
        'Enregistrement de votre commande…',
        api.createOrder(
          Object.entries(state.cart).map(([id, qty]) => ({ id, qty })),
        ),
      );
      state.orders.unshift(order);
      state.cart = {};
      state.confirm = order.id;
      render();
    } catch (e) {
      (t as HTMLButtonElement).disabled = false;
      toast(errorMessage(e));
    }
  },
  saveshop: async () => {
    const shop: Shop = {};
    let first: HTMLInputElement | null = null;
    for (const [, fields] of SHOP.flat()) {
      for (const f of fields) {
        if (f.type === 'range') continue;
        const el = input('s-' + f.key);
        const v = el.value.trim();
        if (f.type === 'unit') {
          let msg = '';
          if (v) {
            const n = Number(v);
            if (!(n > 0) || n > 1000000)
              msg =
                'Indiquez un nombre positif, par exemple ' +
                f.option.placeholder +
                '.';
            else shop[f.key] = n;
          }
          $('#e-s-' + f.key).textContent = msg;
          if (msg) {
            el.setAttribute('aria-invalid', 'true');
            first = first || el;
          } else el.removeAttribute('aria-invalid');
        } else if (v) shop[f.key] = v;
      }
    }
    const mn = input('s-agemin');
    const mx = input('s-agemax');
    const a = mn.value.trim();
    const b = mx.value.trim();
    let amsg = '';
    if (a || b) {
      const na = Number(a);
      const nb = Number(b);
      if (!a || !b)
        amsg = 'Renseignez les deux âges, par exemple de 25 à 55 ans.';
      else if (
        !Number.isInteger(na) ||
        !Number.isInteger(nb) ||
        na < 0 ||
        nb > 120
      ) {
        amsg = 'Indiquez des âges entiers entre 0 et 120 ans.';
      } else if (na > nb)
        amsg = 'L’âge de début doit être inférieur ou égal à l’âge de fin.';
      else {
        shop.agemin = na;
        shop.agemax = nb;
      }
    }
    [mn, mx].forEach((i) => {
      if (amsg) i.setAttribute('aria-invalid', 'true');
      else i.removeAttribute('aria-invalid');
    });
    $('#e-s-age').textContent = amsg;
    if (amsg) first = mn;
    if (first) {
      (first as HTMLInputElement).focus();
      return;
    }
    try {
      state.shop = await avecVoile(
        'Enregistrement de votre boutique…',
        api.saveShop(shop),
        DUREE_COURTE,
      );
      toast('Informations enregistrées');
    } catch (e) {
      toast(errorMessage(e));
    }
  },
  step: async (t) => {
    try {
      const updated = await avecVoile(
        'Mise à jour du suivi…',
        api.setOrderStatus(t.dataset.o!, t.dataset.k!),
        DUREE_COURTE,
      );
      state.orders = state.orders.map((o) =>
        o.id === updated.id ? updated : o,
      );
      render();
    } catch (e) {
      toast(errorMessage(e));
    }
  },
  reload: () => location.reload(),
  'reco-retry': () => loadReco(recoDescription()),
  reveal: (t) => revealCard(t.closest<HTMLElement>('.flipcard')!),
  details: (t) => ouvrirDetails(Number(t.dataset.id)),
  'fermer-details': fermerDetails,
  kit: demanderKit,
  'kit-step': async (t) => {
    try {
      const kit = await avecVoile(
        'Mise à jour du suivi…',
        api.setSampleStatus(t.dataset.k!, t.dataset.s as KitStatus),
        DUREE_COURTE,
      );
      state.kits = state.kits.map((k) => (k.id === kit.id ? kit : k));
      render();
    } catch (e) {
      toast(errorMessage(e));
    }
  },
  equipe: (t) => {
    state.estimation.equipe = t.dataset.v as 'oui' | 'non';
    render();
    document
      .querySelector<HTMLElement>(
        `[data-act="equipe"][data-v="${t.dataset.v}"]`,
      )
      ?.focus();
  },
  // Au toucher, le sous-menu du compte s'ouvre d'un appui (au survol sinon)
  'menu-compte': () => {
    const menu = $('#menuCompte');
    const ouvert = menu.classList.toggle('ouvert');
    $('#btnCompte').setAttribute('aria-expanded', String(ouvert));
  },
};

export function bindEvents() {
  document.addEventListener('click', (e) => {
    if (!(e.target as HTMLElement).closest('#menuCompte')) fermerMenu();
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!t) return;
    // Une erreur d'action ne doit pas casser les clics suivants
    Promise.resolve(actions[t.dataset.act!]?.(t)).catch((err) => {
      console.error(err);
      toast(errorMessage(err));
    });
  });
  document.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.curseur !== undefined) {
      moveRecoSlider(t);
    } else if (t.dataset?.est !== undefined) {
      saisirEstimation(t);
    } else if (t.id === 'desc') {
      if (surSelection()) state.brouillon = t.value;
    } else if (t.id === 'p-num') {
      t.value = t.value
        .replace(/\D/g, '')
        .slice(0, 16)
        .replace(/(.{4})/g, '$1 ')
        .trim();
    } else if (t.id === 'p-exp') {
      let d = t.value.replace(/\D/g, '').slice(0, 4);
      if (d.length >= 3) d = d.slice(0, 2) + '/' + d.slice(2);
      t.value = d;
    } else if (t.id === 'p-cvc') {
      t.value = t.value.replace(/\D/g, '').slice(0, 4);
    }
  });
  // Curseur relâché : la nouvelle sélection se dévoile
  document.addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.dataset?.curseur !== undefined) void releaseRecoSlider();
    else if (t.dataset?.est !== undefined) saisirEstimation(t);
  });
  // Curseur ramené à son point de départ puis relâché : aucun `change` n'est
  // émis, la fin du geste dévoile quand même les cartes
  for (const fin of ['pointerup', 'pointercancel']) {
    document.addEventListener(fin, () => void releaseRecoSlider());
  }
  // `toggle` ne remonte pas : il s'écoute à la capture
  document.addEventListener(
    'toggle',
    (e) => noterPli(e.target as HTMLDetailsElement),
    true,
  );
  // La souris sur une carte de dos la révèle
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const card = (e.target as HTMLElement).closest?.<HTMLElement>(
      '.flipcard:not(.is-revealed)',
    );
    if (card) survolCarte();
  });
  document.addEventListener('keydown', (e) => {
    const t = e.target as HTMLTextAreaElement;
    if (e.key === 'Escape') fermerMenu();
    if (e.key === 'Enter' && !e.shiftKey && t.id === 'desc' && !t.readOnly) {
      e.preventDefault();
      void find();
    }
  });
}
