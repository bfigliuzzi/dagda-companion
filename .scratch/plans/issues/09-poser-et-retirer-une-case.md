# 09: Poser et retirer une case d'un appui

**What to build:** en mode Cases, le lecteur pose une case sur un carreau vide d'un simple appui, sans mur, par exemple pour la numéroter ensuite. Une case peut désormais exister sans numéro ni note ; elle se voit dans la grille par un voile de craie très pâle. Un appui sur une case ouvre son panneau, où « Retirer la case » remplace « Vider la case ». Une case posée à un carreau du bord ou moins fait grandir la grille, comme un mur. Les plans déjà enregistrés se relisent tels quels : les carreaux qui portaient un numéro ou une note sont des cases.

Vocabulaire : `GLOSSARY.md` (Carreau, Case). Références : `.scratch/plans/spec.md` (Interaction, mode Cases ; Contraintes ; Périmètre), `DESIGN.md`.

**Blocked by:** 07 (La grille grandit à l'approche du bord, pendant le trait)

**Status:** ready-for-agent

- [ ] En mode Cases, un appui sur un carreau vide pose une case sans mur et ouvre son panneau.
- [ ] Une case se voit par un voile de craie très pâle, même sans numéro, sans note et sans mur ; le voile est décrit dans `DESIGN.md` et ajouté à la maquette.
- [ ] Effacer le numéro et la note d'une case la laisse posée.
- [ ] « Retirer la case » enlève la case, son numéro, sa note et ceux de ses murs qui ne touchent aucune autre case ; les murs partagés avec une case voisine restent.
- [ ] Une case posée à un carreau du bord ou moins ajoute une rangée ou une colonne de ce côté, jusqu'à 45 × 45.
- [ ] En mode Cases, chaque carreau est un bouton nommé : « Carreau 3-5, vide » pose une case et ouvre son panneau ; une case garde « Case 3-5, chapitre 47, note : clé ».
- [ ] Une grille de 45 × 45 en mode Cases reste fluide avec un processeur ralenti (Chrome DevTools, émulation mobile) ; sinon, seuls les carreaux visibles sont des boutons.
- [ ] Sur la feuille, la ligne d'un plan sans repère affiche « N chapitres », le nombre de cases qui portent un numéro.
- [ ] Un plan enregistré avant ce ticket se relit avec ses numéros, notes et murs inchangés.
