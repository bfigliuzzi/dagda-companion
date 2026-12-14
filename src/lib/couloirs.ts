/**
 * Les couloirs d'un plan : le trait du doigt en mode Cases.
 * Vocabulaire : GLOSSARY.md (Case, Mur, Trait du doigt) ; comportement :
 * .scratch/plans/spec.md (Interaction, mode Cases).
 *
 * Le doigt traverse des carreaux, de proche en proche : c'est le `chemin`.
 * Tout le reste s'en déduit, sans mémoire du trait :
 * - chaque carreau du chemin est une case ;
 * - sur chaque passage du doigt, un mur est posé sur chaque côté que le doigt
 *   ne traverse pas, sauf aux deux bouts, qui restent ouverts (le côté d'où le
 *   doigt vient ou vers où il va, et le côté opposé) ;
 * - le côté qu'un passage traverse n'a jamais de mur : il est effacé s'il y
 *   en avait un, et ce passage retire aussi le mur qu'un autre passage du même
 *   trait y aurait posé (boucle, carrefour) ;
 * - un mur qui était déjà là n'est pas touché ; un glissé ne retire aucune case.
 * Un trait d'un seul carreau est un appui : il ne pose ni mur ni case ici, le
 * `click` du bouton s'en charge.
 */

import { laCase, poserLaCase, type Case } from "./cases";
import { agrandirPourLaCase, memeBord, type Bord, type Position } from "./murs";
import type { Grille } from "./plans";

export interface Carreau {
  colonne: number;
  ligne: number;
}

/** Un trait de cases en cours. */
export interface Couloir {
  /** Les carreaux traversés dans l'ordre ; deux carreaux de suite se touchent par un côté. */
  readonly chemin: readonly Carreau[];
  /** La grille, qui grandit avec le chemin. */
  readonly grille: Grille;
  readonly derniere: Position;
}

/** Ce qu'un couloir (ou un appui) a changé, de quoi le défaire. */
export interface ChangementDeCouloir {
  casesPosees: Carreau[];
  mursPoses: Bord[];
  mursEfface: Bord[];
}

/** Au pas de 0,05 case, aucun carreau n'est sauté entre deux positions du doigt. */
const PAS = 0.05;

const dedans = (grille: Grille, { colonne, ligne }: Carreau) =>
  colonne >= grille.colonne &&
  colonne < grille.colonne + grille.colonnes &&
  ligne >= grille.ligne &&
  ligne < grille.ligne + grille.lignes;

const carreauSous = ({ x, y }: Position): Carreau => ({
  colonne: Math.floor(x),
  ligne: Math.floor(y),
});

const memeCarreau = (a: Carreau, b: Carreau) =>
  a.colonne === b.colonne && a.ligne === b.ligne;

export function commencerUnCouloir(
  grille: Grille,
  position: Position,
): Couloir {
  const carreau = carreauSous(position);
  return {
    chemin: dedans(grille, carreau) ? [carreau] : [],
    grille,
    derniere: position,
  };
}

/**
 * Le doigt arrive à `position` : tous les carreaux qu'il a traversés depuis la
 * dernière position s'ajoutent. Un passage par un coin ajoute le carreau
 * intermédiaire dont le centre est le plus proche du doigt. Rend le même
 * chemin (même tableau) tant que le doigt reste dans le même carreau.
 */
export function prolongerLeCouloir(
  couloir: Couloir,
  position: Position,
): Couloir {
  let { chemin, grille } = couloir;
  const de = couloir.derniere;
  const pas = Math.max(
    1,
    Math.ceil(Math.hypot(position.x - de.x, position.y - de.y) / PAS),
  );
  const ajouter = (carreau: Carreau) => {
    const nouveau = [...chemin, carreau];
    if (chemin.length === 1) {
      grille = agrandirPourLaCase(grille, chemin[0].colonne, chemin[0].ligne);
    }
    grille = agrandirPourLaCase(grille, carreau.colonne, carreau.ligne);
    chemin = nouveau;
  };
  for (let i = 1; i <= pas; i++) {
    const ici = {
      x: de.x + ((position.x - de.x) * i) / pas,
      y: de.y + ((position.y - de.y) * i) / pas,
    };
    const carreau = carreauSous(ici);
    if (!dedans(grille, carreau)) continue;
    const dernier = chemin.at(-1);
    if (!dernier) {
      chemin = [carreau];
      continue;
    }
    if (memeCarreau(dernier, carreau)) continue;
    if (
      carreau.colonne !== dernier.colonne &&
      carreau.ligne !== dernier.ligne
    ) {
      const candidats = [
        { colonne: carreau.colonne, ligne: dernier.ligne },
        { colonne: dernier.colonne, ligne: carreau.ligne },
      ].filter((c) => dedans(grille, c));
      const distance = (c: Carreau) =>
        Math.hypot(ici.x - (c.colonne + 0.5), ici.y - (c.ligne + 0.5));
      const choisi = candidats.sort((a, b) => distance(a) - distance(b))[0];
      if (!choisi) continue;
      ajouter(choisi);
    }
    ajouter(carreau);
  }
  if (chemin === couloir.chemin && grille === couloir.grille) {
    return { ...couloir, derniere: position };
  }
  return { chemin, grille, derniere: position };
}

/** Le côté d'un carreau, vers (dc, dl) : (0,-1) nord, (0,1) sud, (-1,0) ouest, (1,0) est. */
function cote({ colonne, ligne }: Carreau, dc: number, dl: number): Bord {
  if (dc === 1) return { sens: "vertical", colonne: colonne + 1, ligne };
  if (dc === -1) return { sens: "vertical", colonne, ligne };
  return dl === 1
    ? { sens: "horizontal", colonne, ligne: ligne + 1 }
    : { sens: "horizontal", colonne, ligne };
}

const COTES: [number, number][] = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

const sans = (bords: readonly Bord[], retires: readonly Bord[]) =>
  bords.filter((b) => !retires.some((r) => memeBord(b, r)));

const sansDoublons = (bords: Bord[]) =>
  bords.filter((b, i) => bords.findIndex((a) => memeBord(a, b)) === i);

/**
 * Les cases et les murs après le couloir, et ce qui a changé (pour « Annuler »).
 * Sans effet de bord ; un chemin d'un seul carreau ne change rien.
 */
export function appliquerLeCouloir(
  cases: readonly Case[],
  murs: readonly Bord[],
  { chemin }: Pick<Couloir, "chemin">,
): { cases: Case[]; murs: Bord[]; changement: ChangementDeCouloir } {
  if (chemin.length < 2) {
    return {
      cases: cases as Case[],
      murs: murs as Bord[],
      changement: { casesPosees: [], mursPoses: [], mursEfface: [] },
    };
  }
  const traverses: Bord[] = [];
  const voulus: Bord[] = [];
  chemin.forEach((carreau, i) => {
    const avant = chemin[i - 1];
    const apres = chemin[i + 1];
    const ouverts: Bord[] = [];
    for (const voisin of [avant, apres]) {
      if (!voisin) continue;
      const dc = voisin.colonne - carreau.colonne;
      const dl = voisin.ligne - carreau.ligne;
      ouverts.push(cote(carreau, dc, dl));
      // Au bout du trait, le côté opposé à l'unique voisin reste ouvert.
      if (!avant || !apres) ouverts.push(cote(carreau, -dc, -dl));
    }
    if (apres) traverses.push(ouverts.at(avant ? 1 : 0)!);
    for (const [dc, dl] of COTES) {
      const bord = cote(carreau, dc, dl);
      if (!ouverts.some((o) => memeBord(o, bord))) voulus.push(bord);
    }
  });
  const effaces = sansDoublons(traverses);
  const poses = sansDoublons(sans(voulus, effaces)).filter(
    (b) => !murs.some((m) => memeBord(m, b)),
  );
  const mursEfface = effaces.filter((b) => murs.some((m) => memeBord(m, b)));

  let apresCases = cases as Case[];
  const casesPosees: Carreau[] = [];
  for (const { colonne, ligne } of chemin) {
    if (!laCase(apresCases, colonne, ligne)) {
      casesPosees.push({ colonne, ligne });
      apresCases = poserLaCase(apresCases, colonne, ligne);
    }
  }
  return {
    cases: apresCases,
    murs: [...sans(murs, mursEfface), ...poses],
    changement: { casesPosees, mursPoses: poses, mursEfface },
  };
}

/**
 * Les cases et les murs d'avant le couloir. Une case posée par lui qui a reçu
 * un numéro ou une note depuis reste : le lecteur y a écrit.
 */
export function defaireLeCouloir(
  cases: readonly Case[],
  murs: readonly Bord[],
  { casesPosees, mursPoses, mursEfface }: ChangementDeCouloir,
): { cases: Case[]; murs: Bord[] } {
  const rendus = mursEfface.filter((b) => !murs.some((m) => memeBord(m, b)));
  return {
    cases: cases.filter(
      (c) =>
        c.chapitre !== null ||
        c.note !== "" ||
        !casesPosees.some((p) => memeCarreau(p, c)),
    ),
    murs: [...sans(murs, mursPoses), ...rendus],
  };
}
