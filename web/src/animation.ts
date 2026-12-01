// Ajout au panier : une pastille part du bouton et rejoint le panier, qui
// rebondit. Sans animation si le visiteur les a réduites.
export function volerVersPanier(depart: DOMRect, image?: string) {
  const panier = document.querySelector<HTMLElement>('#btnPanier');
  if (!panier) return;
  const rebondir = () => {
    panier.classList.remove('rebond');
    // Relance l'animation, même si la précédente n'est pas finie
    void panier.offsetWidth;
    panier.classList.add('rebond');
  };
  const reduit = window.matchMedia?.(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  const pastille = document.createElement('span');
  if (reduit || !pastille.animate) {
    rebondir();
    return;
  }
  pastille.className = 'vol';
  pastille.setAttribute('aria-hidden', 'true');
  if (image) pastille.style.backgroundImage = `url("${image}")`;
  const x = depart.left + depart.width / 2 - 28;
  const y = depart.top + depart.height / 2 - 28;
  const arrivee = panier.getBoundingClientRect();
  const dx = arrivee.left + arrivee.width / 2 - 28 - x;
  const dy = arrivee.top + arrivee.height / 2 - 28 - y;
  pastille.style.left = `${x}px`;
  pastille.style.top = `${y}px`;
  document.body.append(pastille);
  pastille.animate(
    [
      { transform: 'translate(0, 0) scale(0.6)', opacity: 0.4 },
      {
        transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 90}px) scale(1.25)`,
        opacity: 1,
        offset: 0.4,
      },
      { transform: `translate(${dx}px, ${dy}px) scale(0.25)`, opacity: 0.9 },
    ],
    { duration: 950, easing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  ).onfinish = () => {
    pastille.remove();
    rebondir();
  };
}
