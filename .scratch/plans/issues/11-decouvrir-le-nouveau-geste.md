# 11: Découvrir le nouveau geste

**What to build:** le lecteur qui ouvre un plan neuf découvre le couloir avant les murs. Un plan neuf s'ouvre en mode Cases ; un plan existant rouvre dans le dernier mode utilisé s'il est mémorisé, sinon en mode Cases. Sur un plan vide, l'indice dépend du mode : en mode Murs, « Glissez le doigt le long des points pour tracer un mur. » ; en mode Cases, « Glissez le doigt de carreau en carreau pour tracer un couloir. »

Références : `.scratch/plans/spec.md` (États et ordres de grandeur).

**Blocked by:** 10 (Tracer un couloir d'un seul glissé)

**Status:** ready-for-agent

- [ ] Un plan neuf s'ouvre en mode Cases.
- [ ] Un plan existant rouvre dans le dernier mode utilisé s'il est mémorisé, sinon en mode Cases.
- [ ] Sur un plan vide, l'indice change quand on passe de Murs à Cases, avec les textes ci-dessus.
- [ ] L'indice disparaît dès le premier mur ou la première case, comme aujourd'hui.
