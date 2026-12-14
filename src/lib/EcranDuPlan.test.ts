import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App.svelte";
import type { Case } from "./cases";
import type { Bord } from "./murs";
import { unNouveauPlan, type Plan } from "./plans";
import { lireAventure } from "./stockage";
import { enregistrerAventure } from "./test/uneAventure";

/**
 * Le lecteur trace au doigt sur la grille. Dans jsdom, la grille est collée en
 * haut à gauche de l'écran (0, 0). Les positions des tests sont en cases, dans
 * les coordonnées du plan, comme les murs : elles ne changent pas quand la
 * grille grandit. `glisser` les convertit en pixels d'écran avec le coin
 * actuel de la grille (le `viewBox` du dessin), car un vrai doigt, lui, ne
 * bouge pas quand la grille grandit sous lui.
 */
const COTE = 44;

const horizontal = (colonne: number, ligne: number): Bord => ({
  sens: "horizontal",
  colonne,
  ligne,
});

function unPlan(murs: Bord[] = []): Plan {
  return { ...unNouveauPlan("Souterrains", []), murs, outil: "murs" };
}

async function ouvrirLePlan() {
  render(App);
  const lecteur = userEvent.setup();
  await lecteur.click(
    within(screen.getByRole("region", { name: "Plans" })).getByRole("button", {
      name: /^Souterrains/,
    }),
  );
  return lecteur;
}

const grille = () => screen.getByRole("img", { name: /Grille du plan/ });

/** Un trait du doigt passant par chaque position, en cases. */
async function glisser(...positions: [number, number][]) {
  const [depart, ...suite] = positions;
  await fireEvent.pointerDown(grille(), doigt(...depart));
  for (const position of suite) {
    await fireEvent.pointerMove(grille(), doigt(...position));
  }
  const fin = suite.at(-1) ?? depart;
  await fireEvent.pointerUp(grille(), doigt(...fin));
}

/** Un doigt à une position du plan, en cases, sur l'écran tel qu'il est maintenant. */
function doigt(x: number, y: number) {
  const [x0, y0] = grille().getAttribute("viewBox")!.split(" ").map(Number);
  return {
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: x * COTE - x0,
    clientY: y * COTE - y0,
  };
}

/** Les murs dessinés, en px : « x1,y1 x2,y2 ». */
function mursDessines(etat = "mur") {
  return Array.from(
    grille().querySelectorAll(`line[data-etat="${etat}"]`),
    (ligne) =>
      `${ligne.getAttribute("x1")},${ligne.getAttribute("y1")} ${ligne.getAttribute("x2")},${ligne.getAttribute("y2")}`,
  );
}

const mursEnregistres = () => lireAventure(localStorage)!.plans[0].murs;
const annuler = () => screen.getByRole("button", { name: "Annuler" });
const indice = () =>
  screen.queryByText("Glissez le doigt le long des points pour tracer un mur.");

describe("tracer des murs", () => {
  it("un glissé le long des points pose un mur sur chaque bord parcouru, sans viser juste, et l'enregistre", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    expect(indice()).toBeInTheDocument();

    await glisser([1.1, 2.2], [2, 2.1], [3.05, 1.85], [3.95, 2.1]);

    expect(mursDessines()).toEqual([
      "44,88 88,88",
      "88,88 132,88",
      "132,88 176,88",
    ]);
    expect(mursEnregistres()).toEqual([
      horizontal(1, 2),
      horizontal(2, 2),
      horizontal(3, 2),
    ]);
    // Le plan n'est plus vide : l'indice a fait son office.
    expect(indice()).not.toBeInTheDocument();
  });

  it("un glissé qui commence sur un mur efface les murs parcourus", async () => {
    enregistrerAventure({
      plans: [unPlan([horizontal(0, 0), horizontal(1, 0), horizontal(5, 5)])],
    });
    await ouvrirLePlan();

    await glisser([0, 0], [1, 0.1], [3, 0]);

    expect(mursDessines()).toEqual(["220,220 264,220"]);
    expect(mursEnregistres()).toEqual([horizontal(5, 5)]);
  });

  it("un appui sur un bord pose un mur s'il n'y en a pas, et le retire s'il y en a un", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();

    await glisser([2.5, 3.2]);
    expect(mursDessines()).toEqual(["88,132 132,132"]);

    await glisser([2.4, 2.9]);
    expect(mursDessines()).toEqual([]);
    expect(mursEnregistres()).toEqual([]);
  });

  it("un appui au milieu d'une case ne pose rien", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    await glisser([2.5, 3.5]);
    expect(mursDessines()).toEqual([]);
  });
});

describe("le mur effacé", () => {
  beforeEach(() =>
    enregistrerAventure({ plans: [unPlan([horizontal(0, 0)])] }),
  );
  afterEach(() => vi.useRealTimers());

  it("reste en craie rouge, puis disparaît au bout de 1,2 s", async () => {
    await ouvrirLePlan();
    expect(mursDessines("efface")).toEqual([]);
    vi.useFakeTimers();

    await glisser([0.5, 0]);
    expect(mursDessines()).toEqual([]);
    expect(mursDessines("efface")).toEqual(["0,0 44,0"]);

    vi.advanceTimersByTime(1199);
    await vi.waitFor(() => expect(mursDessines("efface")).toHaveLength(1));
    vi.advanceTimersByTime(1);
    await vi.waitFor(() => expect(mursDessines("efface")).toEqual([]));
  });
});

describe("annuler", () => {
  it("est désactivé tant qu'il n'y a rien à défaire", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    expect(annuler()).toBeDisabled();
  });

  it("défait le dernier trait entier, puis celui d'avant", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    const lecteur = await ouvrirLePlan();

    await glisser([0, 0], [0, 2]);
    await glisser([3, 3], [6, 3]);
    expect(mursDessines()).toHaveLength(5);
    expect(annuler()).toBeEnabled();

    await lecteur.click(annuler());
    expect(mursDessines()).toEqual(["0,0 0,44", "0,44 0,88"]);
    expect(mursEnregistres()).toHaveLength(2);

    await lecteur.click(annuler());
    expect(mursDessines()).toEqual([]);
    expect(annuler()).toBeDisabled();
  });

  it("défait un effacement : les murs effacés reviennent", async () => {
    enregistrerAventure({
      plans: [unPlan([horizontal(0, 0), horizontal(1, 0)])],
    });
    const lecteur = await ouvrirLePlan();

    await glisser([0, 0], [2, 0]);
    expect(mursDessines()).toEqual([]);

    await lecteur.click(annuler());
    expect(mursDessines()).toEqual(["0,0 44,0", "44,0 88,0"]);
    expect(mursEnregistres()).toEqual([horizontal(0, 0), horizontal(1, 0)]);
  });
});

describe("la barre du bas", () => {
  it("porte le contrôle « Murs / Cases », sur Murs quand le plan a été laissé en mode Murs, et « Annuler »", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    const barre = within(screen.getByTestId("dock"));
    const outil = barre.getByRole("radiogroup", { name: "Outil" });
    expect(within(outil).getByRole("radio", { name: "Murs" })).toBeChecked();
    expect(
      within(outil).getByRole("radio", { name: "Cases" }),
    ).not.toBeChecked();
    expect(barre.getByRole("button", { name: "Annuler" })).toBeInTheDocument();
  });

  it("en mode Cases, un glissé pose un couloir sans ouvrir de panneau ; en mode Murs, le même glissé trace un mur", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(screen.getByRole("radio", { name: "Cases" })).toBeChecked();

    await glisser([4.5, 4.5], [7.5, 4.5]);
    expect(screen.getAllByRole("button", { name: /^Case / })).toHaveLength(4);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await lecteur.click(screen.getByRole("radio", { name: "Murs" }));
    const avant = mursDessines().length;
    await glisser([2, 2], [4, 2]);
    expect(mursDessines()).toHaveLength(avant + 2);
  });
});

describe("retrouver ses murs", () => {
  it("après avoir fermé puis rouvert l'app, les murs tracés sont là", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    await glisser([1, 1], [1, 3]);
    cleanup();

    await ouvrirLePlan();
    expect(mursDessines()).toEqual(["44,44 44,88", "44,88 44,132"]);
    // Rien à défaire en rouvrant : l'historique tient à l'écran ouvert.
    expect(annuler()).toBeDisabled();
  });
});

const nomDeLaGrille = () => grille().getAttribute("aria-label");
const grilleEnregistree = () => lireAventure(localStorage)!.plans[0].grille;

describe("la grille grandit", () => {
  it("un mur tracé sur le bord du haut ajoute des rangées en haut ; les murs gardent leur place dans le plan", async () => {
    enregistrerAventure({ plans: [unPlan([horizontal(2, 3)])] });
    await ouvrirLePlan();

    await glisser([3, 0], [5, 0]);

    expect(nomDeLaGrille()).toMatch(/8 colonnes sur 10 lignes/);
    expect(grilleEnregistree()).toEqual({
      colonne: 0,
      ligne: -2,
      colonnes: 8,
      lignes: 10,
    });
    expect(mursDessines()).toEqual([
      "88,132 132,132",
      "132,0 176,0",
      "176,0 220,0",
    ]);
  });

  it("un mur sur le bord voisin à l'intérieur ajoute déjà une rangée", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    await glisser([3, 1], [5, 1]);
    expect(nomDeLaGrille()).toMatch(/8 colonnes sur 9 lignes/);
    expect(grilleEnregistree()).toMatchObject({ ligne: -1, lignes: 9 });
  });

  it("un mur tracé à deux carreaux du bord ou plus ne change pas la taille", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    await glisser([2, 2], [5, 2]);
    expect(nomDeLaGrille()).toMatch(/8 colonnes sur 8 lignes/);
  });

  it("grandit pendant le glissé : le doigt prolonge le mur dans la rangée qui vient d'apparaître, sans se lever", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();

    await fireEvent.pointerDown(grille(), doigt(3, 0));
    await fireEvent.pointerMove(grille(), doigt(4, 0));
    // Le doigt est encore posé : la grille a déjà grandi en haut, et rien d'autre n'est enregistré que sa taille.
    expect(nomDeLaGrille()).toMatch(/8 colonnes sur 10 lignes/);
    expect(grilleEnregistree()).toMatchObject({ ligne: -2, lignes: 10 });
    expect(mursEnregistres()).toEqual([]);

    // Le mur continue vers le haut, dans la place qui vient d'apparaître.
    await fireEvent.pointerMove(grille(), doigt(4, -1));
    await fireEvent.pointerMove(grille(), doigt(4, -2));
    await fireEvent.pointerUp(grille(), doigt(4, -2));

    expect(mursEnregistres()).toEqual([
      horizontal(3, 0),
      { sens: "vertical", colonne: 4, ligne: -1 },
      { sens: "vertical", colonne: 4, ligne: -2 },
    ]);
    // Arrivé sur le nouveau bord du haut, le trait a fait grandir encore.
    expect(grilleEnregistree()).toMatchObject({ ligne: -4, lignes: 12 });
  });

  it("par la gauche en plein glissé, les murs déjà tracés et le trait gardent leur place dans le plan", async () => {
    enregistrerAventure({ plans: [unPlan([horizontal(4, 4)])] });
    await ouvrirLePlan();

    await fireEvent.pointerDown(grille(), doigt(2, 5));
    await fireEvent.pointerMove(grille(), doigt(1, 5));
    expect(nomDeLaGrille()).toMatch(/9 colonnes sur 8 lignes/);
    await fireEvent.pointerMove(grille(), doigt(0, 5));
    await fireEvent.pointerUp(grille(), doigt(0, 5));
    expect(nomDeLaGrille()).toMatch(/10 colonnes sur 8 lignes/);

    expect(mursEnregistres()).toEqual([
      horizontal(4, 4),
      horizontal(1, 5),
      horizontal(0, 5),
    ]);
    expect(mursDessines()).toContain("176,176 220,176");
    expect(mursDessines()).toContain("0,220 44,220");
  });

  it("un trait qui efface ne fait pas grandir la grille", async () => {
    enregistrerAventure({
      plans: [unPlan([horizontal(3, 0), horizontal(4, 0)])],
    });
    await ouvrirLePlan();
    await glisser([3, 0], [5, 0]);
    expect(mursEnregistres()).toEqual([]);
    expect(nomDeLaGrille()).toMatch(/8 colonnes sur 8 lignes/);
  });

  it("« Annuler » retire le mur mais garde la taille", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    const lecteur = await ouvrirLePlan();
    await glisser([8, 2], [8, 4]);
    expect(nomDeLaGrille()).toMatch(/10 colonnes sur 8 lignes/);

    await lecteur.click(annuler());
    expect(mursDessines()).toEqual([]);
    expect(nomDeLaGrille()).toMatch(/10 colonnes sur 8 lignes/);
  });

  it("ne dépasse pas 45 colonnes ni 45 lignes ; le mur se pose quand même", async () => {
    const pleine = { colonne: 0, ligne: 0, colonnes: 45, lignes: 45 };
    enregistrerAventure({ plans: [{ ...unPlan(), grille: pleine }] });
    await ouvrirLePlan();
    await glisser([10, 45], [12, 45]);
    expect(mursEnregistres()).toEqual([horizontal(10, 45), horizontal(11, 45)]);
    expect(grilleEnregistree()).toEqual(pleine);
  });

  it("la taille de la grille est retrouvée après avoir fermé puis rouvert l'app", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    await glisser([0, 3], [0, 5]);
    cleanup();

    await ouvrirLePlan();
    expect(nomDeLaGrille()).toMatch(/10 colonnes sur 8 lignes/);
    expect(mursDessines()).toEqual(["0,132 0,176", "0,176 0,220"]);
  });
});

describe("deux doigts", () => {
  const doigt = (pointerId: number, x: number, y: number) => ({
    pointerId,
    pointerType: "touch",
    isPrimary: pointerId === 1,
    clientX: x * COTE,
    clientY: y * COTE,
  });

  it("un second doigt posé pendant un trait l'abandonne : aucun mur, rien à annuler", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();

    await fireEvent.pointerDown(grille(), doigt(1, 1, 1));
    await fireEvent.pointerMove(grille(), doigt(1, 3, 1));
    expect(mursDessines()).toHaveLength(2);

    await fireEvent.pointerDown(grille(), doigt(2, 1, 3));
    expect(mursDessines()).toEqual([]);
    await fireEvent.pointerMove(grille(), doigt(1, 3, 2));
    await fireEvent.pointerMove(grille(), doigt(2, 1, 4));
    await fireEvent.pointerUp(grille(), doigt(2, 1, 4));
    // Le premier doigt continue seul : il ne trace plus, le geste est un défilement.
    await fireEvent.pointerMove(grille(), doigt(1, 5, 2));
    await fireEvent.pointerUp(grille(), doigt(1, 5, 2));

    expect(mursDessines()).toEqual([]);
    expect(mursEnregistres()).toEqual([]);
    expect(annuler()).toBeDisabled();

    // Le geste suivant, à un doigt, trace de nouveau.
    await glisser([1, 1], [2, 1]);
    expect(mursDessines()).toHaveLength(1);
  });
});

describe("numéroter et annoter une case", () => {
  const uneCase = (
    colonne: number,
    ligne: number,
    chapitre: number | null,
    note = "",
    ordre = 1,
  ): Case => ({ colonne, ligne, chapitre, note, ordre });

  async function ouvrirEnModeCases(cases: Case[] = []) {
    enregistrerAventure({ plans: [{ ...unPlan(), cases }] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    return lecteur;
  }

  const caseNommee = (nom: string | RegExp) =>
    screen.getByRole("button", { name: nom });
  const panneau = () => screen.getByRole("dialog");
  const cases = () => lireAventure(localStorage)!.plans[0].cases;
  const textes = () =>
    Array.from(grille().querySelectorAll("text"), (t) => t.textContent);

  /** Un appui du doigt, sans bouger, sur l'élément. */
  async function appuyer(element: Element) {
    const doigt = { pointerId: 1, pointerType: "touch", isPrimary: true };
    await fireEvent.pointerDown(element, doigt);
    await fireEvent.pointerUp(element, doigt);
    await fireEvent.click(element, { detail: 1 });
  }

  it("en mode Cases, chaque case est un bouton nommé : colonne-ligne depuis 1, numéro et note", async () => {
    await ouvrirEnModeCases([
      uneCase(2, 4, 47, "clé"),
      uneCase(0, 0, 3),
      uneCase(7, 7, null, "piège"),
    ]);
    expect(caseNommee("Case 3-5, chapitre 47, note : clé")).toBeInTheDocument();
    expect(caseNommee("Case 1-1, chapitre 3")).toBeInTheDocument();
    expect(caseNommee("Case 8-8, note : piège")).toBeInTheDocument();
    expect(caseNommee("Carreau 2-1, vide")).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: /^(Case|Carreau) / }),
    ).toHaveLength(64);
  });

  it("en mode Murs, les cases ne sont pas des boutons", async () => {
    enregistrerAventure({
      plans: [{ ...unPlan(), cases: [uneCase(2, 4, 47)] }],
    });
    await ouvrirLePlan();
    expect(
      screen.queryByRole("button", { name: /^(Case|Carreau) / }),
    ).toBeNull();
  });

  it("un appui sur une case ouvre le panneau avec le chapitre, la note et « Retirer la case »", async () => {
    await ouvrirEnModeCases();
    await appuyer(caseNommee("Carreau 3-5, vide"));

    const dialogue = within(panneau());
    expect(panneau()).toHaveAccessibleName("Case 3-5");
    expect(dialogue.getByRole("spinbutton", { name: "Chapitre" })).toHaveValue(
      null,
    );
    expect(dialogue.getByRole("textbox", { name: "Note" })).toHaveValue("");
    expect(
      dialogue.getByRole("button", { name: "Retirer la case" }),
    ).toBeInTheDocument();
  });

  it("écrire le chapitre et la note enregistre à chaque modification, et la case les montre", async () => {
    const lecteur = await ouvrirEnModeCases();
    await appuyer(caseNommee("Carreau 3-5, vide"));

    await lecteur.type(
      screen.getByRole("spinbutton", { name: "Chapitre" }),
      "47",
    );
    expect(cases()).toEqual([uneCase(2, 4, 47, "", 1)]);

    await lecteur.type(screen.getByRole("textbox", { name: "Note" }), "clé");
    expect(cases()).toEqual([uneCase(2, 4, 47, "clé", 1)]);

    await lecteur.click(screen.getByRole("button", { name: "Fermer" }));
    expect(textes()).toEqual(["47"]);
    expect(caseNommee("Case 3-5, chapitre 47, note : clé")).toBeInTheDocument();
    // La note se signale par un petit trait en coin.
    expect(grille().querySelectorAll('[data-etat="note"]')).toHaveLength(1);
  });

  it("le panneau montre la note en entier et les boutons + et - changent le chapitre", async () => {
    const lecteur = await ouvrirEnModeCases([
      uneCase(1, 1, 9, "porte fermée à clé"),
    ]);
    await appuyer(caseNommee(/^(Case|Carreau) 2-2/));
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveValue(
      "porte fermée à clé",
    );
    await lecteur.click(
      screen.getByRole("button", { name: "Augmenter Chapitre" }),
    );
    expect(cases()[0].chapitre).toBe(10);
  });

  it("la note est limitée à 60 caractères", async () => {
    await ouvrirEnModeCases();
    await appuyer(caseNommee("Carreau 1-1, vide"));
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveAttribute(
      "maxlength",
      "60",
    );
  });

  it("effacer le chapitre garde la note, effacer la note garde le chapitre", async () => {
    const lecteur = await ouvrirEnModeCases([uneCase(0, 0, 12, "clé")]);
    await appuyer(caseNommee(/^(Case|Carreau) 1-1/));
    await lecteur.clear(screen.getByRole("spinbutton", { name: "Chapitre" }));
    expect(cases()).toEqual([uneCase(0, 0, null, "clé", 1)]);
    await lecteur.clear(screen.getByRole("textbox", { name: "Note" }));
    expect(cases()).toEqual([uneCase(0, 0, null, "", 1)]);
    expect(caseNommee("Case 1-1")).toBeInTheDocument();
  });

  it("« Retirer la case » enlève la case, son numéro et sa note, et ferme le panneau", async () => {
    const lecteur = await ouvrirEnModeCases([
      uneCase(2, 4, 47, "clé"),
      uneCase(0, 0, 3),
    ]);
    await appuyer(caseNommee(/^(Case|Carreau) 3-5/));
    await lecteur.click(
      screen.getByRole("button", { name: "Retirer la case" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(cases()).toEqual([uneCase(0, 0, 3)]);
    expect(caseNommee("Carreau 3-5, vide")).toBeInTheDocument();
    expect(textes()).toEqual(["3"]);
  });

  it("un numéro déjà présent dans une autre case affiche un indice, sans rien bloquer", async () => {
    const lecteur = await ouvrirEnModeCases([uneCase(5, 1, 47)]);
    await appuyer(caseNommee("Carreau 4-4, vide"));
    const champ = screen.getByRole("spinbutton", { name: "Chapitre" });

    await lecteur.type(champ, "12");
    expect(within(panneau()).queryByRole("status")).not.toBeInTheDocument();

    await lecteur.clear(champ);
    await lecteur.type(champ, "47");
    expect(within(panneau()).getByRole("status")).toHaveTextContent(
      "Le § 47 est déjà sur la case 6-2.",
    );
    // Rien n'est bloqué : le numéro est enregistré.
    expect(cases().find((c) => c.colonne === 3)?.chapitre).toBe(47);
  });

  it("un chapitre hors de 1 à 9999 n'est pas enregistré", async () => {
    const lecteur = await ouvrirEnModeCases([uneCase(0, 0, 12)]);
    await appuyer(caseNommee(/^(Case|Carreau) 1-1/));
    await lecteur.clear(screen.getByRole("spinbutton", { name: "Chapitre" }));
    await lecteur.type(
      screen.getByRole("spinbutton", { name: "Chapitre" }),
      "0",
    );
    expect(cases()).toEqual([uneCase(0, 0, null, "", 1)]);
  });

  it("un appui au doigt sur une case ouvre le panneau, un glissé non", async () => {
    await ouvrirEnModeCases();
    const doigt = (x: number, y: number) => ({
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      clientX: x,
      clientY: y,
    });
    const bouton = caseNommee("Carreau 4-4, vide");
    const clic = { detail: 1 };
    await fireEvent.pointerDown(bouton, doigt(150, 60));
    await fireEvent.pointerMove(bouton, doigt(190, 60));
    await fireEvent.pointerUp(bouton, doigt(190, 60));
    await fireEvent.click(bouton, clic);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    await fireEvent.pointerDown(bouton, doigt(150, 60));
    await fireEvent.pointerUp(bouton, doigt(152, 61));
    await fireEvent.click(bouton, clic);
    expect(panneau()).toHaveAccessibleName("Case 4-4");
  });

  it("deux doigts qui défilent sur les cases n'ouvrent rien", async () => {
    await ouvrirEnModeCases();
    const doigt = (pointerId: number, x: number, y: number) => ({
      pointerId,
      pointerType: "touch",
      isPrimary: pointerId === 1,
      clientX: x,
      clientY: y,
    });
    const bouton = caseNommee("Carreau 4-4, vide");
    await fireEvent.pointerDown(bouton, doigt(1, 150, 60));
    await fireEvent.pointerDown(bouton, doigt(2, 250, 60));
    await fireEvent.pointerUp(bouton, doigt(2, 250, 60));
    await fireEvent.pointerUp(bouton, doigt(1, 150, 60));
    await fireEvent.click(bouton, { detail: 1 });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("numéros et notes sont retrouvés après avoir fermé puis rouvert l'app", async () => {
    const lecteur = await ouvrirEnModeCases();
    await appuyer(caseNommee("Carreau 3-5, vide"));
    await lecteur.type(
      screen.getByRole("spinbutton", { name: "Chapitre" }),
      "47",
    );
    await lecteur.type(screen.getByRole("textbox", { name: "Note" }), "clé");
    cleanup();

    const relecteur = await ouvrirLePlan();
    expect(textes()).toEqual(["47"]);
    await relecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(caseNommee("Case 3-5, chapitre 47, note : clé")).toBeInTheDocument();
  });

  it("une case notée garde ses coordonnées quand la grille grandit par le haut", async () => {
    const lecteur = await ouvrirEnModeCases();
    await appuyer(caseNommee("Carreau 4-4, vide"));
    await lecteur.type(
      screen.getByRole("spinbutton", { name: "Chapitre" }),
      "5",
    );
    await lecteur.click(screen.getByRole("button", { name: "Fermer" }));
    await lecteur.click(screen.getByRole("radio", { name: "Murs" }));
    await glisser([2, 0], [4, 0]);

    expect(cases()).toEqual([uneCase(3, 3, 5)]);
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(caseNommee("Case 4-6, chapitre 5")).toBeInTheDocument();
  });
});

describe("poser et retirer une case d'un appui", () => {
  const caseVide = (colonne: number, ligne: number): Case => ({
    colonne,
    ligne,
    chapitre: null,
    note: "",
    ordre: 0,
  });
  const vertical = (colonne: number, ligne: number): Bord => ({
    sens: "vertical",
    colonne,
    ligne,
  });

  async function ouvrirEnModeCases(plan: Partial<Plan> = {}) {
    enregistrerAventure({ plans: [{ ...unPlan(), ...plan }] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    return lecteur;
  }

  /** Un appui du doigt, sans bouger, sur l'élément. */
  async function appuyer(element: Element) {
    const doigt = { pointerId: 1, pointerType: "touch", isPrimary: true };
    await fireEvent.pointerDown(element, doigt);
    await fireEvent.pointerUp(element, doigt);
    await fireEvent.click(element, { detail: 1 });
  }

  const carreau = (nom: string | RegExp) =>
    screen.getByRole("button", { name: nom });
  const voiles = () => grille().querySelectorAll('rect[data-etat="voile"]');
  const enregistre = () => lireAventure(localStorage)!.plans[0];

  it("un appui sur un carreau vide pose une case sans mur et ouvre son panneau", async () => {
    await ouvrirEnModeCases();
    await appuyer(carreau("Carreau 4-4, vide"));

    expect(screen.getByRole("dialog")).toHaveAccessibleName("Case 4-4");
    expect(enregistre().cases).toEqual([caseVide(3, 3)]);
    expect(enregistre().murs).toEqual([]);
    expect(carreau("Case 4-4")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Carreau 4-4, vide" }),
    ).toBeNull();
  });

  it("un glissé de plus de 10 px qui reste dans un carreau vide fait comme un appui : une case sans mur, et son panneau", async () => {
    await ouvrirEnModeCases();
    await glisser([3.1, 3.1], [3.9, 3.8]);

    expect(screen.getByRole("dialog")).toHaveAccessibleName("Case 4-4");
    expect(enregistre().cases).toEqual([caseVide(3, 3)]);
    expect(enregistre().murs).toEqual([]);
  });

  it("une case se voit par un voile, même sans numéro, sans note ni mur", async () => {
    await ouvrirEnModeCases();
    expect(voiles()).toHaveLength(0);
    await appuyer(carreau("Carreau 4-4, vide"));
    expect(voiles()).toHaveLength(1);
    expect(grille().querySelectorAll("text")).toHaveLength(0);
    expect(mursDessines()).toEqual([]);
  });

  it("un appui sur une case déjà posée rouvre son panneau sans rien changer", async () => {
    await ouvrirEnModeCases({ cases: [caseVide(3, 3)] });
    await appuyer(carreau("Case 4-4"));
    expect(screen.getByRole("dialog")).toHaveAccessibleName("Case 4-4");
    expect(enregistre().cases).toEqual([caseVide(3, 3)]);
  });

  it("effacer le numéro et la note d'une case la laisse posée", async () => {
    const lecteur = await ouvrirEnModeCases();
    await appuyer(carreau("Carreau 4-4, vide"));
    const champ = screen.getByRole("spinbutton", { name: "Chapitre" });
    await lecteur.type(champ, "47");
    await lecteur.clear(champ);
    expect(enregistre().cases).toHaveLength(1);
    expect(voiles()).toHaveLength(1);
  });

  it("« Retirer la case » enlève la case et ceux de ses murs qui ne touchent aucune autre case", async () => {
    const lecteur = await ouvrirEnModeCases({
      cases: [caseVide(3, 3), caseVide(4, 3)],
      murs: [
        horizontal(3, 3), // haut de la case retirée : sans autre case
        vertical(4, 3), // partagé avec la case voisine : il reste
        horizontal(6, 6), // loin de la case : il reste
      ],
    });
    await appuyer(carreau("Case 4-4"));
    await lecteur.click(
      screen.getByRole("button", { name: "Retirer la case" }),
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(enregistre().cases).toEqual([caseVide(4, 3)]);
    expect(enregistre().murs).toEqual([vertical(4, 3), horizontal(6, 6)]);
    expect(carreau("Carreau 4-4, vide")).toBeInTheDocument();
    expect(voiles()).toHaveLength(1);
  });

  it("une case posée à un carreau du bord ajoute des rangées de ce côté, jusqu'à 45 × 45", async () => {
    await ouvrirEnModeCases();
    await appuyer(carreau("Carreau 1-1, vide"));
    expect(enregistre().grille).toEqual({
      colonne: -2,
      ligne: -2,
      colonnes: 10,
      lignes: 10,
    });
    // La case garde ses coordonnées du plan ; son nom suit la grille.
    expect(enregistre().cases).toEqual([caseVide(0, 0)]);
    expect(carreau("Case 3-3")).toBeInTheDocument();
  });

  it("à 45 × 45, une case posée au bord ne fait plus grandir la grille", async () => {
    const pleine = { colonne: 0, ligne: 0, colonnes: 45, lignes: 45 };
    await ouvrirEnModeCases({ grille: pleine });
    await appuyer(carreau("Carreau 1-1, vide"));
    expect(enregistre().grille).toEqual(pleine);
    expect(enregistre().cases).toEqual([caseVide(0, 0)]);
  });

  it("une case posée est retrouvée après avoir fermé puis rouvert l'app", async () => {
    await ouvrirEnModeCases();
    await appuyer(carreau("Carreau 4-4, vide"));
    cleanup();
    const relecteur = await ouvrirLePlan();
    await relecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(carreau("Case 4-4")).toBeInTheDocument();
    expect(voiles()).toHaveLength(1);
  });

  it("un plan enregistré avant ce ticket se relit avec ses numéros, notes et murs inchangés", async () => {
    const murs = [horizontal(2, 2), vertical(5, 3)];
    const cases: Case[] = [
      { colonne: 2, ligne: 4, chapitre: 47, note: "clé", ordre: 1 },
      { colonne: 5, ligne: 5, chapitre: null, note: "piège", ordre: 1 },
    ];
    await ouvrirEnModeCases({ murs, cases });

    expect(carreau("Case 3-5, chapitre 47, note : clé")).toBeInTheDocument();
    expect(carreau("Case 6-6, note : piège")).toBeInTheDocument();
    expect(voiles()).toHaveLength(2);
    expect(mursDessines()).toHaveLength(2);
    expect(enregistre().murs).toEqual(murs);
    expect(enregistre().cases).toEqual(cases);
  });
});

describe("la vue suit le doigt jusqu'au bord", () => {
  /** Un cadre de 400 × 300 px collé en haut à gauche : jsdom ne mesure rien. */
  function mesurerLeCadre() {
    const cadre = screen.getByTestId("vue-du-plan");
    Object.defineProperty(cadre, "clientWidth", { value: 400 });
    Object.defineProperty(cadre, "clientHeight", { value: 300 });
    cadre.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
  }
  const decalage = () =>
    (screen.getByTestId("vue-du-plan").firstElementChild as HTMLElement).style
      .transform;
  const doigtEnPixels = (x: number, y: number) => ({
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    clientX: x,
    clientY: y,
  });
  const attendre = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  beforeEach(() =>
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "performance"] }),
  );
  afterEach(() => vi.useRealTimers());

  it("un doigt immobile à moins de 44 px du bord gauche fait défiler la vue, et le mur continue de suivre le doigt", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    mesurerLeCadre();

    await fireEvent.pointerDown(grille(), doigtEnPixels(300, 200));
    await fireEvent.pointerMove(grille(), doigtEnPixels(20, 200));
    await attendre(3000);
    await fireEvent.pointerUp(grille(), doigtEnPixels(20, 200));

    const murs = mursEnregistres();
    // Un mur d'au moins 20 carreaux, tracé sans que le doigt ne bouge.
    expect(murs.length).toBeGreaterThanOrEqual(20);
    expect(Math.min(...murs.map((mur) => mur.colonne))).toBeLessThanOrEqual(
      -10,
    );
  });

  it("la vue ne défile plus quand le doigt quitte la bande, et ne défile jamais sans trait", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    mesurerLeCadre();

    const avant = decalage();
    await attendre(1000);
    expect(decalage()).toBe(avant);

    await fireEvent.pointerDown(grille(), doigtEnPixels(300, 200));
    await fireEvent.pointerMove(grille(), doigtEnPixels(20, 200));
    await attendre(500);
    await fireEvent.pointerMove(grille(), doigtEnPixels(200, 200));
    const dehors = decalage();
    await attendre(1000);
    expect(decalage()).toBe(dehors);
    await fireEvent.pointerUp(grille(), doigtEnPixels(200, 200));
    await attendre(1000);
    expect(decalage()).toBe(dehors);
  });

  it("un doigt qui ne fait que passer dans la bande, sans s'y arrêter, ne fait pas défiler", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    mesurerLeCadre();

    await fireEvent.pointerDown(grille(), doigtEnPixels(300, 200));
    await fireEvent.pointerMove(grille(), doigtEnPixels(20, 200));
    const avant = decalage();
    await attendre(150);
    expect(decalage()).toBe(avant);
    await fireEvent.pointerUp(grille(), doigtEnPixels(20, 200));
  });

  it("un trait vers le haut défile aussi, et la grille s'arrête à 45 lignes", async () => {
    enregistrerAventure({ plans: [unPlan()] });
    await ouvrirLePlan();
    mesurerLeCadre();

    await fireEvent.pointerDown(grille(), doigtEnPixels(100, 150));
    await fireEvent.pointerMove(grille(), doigtEnPixels(100, 10));
    await attendre(30000);
    await fireEvent.pointerUp(grille(), doigtEnPixels(100, 10));

    expect(grilleEnregistree().lignes).toBeLessThanOrEqual(45);
    expect(grilleEnregistree().lignes).toBeGreaterThan(30);
  });
});

describe("tracer un couloir d'un seul glissé", () => {
  const vertical = (colonne: number, ligne: number): Bord => ({
    sens: "vertical",
    colonne,
    ligne,
  });
  const uneCase = (colonne: number, ligne: number): Case => ({
    colonne,
    ligne,
    chapitre: null,
    note: "",
    ordre: 0,
  });

  async function ouvrirEnModeCases(plan: Partial<Plan> = {}) {
    enregistrerAventure({ plans: [{ ...unPlan(), ...plan }] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    return lecteur;
  }

  /** Un doigt qui passe par le centre de chaque carreau (colonne, ligne). */
  const couloir = (...carreaux: [number, number][]) =>
    glisser(...carreaux.map(([c, l]): [number, number] => [c + 0.5, l + 0.5]));

  const tri = (bords: Bord[]) =>
    [...bords].sort((a, b) =>
      `${a.sens}${a.colonne},${a.ligne}`.localeCompare(
        `${b.sens}${b.colonne},${b.ligne}`,
      ),
    );
  const casesEnregistrees = () =>
    lireAventure(localStorage)!.plans[0].cases.map(
      ({ colonne, ligne }) => [colonne, ligne] as const,
    );
  const nom = () => grille().getAttribute("aria-label");

  it("du sud au nord sur cinq carreaux : cinq cases, murs est et ouest, bouts ouverts ; tout se retrouve au rechargement", async () => {
    await ouvrirEnModeCases();
    await couloir([4, 6], [4, 5], [4, 4], [4, 3], [4, 2]);

    const attendus = [2, 3, 4, 5, 6].flatMap((l) => [
      vertical(4, l),
      vertical(5, l),
    ]);
    expect(tri(mursEnregistres())).toEqual(tri(attendus));
    expect(casesEnregistrees()).toHaveLength(5);
    expect(mursDessines()).toHaveLength(10);
    expect(screen.getAllByRole("button", { name: /^Case / })).toHaveLength(5);

    cleanup();
    await ouvrirLePlan();
    expect(mursDessines()).toHaveLength(10);
    expect(tri(mursEnregistres())).toEqual(tri(attendus));
  });

  it("un virage laisse ouverts les côtés traversés et ferme les côtés extérieurs du coude", async () => {
    await ouvrirEnModeCases();
    await couloir([3, 5], [3, 4], [4, 4], [5, 4]);

    const murs = mursEnregistres();
    expect(murs).toContainEqual(vertical(3, 4)); // ouest du coude
    expect(murs).toContainEqual(horizontal(3, 4)); // nord du coude
    expect(murs).not.toContainEqual(horizontal(3, 5)); // le coude s'ouvre sur (3, 5)
    expect(murs).not.toContainEqual(vertical(4, 4)); // et sur (4, 4)
  });

  it("un trait qui part d'une case déjà posée s'ouvre sur elle, et traverser un mur l'efface ; un glissé ne retire aucune case", async () => {
    await ouvrirEnModeCases({
      cases: [uneCase(4, 5), uneCase(1, 1)],
      murs: [horizontal(4, 5), horizontal(4, 4)],
    });
    await couloir([4, 5], [4, 4], [4, 3]);

    expect(mursEnregistres()).not.toContainEqual(horizontal(4, 5));
    expect(mursEnregistres()).not.toContainEqual(horizontal(4, 4));
    expect(casesEnregistrees()).toEqual(
      expect.arrayContaining([
        [4, 5],
        [1, 1],
        [4, 4],
        [4, 3],
      ]),
    );
    expect(casesEnregistrees()).toHaveLength(4);
  });

  it("« Annuler » défait le trait entier : cases posées, murs posés et murs effacés ; un glissé ne passe pas pour un appui", async () => {
    await ouvrirEnModeCases({ murs: [horizontal(4, 4)] });
    await couloir([4, 5], [4, 4], [4, 3]);
    expect(casesEnregistrees()).toHaveLength(3);

    await userEvent.click(annuler());

    expect(casesEnregistrees()).toEqual([]);
    expect(mursEnregistres()).toEqual([horizontal(4, 4)]);
    expect(annuler()).toBeDisabled();
  });

  it("« Annuler » défait aussi l'appui qui a posé une case", async () => {
    await ouvrirEnModeCases();
    const doigt = { pointerId: 1, pointerType: "touch", isPrimary: true };
    const carreau = screen.getByRole("button", { name: "Carreau 4-4, vide" });
    await fireEvent.pointerDown(carreau, doigt);
    await fireEvent.pointerUp(carreau, doigt);
    await fireEvent.click(carreau, { detail: 1 });
    await userEvent.click(screen.getByRole("button", { name: "Fermer" }));
    expect(casesEnregistrees()).toHaveLength(1);

    await userEvent.click(annuler());
    expect(casesEnregistrees()).toEqual([]);
  });

  it("la grille grandit pendant le glissé, avant que le doigt se lève", async () => {
    await ouvrirEnModeCases();
    expect(nom()).toMatch(/8 colonnes sur 8 lignes/);
    const [depart, ...suite] = [
      [4.5, 6.5],
      [4.5, 5.5],
      [4.5, 6.5],
    ] as [number, number][];
    await fireEvent.pointerDown(grille(), doigt(...depart));
    for (const p of suite) await fireEvent.pointerMove(grille(), doigt(...p));
    expect(nom()).toMatch(/8 colonnes sur 9 lignes/);
    await fireEvent.pointerUp(grille(), doigt(4.5, 6.5));
  });
});

const INDICE_MURS = "Glissez le doigt le long des points pour tracer un mur.";
const INDICE_COULOIR =
  "Glissez le doigt de carreau en carreau pour tracer un couloir.";

describe("découvrir le nouveau geste", () => {
  it("un plan neuf s'ouvre en mode Cases, avec l'indice du couloir", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    await ouvrirLePlan();
    expect(screen.getByRole("radio", { name: "Cases" })).toBeChecked();
    expect(screen.getByText(INDICE_COULOIR)).toBeInTheDocument();
    expect(screen.queryByText(INDICE_MURS)).not.toBeInTheDocument();
  });

  it("l'indice change quand on passe de Cases à Murs, et revient", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Murs" }));
    expect(screen.getByText(INDICE_MURS)).toBeInTheDocument();
    expect(screen.queryByText(INDICE_COULOIR)).not.toBeInTheDocument();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(screen.getByText(INDICE_COULOIR)).toBeInTheDocument();
  });

  it("l'indice disparaît dès le premier couloir", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    await ouvrirLePlan();
    await glisser([4.5, 4.5], [5.5, 4.5]);
    expect(screen.queryByText(INDICE_COULOIR)).not.toBeInTheDocument();
  });

  it("l'indice disparaît dès la première case posée d'un appui", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    await ouvrirLePlan();
    await fireEvent.click(
      screen.getAllByRole("button", { name: /^Carreau / })[0],
      {
        detail: 0,
      },
    );
    expect(screen.queryByText(INDICE_COULOIR)).not.toBeInTheDocument();
  });

  it("l'indice disparaît dès le premier mur, dans l'un ou l'autre mode", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Murs" }));
    await glisser([2, 2], [4, 2]);
    expect(screen.queryByText(INDICE_MURS)).not.toBeInTheDocument();
    await lecteur.click(screen.getByRole("radio", { name: "Cases" }));
    expect(screen.queryByText(INDICE_COULOIR)).not.toBeInTheDocument();
  });

  it("un plan rouvre dans le dernier mode utilisé, même après avoir fermé l'app", async () => {
    enregistrerAventure({ plans: [unNouveauPlan("Souterrains", [])] });
    const lecteur = await ouvrirLePlan();
    await lecteur.click(screen.getByRole("radio", { name: "Murs" }));
    cleanup();
    await ouvrirLePlan();
    expect(screen.getByRole("radio", { name: "Murs" })).toBeChecked();
    expect(screen.getByText(INDICE_MURS)).toBeInTheDocument();
  });
});
