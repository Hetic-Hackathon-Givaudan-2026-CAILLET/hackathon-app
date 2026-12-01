import { state } from './state';

// Colis expédiés et pas encore reçus : c'est ce que signale la pastille du compte
export function colisEnRoute() {
  const commandes = state.orders.filter((o) =>
    ['shipped', 'delivering', 'delayed'].includes(o.step),
  ).length;
  return commandes + state.kits.filter((k) => k.status === 'shipped').length;
}
