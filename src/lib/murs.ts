/**
 * Les murs d'un plan, et le trait du doigt qui les pose ou les efface.
 * Vocabulaire : GLOSSARY.md (Mur, Trait) ; comportement : .scratch/plans/spec.md
 * (Interaction).
 *
 * Un mur est posé sur un bord de case. Un bord se repère par son sens et par
 * le point de grille où il commence, en haut ou à gauche : le bord
 * `horizontal` (3, 2) va du point (3, 2) au point (4, 2), c'est le haut de la
 * case (3, 2) ; le bord `vertical` (3, 2) va du point (3, 2) au point (3, 3),
 * c'est la gauche de cette case. Le point (c, l) est le coin en haut à gauche
 * de la case (c, l). Ces coordonnées sont celles du plan, pas de l'écran : elles
 * peuvent être négatives, et elles ne changent pas quand la grille grandit.
 *
 * Toutes les positions sont en cases, dans ces mêmes coordonnées : le
 * composant convertit les pixels avant d'appeler ce module.
 */

import type { Grille } from "./plans";

export type Sens = "horizontal" | "vertical";

export interface Bord {
  sens: Sens;
  colonne: number;
  ligne: number;
}

/** Une position du doigt, en cases, dans les coordonnées du plan. */
export interface Position {
  x: number;
  y: number;
}

/** Un trait fini : ce qu'il a fait, et les seuls bords qu'il a changés. */
export interface Changement {
  mode: "pose" | "efface";
  bords: Bord[];
}

/**
 * Tolérance d'un appui autour d'un bord : 0,35 case (15 px). Au centre d'une
 * case, à plus de 0,35 case de chaque bord, un appui ne touche rien.
 */
const TOLERANCE_D_UN_BORD = 0.35;
/**
 * Le doigt « passe » par un point de grille à moins de 0,5 case (22 px) de lui (pile au milieu d'un bord,
 * il n'en capte aucun),
 * du côté extérieur du pourtour comme du côté intérieur : un doigt n'a pas
 * besoin de viser au pixel près, et dehors il n'a rien à suivre.
 */
const RAYON_D_UN_POINT = 0.5;
/** Entre deux positions du doigt, on regarde tous les 0,05 case : aucun point sauté. */
const PAS_DU_DOIGT = 0.05;

interface Point {
  colonne: number;
  ligne: number;
}

/** Un trait en cours, du moment où le doigt se pose jusqu'à ce qu'il se lève. */
export interface Trait {
  /** Les murs du plan quand le doigt s'est posé. */
  readonly murs: readonly Bord[];
  readonly grille: Grille;
  /** Le bord sous le doigt au départ : c'est lui qu'un simple appui change. */
  readonly depart: Bord | null;
  /** Le dernier point de grille par lequel le doigt est passé. */
  readonly courant: Point | null;
  /** Le doigt a atteint un autre point que celui du départ : ce n'est plus un appui. */
  readonly aBouge: boolean;
  readonly derniere: Position;
  /** Décidé par le premier bord parcouru : vide → pose, mur → efface. */
  readonly mode: Changement["mode"] | null;
  /** Les bords changés jusqu'ici, dans l'ordre du trait. */
  readonly bords: readonly Bord[];
}

/** Les deux listes ont les mêmes bords, dans n'importe quel ordre. */
export function memesBords(a: readonly Bord[], b: readonly Bord[]): boolean {
  return (
    a.length === b.length &&
    a.every((bord) => b.some((autre) => memeBord(autre, bord)))
  );
}

export function memeBord(a: Bord, b: Bord): boolean {
  return a.sens === b.sens && a.colonne === b.colonne && a.ligne === b.ligne;
}

const contient = (bords: readonly Bord[], bord: Bord) =>
  bords.some((autre) => memeBord(autre, bord));

const borne = (valeur: number, min: number, max: number) =>
  Math.min(max, Math.max(min, valeur));

/**
 * Le bord le plus proche d'une position, s'il est à moins de 0,35 case, sur la
 * grille ou sur son pourtour. Au milieu d'une case ou hors de la grille : aucun.
 */
export function bordLePlusProche(
  { x, y }: Position,
  grille: Grille,
): Bord | null {
  const finColonne = grille.colonne + grille.colonnes;
  const finLigne = grille.ligne + grille.lignes;
  // Bord horizontal : la ligne de points la plus proche, la case au-dessous.
  const horizontal: Bord = {
    sens: "horizontal",
    colonne: borne(Math.floor(x), grille.colonne, finColonne - 1),
    ligne: borne(Math.round(y), grille.ligne, finLigne),
  };
  // Bord vertical : la colonne de points la plus proche, la case à côté.
  const vertical: Bord = {
    sens: "vertical",
    colonne: borne(Math.round(x), grille.colonne, finColonne),
    ligne: borne(Math.floor(y), grille.ligne, finLigne - 1),
  };
  const dh = distanceAuBord({ x, y }, horizontal);
  const dv = distanceAuBord({ x, y }, vertical);
  const [bord, distance] = dh <= dv ? [horizontal, dh] : [vertical, dv];
  return distance <= TOLERANCE_D_UN_BORD ? bord : null;
}

/** Distance d'une position au segment qui porte le bord. */
function distanceAuBord({ x, y }: Position, bord: Bord): number {
  const [debut, fin] = extremites(bord);
  const px = borne(x, debut.colonne, fin.colonne);
  const py = borne(y, debut.ligne, fin.ligne);
  return Math.hypot(x - px, y - py);
}

function extremites(bord: Bord): [Point, Point] {
  const debut = { colonne: bord.colonne, ligne: bord.ligne };
  return bord.sens === "horizontal"
    ? [debut, { colonne: bord.colonne + 1, ligne: bord.ligne }]
    : [debut, { colonne: bord.colonne, ligne: bord.ligne + 1 }];
}

const memePoint = (a: Point, b: Point) =>
  a.colonne === b.colonne && a.ligne === b.ligne;

const touche = (bord: Bord, point: Point) =>
  extremites(bord).some((bout) => memePoint(bout, point));

/** Le point de grille sous le doigt, s'il est à moins de 0,5 case. */
function pointCapte({ x, y }: Position, grille: Grille): Point | null {
  // `+ 0` : Math.round(-0,45) donne -0, qui n'est pas égal à 0 pour `toEqual`.
  const point = { colonne: Math.round(x) + 0, ligne: Math.round(y) + 0 };
  const dedans =
    point.colonne >= grille.colonne &&
    point.colonne <= grille.colonne + grille.colonnes &&
    point.ligne >= grille.ligne &&
    point.ligne <= grille.ligne + grille.lignes;
  const proche =
    Math.hypot(x - point.colonne, y - point.ligne) < RAYON_D_UN_POINT;
  return dedans && proche ? point : null;
}

/** Le bord entre deux points voisins, ou rien s'ils ne le sont pas. */
function bordEntre(a: Point, b: Point): Bord | null {
  const dc = b.colonne - a.colonne;
  const dl = b.ligne - a.ligne;
  if (Math.abs(dc) + Math.abs(dl) !== 1) return null;
  return dl === 0
    ? {
        sens: "horizontal",
        colonne: Math.min(a.colonne, b.colonne),
        ligne: a.ligne,
      }
    : {
        sens: "vertical",
        colonne: a.colonne,
        ligne: Math.min(a.ligne, b.ligne),
      };
}

/** Le doigt se pose. */
export function commencerUnTrait(
  murs: readonly Bord[],
  grille: Grille,
  position: Position,
): Trait {
  return {
    murs,
    grille,
    depart: bordLePlusProche(position, grille),
    courant: pointCapte(position, grille),
    aBouge: false,
    derniere: position,
    mode: null,
    bords: [],
  };
}

/**
 * Le doigt glisse jusqu'à `position`. Le trait avance de point en point le
 * long des lignes de la grille ; chaque bord entre deux points voisins est
 * parcouru. Un passage en travers d'une case (d'un coin au coin opposé) ne
 * parcourt aucun bord.
 */
export function prolongerLeTrait(trait: Trait, position: Position): Trait {
  const { x: x0, y: y0 } = trait.derniere;
  const etapes = Math.max(
    1,
    Math.ceil(Math.hypot(position.x - x0, position.y - y0) / PAS_DU_DOIGT),
  );
  let suite: Trait = { ...trait, derniere: position };
  for (let n = 1; n <= etapes; n++) {
    const point = pointCapte(
      {
        x: x0 + ((position.x - x0) * n) / etapes,
        y: y0 + ((position.y - y0) * n) / etapes,
      },
      trait.grille,
    );
    if (point) suite = passerPar(suite, point);
  }
  return suite;
}

function passerPar(trait: Trait, point: Point): Trait {
  const { courant, depart } = trait;
  if (courant && memePoint(courant, point)) return trait;
  // Parti du milieu d'un bord : arrivé à l'un de ses bouts, il l'a parcouru.
  const bord = courant
    ? bordEntre(courant, point)
    : depart && touche(depart, point)
      ? depart
      : null;
  const suite = { ...trait, courant: point, aBouge: true };
  return bord ? parcourir(suite, bord) : suite;
}

/** Le premier bord parcouru décide du mode ; seuls les bords changés comptent. */
function parcourir(trait: Trait, bord: Bord): Trait {
  const mode = trait.mode ?? (contient(trait.murs, bord) ? "efface" : "pose");
  const change = contient(trait.murs, bord) === (mode === "efface");
  if (!change || contient(trait.bords, bord)) return { ...trait, mode };
  return { ...trait, mode, bords: [...trait.bords, bord] };
}

/** Ce que le trait a déjà fait, pour l'afficher pendant que le doigt glisse. */
export function changementEnCours(trait: Trait): Changement | null {
  return trait.mode ? { mode: trait.mode, bords: [...trait.bords] } : null;
}

/**
 * Le doigt se lève. Un simple appui (le doigt n'a atteint aucun autre point)
 * change le bord du départ. Un glissé garde ses bords, plus le dernier s'il
 * est parcouru au-delà de sa moitié. Renvoie `null` si rien n'a changé.
 */
export function finirLeTrait(trait: Trait): Changement | null {
  let fin = trait;
  if (!trait.aBouge) {
    if (trait.depart) fin = parcourir(trait, trait.depart);
  } else if (trait.courant) {
    const dernier = bordLePlusProche(trait.derniere, trait.grille);
    const { x, y } = trait.derniere;
    const loin =
      Math.hypot(x - trait.courant.colonne, y - trait.courant.ligne) > 0.5;
    if (dernier && loin && touche(dernier, trait.courant)) {
      fin = parcourir(trait, dernier);
    }
  }
  const changement = changementEnCours(fin);
  return changement && changement.bords.length > 0 ? changement : null;
}

/** Les murs après le trait. */
export function appliquerLeTrait(
  murs: readonly Bord[],
  { mode, bords }: Changement,
): Bord[] {
  return mode === "pose" ? ajouter(murs, bords) : retirer(murs, bords);
}

/** Les murs d'avant le trait : « Annuler ». */
export function defaireLeTrait(
  murs: readonly Bord[],
  { mode, bords }: Changement,
): Bord[] {
  return mode === "pose" ? retirer(murs, bords) : ajouter(murs, bords);
}

const ajouter = (murs: readonly Bord[], bords: readonly Bord[]) => [
  ...murs,
  ...bords.filter((bord) => !contient(murs, bord)),
];

const retirer = (murs: readonly Bord[], bords: readonly Bord[]) =>
  murs.filter((mur) => !contient(bords, mur));

/**
 * Au-delà de 45 colonnes ou de 45 lignes, la grille ne grandit plus de ce
 * côté-là : le mur tracé près du bord se pose quand même. 45 × 45 cases, c'est
 * 1 980 px de côté, quatre à cinq écrans de téléphone dans chaque sens.
 */
export const TAILLE_MAXIMALE = 45;

/**
 * Un mur à un carreau du bord de la grille, ou moins, la fait grandir de ce
 * côté. La grille garde ainsi une rangée libre au-delà de ce qui est dessiné.
 */
const MARGE_AVANT_LE_BORD = 1;

/**
 * La grille d'un trait qui pose des murs : elle grandit tant qu'un mur est à
 * un carreau d'un bord ou moins (`MARGE_AVANT_LE_BORD`). En haut, la grille
 * commence plus haut (`ligne` − 1) ; à gauche, plus à gauche. Les coordonnées
 * des murs ne changent pas. Un mur vertical occupe la rangée qu'il longe :
 * dans la rangée du haut, il fait grandir le haut. Un trait qui efface ne fait
 * jamais grandir la grille, et la grille ne rétrécit jamais (« Annuler » remet
 * les murs, pas la taille). À 45, elle ne grandit plus de ce côté ; s'il ne
 * reste qu'une rangée de place et que le trait touche le haut et le bas, elle
 * va en haut (de même, à gauche).
 *
 * Sans effet de bord et stable : la même grille revient si on l'appelle de
 * nouveau avec les mêmes bords, ce qui permet de l'appeler à chaque
 * mouvement du doigt, puis une dernière fois au lever.
 */
export function agrandirLaGrille(
  grille: Grille,
  { mode, bords }: Changement,
): Grille {
  if (mode !== "pose" || bords.length === 0) return grille;
  const lignes0 = bords.map((bord) => bord.ligne);
  const colonnes0 = bords.map((bord) => bord.colonne);
  const haut = Math.min(...lignes0);
  const gauche = Math.min(...colonnes0);
  const bas = Math.max(
    ...bords.map((b) => b.ligne + (b.sens === "vertical" ? 1 : 0)),
  );
  const droite = Math.max(
    ...bords.map((b) => b.colonne + (b.sens === "horizontal" ? 1 : 0)),
  );

  let { colonne, ligne, colonnes, lignes } = grille;
  while (haut <= ligne + MARGE_AVANT_LE_BORD && lignes < TAILLE_MAXIMALE) {
    ligne -= 1;
    lignes += 1;
  }
  while (
    bas >= ligne + lignes - MARGE_AVANT_LE_BORD &&
    lignes < TAILLE_MAXIMALE
  ) {
    lignes += 1;
  }
  while (
    gauche <= colonne + MARGE_AVANT_LE_BORD &&
    colonnes < TAILLE_MAXIMALE
  ) {
    colonne -= 1;
    colonnes += 1;
  }
  while (
    droite >= colonne + colonnes - MARGE_AVANT_LE_BORD &&
    colonnes < TAILLE_MAXIMALE
  ) {
    colonnes += 1;
  }
  if (lignes === grille.lignes && colonnes === grille.colonnes) return grille;
  return { colonne, ligne, colonnes, lignes };
}

/** Un carreau de la grille, en coordonnées du plan. */
export interface Carreau {
  colonne: number;
  ligne: number;
}

export const memeCarreau = (a: Carreau, b: Carreau) =>
  a.colonne === b.colonne && a.ligne === b.ligne;

/** Les quatre bords d'une case : haut, bas, gauche, droite. */
export function bordsDeLaCase({ colonne, ligne }: Carreau): Bord[] {
  return [
    { sens: "horizontal", colonne, ligne },
    { sens: "horizontal", colonne, ligne: ligne + 1 },
    { sens: "vertical", colonne, ligne },
    { sens: "vertical", colonne: colonne + 1, ligne },
  ];
}

/**
 * La grille d'une case posée : comme un mur, une case à un carreau du bord ou
 * moins la fait grandir. Son étendue est celle de ses quatre bords.
 */
export function agrandirPourLaCase(grille: Grille, carreau: Carreau): Grille {
  return agrandirLaGrille(grille, {
    mode: "pose",
    bords: bordsDeLaCase(carreau),
  });
}

/**
 * Le trait en cours continue sur une grille qui a grandi (voir
 * `agrandirLaGrille`) : ses bords et sa position ne changent pas, seule la
 * zone où le doigt « passe » s'élargit.
 */
export function avecLaGrille(trait: Trait, grille: Grille): Trait {
  return { ...trait, grille };
}

/** Vérifie un bord relu depuis l'appareil. */
export function estUnBord(valeur: unknown): valeur is Bord {
  if (typeof valeur !== "object" || valeur === null) return false;
  const { sens, colonne, ligne } = valeur as Bord;
  return (
    (sens === "horizontal" || sens === "vertical") &&
    Number.isInteger(colonne) &&
    Number.isInteger(ligne)
  );
}
