# 10: Tracer un couloir d'un seul glissé

**What to build:** en mode Cases, le lecteur trace un couloir en glissant le doigt de carreau en carreau, sans dessiner ses deux murs l'un après l'autre. Chaque carreau traversé devient une case, et l'app pose un mur sur chaque côté que le doigt ne traverse pas : du sud au nord, les murs est et ouest ; dans un virage du sud vers l'est, les murs nord et ouest. Les deux bouts du trait restent ouverts, pour un couloir qui continue au-delà de ce qu'on sait. Là où le doigt passe d'une case à la suivante, il n'y a jamais de mur.

Vocabulaire : `GLOSSARY.md` (Case, Mur, Trait du doigt). Références : `.scratch/plans/spec.md` (Interaction, mode Cases).

**Blocked by:** 08 (La vue suit le doigt jusqu'au bord), 09 (Poser et retirer une case d'un appui)

**Status:** ready-for-agent

- [ ] Un glissé du sud au nord sur cinq carreaux pose cinq cases, les murs est et ouest de chacune, et aucun mur au sud de la première ni au nord de la dernière.
- [ ] Un virage pose le mur sur les deux côtés extérieurs du coude et laisse ouverts les côtés traversés.
- [ ] Un doigt qui passe en diagonale par un coin ajoute le carreau intermédiaire le plus proche de lui : le chemin reste continu et ses murs sans trou.
- [ ] Un trait qui commence sur une case déjà posée s'ouvre sur elle : pas de mur entre elle et la case suivante, même s'il y en avait un.
- [ ] Un trait qui traverse un mur déjà tracé l'efface ; un trait qui recroise une de ses cases (boucle, carrefour) retire le mur qu'il venait d'y poser du côté traversé.
- [ ] Un couloir tracé juste à côté d'un autre en reste séparé par un mur ; un mur déjà là ne change pas.
- [ ] Un glissé ne retire jamais de case.
- [ ] « Annuler » défait le trait entier : cases posées, murs posés et murs effacés.
- [ ] La grille grandit et la vue suit pendant le glissé, comme pour un mur (tickets 07 et 08).
- [ ] Cases et murs du couloir sont enregistrés et retrouvés après rechargement.
