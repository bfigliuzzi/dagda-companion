import { describe, expect, it } from "vitest";
import {
  agrandirLaGrille,
  agrandirPourLaCase,
  memesBords,
  avecLaGrille,
  appliquerLeTrait,
  bordLePlusProche,
  commencerUnTrait,
  defaireLeTrait,
  finirLeTrait,
  prolongerLeTrait,
  type Bord,
  type Position,
} from "./murs";
import type { Grille } from "./plans";

/** La grille d'un plan neuf : 8 × 8 cases, points de 0 à 8. */
const grille: Grille = { colonne: 0, ligne: 0, colonnes: 8, lignes: 8 };

const horizontal = (colonne: number, ligne: number): Bord => ({
  sens: "horizontal",
  colonne,
  ligne,
});
const vertical = (colonne: number, ligne: number): Bord => ({
  sens: "vertical",
  colonne,
  ligne,
});

/** Un trait du doigt, passant par chaque position (en cases), sur des murs donnés. */
function tracer(murs: Bord[], ...positions: Position[]) {
  const [premiere, ...suite] = positions;
  let trait = commencerUnTrait(murs, grille, premiere);
  for (const position of suite) trait = prolongerLeTrait(trait, position);
  return finirLeTrait(trait);
}

describe("caler un appui sur un bord", () => {
  it("prend le bord le plus proche, même à 12 px à côté (0,27 case)", () => {
    expect(bordLePlusProche({ x: 2.5, y: 3.27 }, grille)).toEqual(
      horizontal(2, 3),
    );
    expect(bordLePlusProche({ x: 4.8, y: 0.4 }, grille)).toEqual(
      vertical(5, 0),
    );
  });

  it("ne prend rien au milieu d'une case", () => {
    expect(bordLePlusProche({ x: 2.5, y: 3.5 }, grille)).toBeNull();
  });

  it("ne prend rien hors de la grille, mais prend son bord extérieur", () => {
    expect(bordLePlusProche({ x: -1, y: 2.5 }, grille)).toBeNull();
    expect(bordLePlusProche({ x: 8.1, y: 2.5 }, grille)).toEqual(
      vertical(8, 2),
    );
  });

  it("marche avec des coordonnées négatives, quand la grille a grandi vers le haut et la gauche", () => {
    const agrandie: Grille = {
      colonne: -2,
      ligne: -1,
      colonnes: 10,
      lignes: 9,
    };
    expect(bordLePlusProche({ x: -1.5, y: -0.9 }, agrandie)).toEqual(
      horizontal(-2, -1),
    );
  });
});

describe("un glissé le long des points", () => {
  it("pose un mur sur chaque bord parcouru, sans viser juste", () => {
    const changement = tracer(
      [],
      { x: 1.1, y: 2.2 },
      { x: 2, y: 2.1 },
      { x: 3.05, y: 1.8 },
      { x: 3.9, y: 2.15 },
    );
    expect(changement).toEqual({
      mode: "pose",
      bords: [horizontal(1, 2), horizontal(2, 2), horizontal(3, 2)],
    });
  });

  it("pose les murs d'un doigt décalé de 0,5 carreau de la ligne de points, vers l'intérieur ou l'extérieur", () => {
    const attendu = {
      mode: "pose",
      bords: [horizontal(1, 2), horizontal(2, 2), horizontal(3, 2)],
    };
    // 20 px = 0,45 carreau, de part et d'autre de la ligne y = 2.
    for (const y of [2.45, 1.55]) {
      expect(tracer([], { x: 1, y }, { x: 2.5, y }, { x: 4, y })).toEqual(
        attendu,
      );
    }
  });

  it("pose le mur du bord avec un doigt décalé de 20 px vers l'extérieur, sur chaque côté", () => {
    const dehors = -0.45;
    const fin = 8 + 0.45;
    expect(tracer([], { x: 1, y: dehors }, { x: 3, y: dehors })?.bords).toEqual(
      [horizontal(1, 0), horizontal(2, 0)],
    );
    expect(tracer([], { x: 1, y: fin }, { x: 3, y: fin })?.bords).toEqual([
      horizontal(1, 8),
      horizontal(2, 8),
    ]);
    expect(tracer([], { x: dehors, y: 1 }, { x: dehors, y: 3 })?.bords).toEqual(
      [vertical(0, 1), vertical(0, 2)],
    );
    expect(tracer([], { x: fin, y: 1 }, { x: fin, y: 3 })?.bords).toEqual([
      vertical(8, 1),
      vertical(8, 2),
    ]);
  });

  it("ne saute aucun bord quand le doigt va vite (deux positions éloignées)", () => {
    expect(tracer([], { x: 0, y: 0 }, { x: 0, y: 3 })?.bords).toEqual([
      vertical(0, 0),
      vertical(0, 1),
      vertical(0, 2),
    ]);
  });

  it("tourne au coin : le trait suit le bord du haut, puis celui de droite", () => {
    expect(
      tracer([], { x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 })?.bords,
    ).toEqual([horizontal(0, 0), horizontal(1, 0), vertical(2, 0)]);
  });

  it("ne pose pas de mur parasite en passant près d'un coin", () => {
    expect(
      tracer([], { x: 0, y: 0.1 }, { x: 1.05, y: 0.12 }, { x: 2, y: 0.1 })
        ?.bords,
    ).toEqual([horizontal(0, 0), horizontal(1, 0)]);
  });

  it("ne pose rien en travers d'une case, d'un coin au coin opposé", () => {
    expect(tracer([], { x: 1, y: 1 }, { x: 2, y: 2 })).toBeNull();
  });

  it("prend le bord où il commence et celui où il finit, s'ils sont parcourus à moitié", () => {
    expect(
      tracer([], { x: 0.5, y: 4 }, { x: 1, y: 4 }, { x: 2.6, y: 4 })?.bords,
    ).toEqual([horizontal(0, 4), horizontal(1, 4), horizontal(2, 4)]);
  });

  it("ne compte qu'une fois un bord parcouru en aller-retour", () => {
    expect(
      tracer([], { x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 })?.bords,
    ).toEqual([horizontal(0, 0)]);
  });

  it("ne garde, dans le trait, que les bords qu'il change", () => {
    expect(tracer([horizontal(1, 0)], { x: 0, y: 0 }, { x: 3, y: 0 })).toEqual({
      mode: "pose",
      bords: [horizontal(0, 0), horizontal(2, 0)],
    });
  });
});

describe("le premier bord décide du trait", () => {
  it("un glissé qui commence sur un mur efface les murs parcourus", () => {
    const murs = [horizontal(0, 0), horizontal(1, 0), vertical(5, 5)];
    expect(tracer(murs, { x: 0, y: 0 }, { x: 3, y: 0 })).toEqual({
      mode: "efface",
      bords: [horizontal(0, 0), horizontal(1, 0)],
    });
  });

  it("un simple appui pose un mur sur un bord vide, et retire celui d'un bord occupé", () => {
    expect(tracer([], { x: 2.5, y: 3.1 })).toEqual({
      mode: "pose",
      bords: [horizontal(2, 3)],
    });
    expect(tracer([horizontal(2, 3)], { x: 2.5, y: 3.1 })).toEqual({
      mode: "efface",
      bords: [horizontal(2, 3)],
    });
  });

  it("un appui au milieu d'une case ne change rien", () => {
    expect(tracer([], { x: 2.5, y: 3.5 })).toBeNull();
  });
});

describe("appliquer et défaire un trait", () => {
  const murs = [horizontal(0, 0), vertical(3, 3)];

  it("un trait qui pose ajoute ses murs ; le défaire les retire", () => {
    const changement = { mode: "pose" as const, bords: [horizontal(1, 0)] };
    const apres = appliquerLeTrait(murs, changement);
    expect(apres).toEqual([...murs, horizontal(1, 0)]);
    expect(defaireLeTrait(apres, changement)).toEqual(murs);
  });

  it("un trait qui efface retire ses murs ; le défaire les remet", () => {
    const changement = { mode: "efface" as const, bords: [horizontal(0, 0)] };
    const apres = appliquerLeTrait(murs, changement);
    expect(apres).toEqual([vertical(3, 3)]);
    expect(defaireLeTrait(apres, changement)).toEqual([
      vertical(3, 3),
      horizontal(0, 0),
    ]);
  });
});

describe("la grille grandit à l'approche de son bord", () => {
  const pose = (...bords: Bord[]) => ({ mode: "pose" as const, bords });

  it("un mur sur le bord du haut ajoute rangées en haut jusqu'à en garder une libre au-delà du mur voisin", () => {
    // Mur sur la ligne 0 : la grille remonte jusqu'à la ligne -2.
    expect(agrandirLaGrille(grille, pose(horizontal(3, 0)))).toEqual({
      colonne: 0,
      ligne: -2,
      colonnes: 8,
      lignes: 10,
    });
  });

  it("un mur sur le bord voisin à l'intérieur ajoute une rangée de ce côté", () => {
    expect(agrandirLaGrille(grille, pose(horizontal(3, 1)))).toEqual({
      colonne: 0,
      ligne: -1,
      colonnes: 8,
      lignes: 9,
    });
    expect(agrandirLaGrille(grille, pose(horizontal(3, 7)))).toEqual({
      ...grille,
      lignes: 9,
    });
    expect(agrandirLaGrille(grille, pose(vertical(1, 4)))).toEqual({
      colonne: -1,
      ligne: 0,
      colonnes: 9,
      lignes: 8,
    });
    expect(agrandirLaGrille(grille, pose(vertical(7, 4)))).toEqual({
      ...grille,
      colonnes: 9,
    });
  });

  it("un mur à deux carreaux du bord ou plus ne change rien", () => {
    expect(agrandirLaGrille(grille, pose(horizontal(3, 2)))).toBe(grille);
    expect(agrandirLaGrille(grille, pose(horizontal(3, 6)))).toBe(grille);
    expect(agrandirLaGrille(grille, pose(vertical(2, 3)))).toBe(grille);
    expect(agrandirLaGrille(grille, pose(vertical(6, 3)))).toBe(grille);
  });

  it("un mur vertical dans la rangée du haut fait aussi grandir le haut : il occupe cette rangée", () => {
    expect(agrandirLaGrille(grille, pose(vertical(4, 0)))).toEqual({
      colonne: 0,
      ligne: -2,
      colonnes: 8,
      lignes: 10,
    });
  });

  it("est stable : la grille déjà agrandie ne grandit plus pour les mêmes murs", () => {
    const bords = pose(horizontal(1, 0), horizontal(0, 0), vertical(0, 0));
    const une = agrandirLaGrille(grille, bords);
    expect(une).toEqual({ colonne: -2, ligne: -2, colonnes: 10, lignes: 10 });
    expect(agrandirLaGrille(une, bords)).toBe(une);
  });

  it("un trait qui efface ne fait pas grandir la grille", () => {
    expect(
      agrandirLaGrille(grille, { mode: "efface", bords: [horizontal(3, 0)] }),
    ).toBe(grille);
  });

  it("suit la grille déjà agrandie, en coordonnées négatives", () => {
    const agrandie: Grille = {
      colonne: -2,
      ligne: -1,
      colonnes: 10,
      lignes: 9,
    };
    expect(agrandirLaGrille(agrandie, pose(vertical(-1, 3)))).toEqual({
      colonne: -3,
      ligne: -1,
      colonnes: 11,
      lignes: 9,
    });
    expect(agrandirLaGrille(agrandie, pose(horizontal(0, 7)))).toEqual({
      ...agrandie,
      lignes: 10,
    });
  });

  it("s'arrête à 45 colonnes et 45 lignes : le mur se pose, la grille ne grandit plus de ce côté", () => {
    const presquePleine: Grille = {
      colonne: -11,
      ligne: 0,
      colonnes: 45,
      lignes: 44,
    };
    expect(
      agrandirLaGrille(
        presquePleine,
        pose(vertical(-11, 2), horizontal(-11, 0)),
      ),
    ).toEqual({ colonne: -11, ligne: -1, colonnes: 45, lignes: 45 });
    const auMaximum: Grille = { ...presquePleine, lignes: 45 };
    expect(agrandirLaGrille(auMaximum, pose(horizontal(0, 45)))).toBe(
      auMaximum,
    );
  });
});

describe("la grille d'un trait suit celle du plan", () => {
  it("un trait qui a grandi par le haut garde ses bords et trouve la nouvelle rangée", () => {
    const agrandie: Grille = { colonne: 0, ligne: -1, colonnes: 8, lignes: 9 };
    let trait = commencerUnTrait([], grille, { x: 0, y: 1 });
    trait = prolongerLeTrait(trait, { x: 1, y: 1 });
    trait = avecLaGrille(trait, agrandie);
    trait = prolongerLeTrait(trait, { x: 1, y: 0 });
    trait = prolongerLeTrait(trait, { x: 1, y: -1 });
    expect(finirLeTrait(trait)?.bords).toEqual([
      horizontal(0, 1),
      vertical(1, 0),
      vertical(1, -1),
    ]);
  });
});

describe("la grille grandit pour une case posée", () => {
  it("une case à un carreau du bord ou moins ajoute des rangées de ce côté", () => {
    // Case (0, 0) : ses bords touchent les points 0 et 1, grille de 0 à 8.
    expect(agrandirPourLaCase(grille, { colonne: 0, ligne: 0 })).toEqual({
      colonne: -2,
      ligne: -2,
      colonnes: 10,
      lignes: 10,
    });
  });

  it("une case à deux carreaux du bord ou plus ne change pas la grille", () => {
    expect(agrandirPourLaCase(grille, { colonne: 3, ligne: 3 })).toBe(grille);
    expect(agrandirPourLaCase(grille, { colonne: 2, ligne: 2 })).toBe(grille);
  });

  it("une case au bord droit et bas ajoute à droite et en bas", () => {
    expect(agrandirPourLaCase(grille, { colonne: 7, ligne: 7 })).toEqual({
      colonne: 0,
      ligne: 0,
      colonnes: 10,
      lignes: 10,
    });
  });

  it("ne dépasse pas 45 × 45", () => {
    const pleine: Grille = { colonne: 0, ligne: 0, colonnes: 45, lignes: 45 };
    expect(agrandirPourLaCase(pleine, { colonne: 0, ligne: 0 })).toBe(pleine);
  });
});

describe("memesBords", () => {
  const a: Bord = { sens: "horizontal", colonne: 1, ligne: 2 };
  const b: Bord = { sens: "vertical", colonne: 3, ligne: 4 };
  it("ignore l'ordre", () => {
    expect(memesBords([a, b], [b, a])).toBe(true);
  });
  it("distingue deux listes qui diffèrent d'un bord", () => {
    expect(memesBords([a, b], [a, { ...b, ligne: 5 }])).toBe(false);
    expect(memesBords([a], [a, b])).toBe(false);
  });
});
