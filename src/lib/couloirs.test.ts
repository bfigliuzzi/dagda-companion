import { describe, expect, it } from "vitest";
import type { Case } from "./cases";
import {
  appliquerLeCouloir,
  commencerUnCouloir,
  defaireLeCouloir,
  prolongerLeCouloir,
  type Couloir,
} from "./couloirs";
import type { Bord } from "./murs";
import type { Grille } from "./plans";

const grille: Grille = { colonne: 0, ligne: 0, colonnes: 12, lignes: 12 };

const h = (colonne: number, ligne: number): Bord => ({
  sens: "horizontal",
  colonne,
  ligne,
});
const v = (colonne: number, ligne: number): Bord => ({
  sens: "vertical",
  colonne,
  ligne,
});
const vide = (colonne: number, ligne: number): Case => ({
  colonne,
  ligne,
  chapitre: null,
  note: "",
  ordre: 0,
});

/** Un doigt qui passe par le centre de chaque carreau, en (colonne, ligne). */
function couloir(...carreaux: [number, number][]): Couloir {
  const [premier, ...suite] = carreaux;
  let c = commencerUnCouloir(grille, {
    x: premier[0] + 0.5,
    y: premier[1] + 0.5,
  });
  for (const [colonne, ligne] of suite) {
    c = prolongerLeCouloir(c, { x: colonne + 0.5, y: ligne + 0.5 });
  }
  return c;
}

const tri = (bords: Bord[]) =>
  [...bords].sort((a, b) =>
    `${a.sens}${a.colonne},${a.ligne}`.localeCompare(
      `${b.sens}${b.colonne},${b.ligne}`,
    ),
  );

describe("le chemin du doigt", () => {
  it("compte chaque carreau traversé, une seule fois de suite", () => {
    const c = couloir([3, 5], [3, 4], [3, 3]);
    expect(c.chemin).toEqual([
      { colonne: 3, ligne: 5 },
      { colonne: 3, ligne: 4 },
      { colonne: 3, ligne: 3 },
    ]);
  });

  it("un grand saut du doigt ne laisse aucun carreau de côté", () => {
    const c = couloir([2, 8], [2, 3]);
    expect(c.chemin.map((p) => p.ligne)).toEqual([8, 7, 6, 5, 4, 3]);
  });

  it("par un coin en diagonale, ajoute le carreau intermédiaire le plus proche du doigt", () => {
    // Du carreau (2, 2) au carreau (3, 3) en passant juste du côté de (3, 2).
    let c = commencerUnCouloir(grille, { x: 2.9, y: 2.5 });
    c = prolongerLeCouloir(c, { x: 3.0, y: 2.97 });
    c = prolongerLeCouloir(c, { x: 3.1, y: 3.1 });
    expect(c.chemin).toEqual([
      { colonne: 2, ligne: 2 },
      { colonne: 3, ligne: 2 },
      { colonne: 3, ligne: 3 },
    ]);

    // Et de l'autre côté du coin, par (2, 3).
    let d = commencerUnCouloir(grille, { x: 2.5, y: 2.9 });
    d = prolongerLeCouloir(d, { x: 2.97, y: 3.0 });
    d = prolongerLeCouloir(d, { x: 3.1, y: 3.1 });
    expect(d.chemin).toEqual([
      { colonne: 2, ligne: 2 },
      { colonne: 2, ligne: 3 },
      { colonne: 3, ligne: 3 },
    ]);
  });

  it("ne sort pas d'une grille de 45 colonnes", () => {
    const pleine: Grille = { colonne: 0, ligne: 0, colonnes: 45, lignes: 12 };
    let c = commencerUnCouloir(pleine, { x: 42.5, y: 5.5 });
    c = prolongerLeCouloir(c, { x: 60, y: 5.5 });
    expect(c.chemin.at(-1)).toEqual({ colonne: 44, ligne: 5 });
  });

  it("la grille grandit avec le chemin, jusqu'à garder une rangée libre", () => {
    const petite: Grille = { colonne: 0, ligne: 0, colonnes: 8, lignes: 8 };
    let c = commencerUnCouloir(petite, { x: 4.5, y: 5.5 });
    c = prolongerLeCouloir(c, { x: 4.5, y: 0.5 });
    expect(c.grille.ligne).toBeLessThan(0);
  });
});

describe("les cases et les murs d'un couloir", () => {
  it("du sud au nord sur cinq carreaux : cinq cases, murs est et ouest, bouts ouverts", () => {
    const c = couloir([3, 6], [3, 5], [3, 4], [3, 3], [3, 2]);
    const { cases, murs } = appliquerLeCouloir([], [], c);
    expect(cases).toHaveLength(5);
    expect(tri(murs)).toEqual(
      tri([2, 3, 4, 5, 6].flatMap((l) => [v(3, l), v(4, l)])),
    );
  });

  it("un virage du sud vers l'est : murs nord et ouest au coude, côtés traversés ouverts", () => {
    const c = couloir([3, 5], [3, 4], [4, 4], [5, 4]);
    const { murs } = appliquerLeCouloir([], [], c);
    expect(tri(murs)).toEqual(
      tri([
        v(3, 5),
        v(4, 5), // (3,5), bout sud : est et ouest
        v(3, 4),
        h(3, 4), // coude (3,4) : ouest et nord
        h(4, 4),
        h(4, 5), // (4,4) : nord et sud
        h(5, 4),
        h(5, 5), // (5,4), bout est : nord et sud
      ]),
    );
  });

  it("un appui seul (un carreau) pose sa case et aucun mur", () => {
    const c = couloir([3, 3]);
    const { cases, murs, changement } = appliquerLeCouloir([], [], c);
    expect(murs).toEqual([]);
    expect(cases).toEqual([vide(3, 3)]);
    expect(changement.casesPosees).toEqual([{ colonne: 3, ligne: 3 }]);
  });

  it("commencer sur une case déjà posée : pas de mur entre elle et la suivante, même s'il y en avait un", () => {
    const c = couloir([3, 5], [3, 4]);
    const { murs, changement } = appliquerLeCouloir([vide(3, 5)], [h(3, 5)], c);
    expect(murs).not.toContainEqual(h(3, 5));
    expect(changement.mursEffaces).toEqual([h(3, 5)]);
    expect(changement.casesPosees).toEqual([{ colonne: 3, ligne: 4 }]);
  });

  it("traverser un mur déjà tracé l'efface, sans toucher aux autres", () => {
    const c = couloir([3, 5], [3, 4], [3, 3]);
    const { murs } = appliquerLeCouloir([], [h(3, 4), h(9, 9)], c);
    expect(murs).toContainEqual(h(9, 9));
    expect(murs).not.toContainEqual(h(3, 4));
  });

  it("une boucle qui recroise une de ses cases retire le mur qu'elle venait d'y poser", () => {
    // Un carrefour : du sud au nord par (3,4), puis de l'ouest vers l'est par (3,4).
    const c = couloir(
      [3, 6],
      [3, 5],
      [3, 4],
      [3, 3],
      [2, 3],
      [2, 4],
      [3, 4],
      [4, 4],
    );
    const { murs } = appliquerLeCouloir([], [], c);
    // (3,4) est traversé vers l'ouest... côtés ouest et est ouverts après le recroisement.
    expect(murs).not.toContainEqual(v(3, 4));
    expect(murs).not.toContainEqual(v(4, 4));
  });

  it("deux couloirs côte à côte restent séparés par un mur ; un mur déjà là ne change pas", () => {
    const avant = appliquerLeCouloir([], [], couloir([3, 6], [3, 5], [3, 4]));
    const apres = appliquerLeCouloir(
      avant.cases,
      avant.murs,
      couloir([4, 6], [4, 5], [4, 4]),
    );
    // Le mur est de la première colonne est aussi le mur ouest de la seconde.
    expect(
      apres.murs.filter((m) => m.sens === "vertical" && m.colonne === 4),
    ).toHaveLength(3);
    expect(apres.changement.mursPoses).not.toContainEqual(v(4, 5));
    expect(apres.murs).toHaveLength(avant.murs.length + 3);
  });

  it("un glissé ne retire jamais de case", () => {
    const existantes = [vide(9, 9), vide(3, 5)];
    const { cases } = appliquerLeCouloir(
      existantes,
      [],
      couloir([3, 5], [3, 4]),
    );
    expect(cases).toEqual(expect.arrayContaining(existantes));
    expect(cases).toHaveLength(3);
  });

  it("« Annuler » défait cases posées, murs posés et murs effacés, mais garde une case devenue numérotée", () => {
    const casesAvant = [vide(3, 5)];
    const mursAvant = [h(3, 5), h(9, 9)];
    const { cases, murs, changement } = appliquerLeCouloir(
      casesAvant,
      mursAvant,
      couloir([3, 5], [3, 4], [3, 3]),
    );
    const defait = defaireLeCouloir(cases, murs, changement);
    expect(defait.cases).toEqual(casesAvant);
    expect(tri(defait.murs)).toEqual(tri(mursAvant));

    const numerotee = cases.map((c) =>
      c.ligne === 4 ? { ...c, chapitre: 12 } : c,
    );
    expect(defaireLeCouloir(numerotee, murs, changement).cases).toContainEqual(
      expect.objectContaining({ ligne: 4, chapitre: 12 }),
    );
  });
});
