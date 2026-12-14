# 06: Le doigt accroche les murs sans viser au pixel près

**What to build:** sur téléphone, un doigt qui glisse un peu à côté de la ligne de points pose quand même ses murs. Aujourd'hui, un doigt qui passe à plus de 17,6 px des points ne pose rien, sans aucun retour. Sur le pourtour de la grille, le doigt dérive vers l'extérieur, où il n'a rien à suivre, et le mur du bord ne se pose presque jamais : la grille semble ne jamais grandir. Désormais, le doigt « passe » par un point à 0,5 carreau (22 px) ou moins, et sur le pourtour aussi du côté extérieur de la grille.

Diagnostic du 2026-12-14 (émulation tactile Pixel 7) : sur les quatre côtés, le mur du bord se pose avec un doigt décalé de 10 px vers l'extérieur, plus aucun à partir de 18 px. Les tests e2e passaient parce qu'ils visent les points au pixel près.

Références : `.scratch/plans/spec.md` (Interaction, mode Murs).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] Un glissé décalé de 20 px de la ligne de points, vers l'intérieur ou vers l'extérieur de la grille, pose les murs longés.
- [ ] Sur le pourtour, un glissé décalé de 20 px vers l'extérieur pose le mur du bord et fait grandir la grille de ce côté.
- [ ] Un glissé en travers d'un carreau, d'un coin au coin opposé, ne pose toujours aucun mur.
- [ ] Un test e2e trace avec un doigt imprécis, pas seulement sur les points.
