# 07: La grille grandit à l'approche du bord, pendant le trait

**What to build:** le lecteur n'a plus à viser le bord extérieur pour agrandir son plan. Dès qu'un mur est posé à un carreau du bord ou moins, une rangée ou une colonne s'ajoute de ce côté, pendant le trait, sans attendre que le doigt se lève. La grille garde ainsi toujours une rangée libre au-delà de ce qui est dessiné, et un mur peut continuer dans la place qui vient d'apparaître, d'un seul trait. La grille peut aller jusqu'à 45 × 45 carreaux.

Références : `.scratch/plans/spec.md` (États et ordres de grandeur) ; ticket 03, dont les règles restent vraies (la vue ne saute pas sous le doigt, la grille ne rétrécit jamais).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Un mur posé sur le bord extérieur ou sur le bord voisin à l'intérieur ajoute une rangée ou une colonne de ce côté.
- [ ] La grille grandit pendant le glissé : le doigt peut prolonger le mur dans la rangée qui vient d'apparaître sans se lever.
- [ ] Quand la grille grandit par le haut ou par la gauche en plein glissé, les murs déjà tracés et le trait en cours restent sous le doigt.
- [ ] Un trait qui efface ne fait pas grandir la grille ; « Annuler » remet les murs, pas la taille.
- [ ] La grille ne dépasse pas 45 colonnes ni 45 lignes ; au-delà, le mur se pose quand même.
- [ ] Un plan de 45 × 45 reste fluide à tracer et à faire défiler sur un téléphone.
