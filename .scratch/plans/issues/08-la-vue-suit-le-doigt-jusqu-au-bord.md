# 08: La vue suit le doigt jusqu'au bord

**What to build:** le lecteur peut tracer un mur plus long que l'écran d'un seul geste. Pendant un trait, quand le doigt arrive à moins de 44 px du bord du cadre, la vue défile seule dans ce sens, et la grille grandit au même rythme (ticket 07). Aujourd'hui, après une ou deux croissances, le nouveau bord du haut passe sous l'en-tête et celui de gauche sort de l'écran.

Références : `.scratch/plans/spec.md` (États et ordres de grandeur).

**Blocked by:** 07 (La grille grandit à l'approche du bord, pendant le trait)

**Status:** ready-for-agent

- [ ] Pendant un trait, un doigt immobile à moins de 44 px d'un bord du cadre fait défiler la vue dans ce sens, et le trait continue de suivre le doigt.
- [ ] Un mur de 20 carreaux se trace vers le haut, le bas, la gauche ou la droite d'un seul glissé, en partant d'un plan neuf.
- [ ] Le défilement s'arrête quand le doigt quitte la bande de 44 px, se lève, ou quand la grille a atteint 45 carreaux de ce côté.
- [ ] Hors d'un trait (défilement à deux doigts, appui), la vue ne défile jamais seule.
