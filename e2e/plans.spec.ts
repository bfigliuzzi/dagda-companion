import { expect, test } from "@playwright/test";
import { enregistrementDeTest } from "./aventure";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((enregistrement) => {
    // Une seule fois : le rechargement garde ce que le lecteur a créé.
    if (!localStorage.getItem("dagda-compagnon")) {
      localStorage.setItem("dagda-compagnon", JSON.stringify(enregistrement));
    }
  }, enregistrementDeTest());
});

test("un plan créé hors ligne se retrouve au rechargement ; sa ligne fait 48 px et ses cases 44 px", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();

  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Souterrains");
  await page.getByRole("button", { name: "Créer le plan" }).click();

  await page.reload();
  const ligne = page.getByRole("button", { name: "Souterrains" });
  await expect(ligne).toBeVisible();
  expect((await ligne.boundingBox())!.height).toBeGreaterThanOrEqual(48);

  await ligne.click();
  const grille = page.getByRole("img", { name: /8 colonnes sur 8 lignes/ });
  const boite = (await grille.boundingBox())!;
  expect(boite.width).toBeCloseTo(8 * 44, 0);
  expect(boite.height).toBeCloseTo(8 * 44, 0);
  // La grille de 8 cases tient entre les marges de l'écran (412 px de large).
  expect(boite.x).toBeGreaterThanOrEqual(0);
  expect(boite.x + boite.width).toBeLessThanOrEqual(412);
});

test("un doigt qui glisse sur la grille trace des murs de craie, sans faire défiler ; la barre du bas reste fixée sous « Supprimer ce plan »", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Tour");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Tour" }).click();
  await page.getByRole("radio", { name: "Murs" }).check({ force: true });

  const grille = page.getByRole("img", { name: /Grille du plan/ });
  const { x, y } = (await grille.boundingBox())!;
  expect(
    await page
      .getByTestId("vue-du-plan")
      .evaluate((vue) => getComputedStyle(vue).touchAction),
  ).toBe("none");

  // Un vrai glissé tactile, un peu à côté des points, du point (1, 2) au point (4, 2).
  const cdp = await page.context().newCDPSession(page);
  const doigt = (px: number, py: number) => [
    { x: x + px * 44, y: y + py * 44, id: 1 },
  ];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: doigt(1.1, 2.15),
  });
  for (const [px, py] of [
    [1.6, 2.1],
    [2.2, 1.9],
    [2.9, 2.1],
    [3.5, 2.2],
    [4.05, 2.05],
  ]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: doigt(px, py),
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  const murs = grille.locator('line[data-etat="mur"]');
  await expect(murs).toHaveCount(3);
  const trait = await murs.first().evaluate((ligne) => {
    const css = getComputedStyle(ligne);
    return [css.strokeWidth, css.strokeLinecap, css.stroke];
  });
  expect(trait).toEqual(["3px", "round", "rgb(236, 235, 228)"]);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("button", { name: "Annuler" })).toBeEnabled();

  // La barre est collée en bas de l'écran, et « Supprimer ce plan » passe au-dessus.
  const barre = page.getByTestId("dock");
  expect(await barre.evaluate((b) => getComputedStyle(b).position)).toBe(
    "fixed",
  );
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const hauteur = page.viewportSize()!.height;
  const boiteBarre = (await barre.boundingBox())!;
  expect(boiteBarre.y + boiteBarre.height).toBeCloseTo(hauteur, 0);
  const supprimer = (await page
    .getByRole("button", { name: "Supprimer ce plan" })
    .boundingBox())!;
  expect(supprimer.y + supprimer.height).toBeLessThanOrEqual(boiteBarre.y);
});

test("la grille grandit par le haut et par la gauche sans que rien ne bouge à l'écran ; deux doigts font défiler le plan sans tracer", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Labyrinthe");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Labyrinthe" }).click();
  await page.getByRole("radio", { name: "Murs" }).check({ force: true });

  const grille = page.getByRole("img", { name: /Grille du plan/ });
  const coin = (await grille.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  /** Un glissé d'un vrai doigt, d'un point de grille à l'autre, à l'écran. */
  async function glisser(...points: [number, number][]) {
    const [depart, ...suite] = points;
    const toucher = (
      type: "touchStart" | "touchMove",
      [x, y]: [number, number],
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: [{ x, y, id: 1 }],
      });
    await toucher("touchStart", depart);
    for (const point of suite) await toucher("touchMove", point);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  /**
   * Le point de grille (c, l) du plan neuf, à l'écran, mesuré une fois pour
   * toutes : ni l'indice qui s'en va au premier mur, ni la grille qui grandit
   * ne doivent le déplacer.
   */
  const point = (c: number, l: number): [number, number] => [
    coin.x + c * 44,
    coin.y + l * 44,
  ];
  const murs = grille.locator('line[data-etat="mur"]');
  const premierMur = async () => (await murs.first().boundingBox())!;

  await glisser(point(3, 3), point(4, 3), point(5, 3));
  await expect(murs).toHaveCount(2);
  await expect(grille).toHaveAccessibleName(/8 colonnes sur 8 lignes/);
  const avant = await premierMur();

  // Le long du bord du haut : deux rangées s'ajoutent en haut, rien ne bouge.
  await glisser(point(2, 0), point(3, 0), point(4, 0));
  await expect(grille).toHaveAccessibleName(/8 colonnes sur 10 lignes/);
  expect(await premierMur()).toEqual(avant);

  // Le long du bord de gauche : deux colonnes s'ajoutent à gauche, rien ne bouge.
  await glisser(point(0, 1), point(0, 2), point(0, 3));
  await expect(grille).toHaveAccessibleName(/10 colonnes sur 10 lignes/);
  expect(await premierMur()).toEqual(avant);
  await expect(murs).toHaveCount(6);

  // Deux doigts glissent de 30 px à droite et 40 px vers le bas : le plan suit,
  // aucun mur n'est tracé et la page ne défile pas.
  const deux = (dx: number, dy: number) => [
    { x: 150 + dx, y: 600 + dy, id: 1 },
    { x: 250 + dx, y: 600 + dy, id: 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: deux(0, 0),
  });
  for (let pas = 1; pas <= 10; pas++) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: deux(3 * pas, 4 * pas),
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  const apres = await premierMur();
  expect(apres.x - avant.x).toBeCloseTo(30, 0);
  expect(apres.y - avant.y).toBeCloseTo(40, 0);
  await expect(murs).toHaveCount(6);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("un vrai doigt décalé de 20 px de la ligne de points pose les murs, et fait grandir la grille par l'extérieur", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Imprécis");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Imprécis" }).click();
  await page.getByRole("radio", { name: "Murs" }).check({ force: true });

  const grille = page.getByRole("img", { name: /Grille du plan/ });
  const coin = (await grille.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  async function glisser(...points: [number, number][]) {
    const [depart, ...suite] = points;
    const toucher = (
      type: "touchStart" | "touchMove",
      [x, y]: [number, number],
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: [{ x, y, id: 1 }],
      });
    await toucher("touchStart", depart);
    for (const point of suite) await toucher("touchMove", point);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  }
  const murs = grille.locator('line[data-etat="mur"]');

  // 20 px sous la ligne de points, puis 20 px au-dessus : 2 murs chaque fois.
  await glisser(
    [coin.x + 2 * 44, coin.y + 3 * 44 + 20],
    [coin.x + 3 * 44, coin.y + 3 * 44 + 20],
    [coin.x + 4 * 44, coin.y + 3 * 44 + 20],
  );
  await expect(murs).toHaveCount(2);
  await glisser(
    [coin.x + 2 * 44, coin.y + 5 * 44 - 20],
    [coin.x + 3 * 44, coin.y + 5 * 44 - 20],
    [coin.x + 4 * 44, coin.y + 5 * 44 - 20],
  );
  await expect(murs).toHaveCount(4);

  // 20 px à droite du bord de droite : le mur du bord se pose, des colonnes s'ajoutent.
  await glisser(
    [coin.x + 8 * 44 + 20, coin.y + 1 * 44],
    [coin.x + 8 * 44 + 20, coin.y + 2 * 44],
    [coin.x + 8 * 44 + 20, coin.y + 3 * 44],
  );
  // Un mur vertical dans la rangée 2 fait déjà grandir le haut : 9 lignes.
  await expect(grille).toHaveAccessibleName(/10 colonnes sur 9 lignes/);
  await expect(murs).toHaveCount(6);

  // 20 px au-dessus du bord du haut : des lignes s'ajoutent (et une colonne à gauche : le mur touche la première colonne).
  await glisser(
    [coin.x + 1 * 44, coin.y - 20],
    [coin.x + 2 * 44, coin.y - 20],
    [coin.x + 3 * 44, coin.y - 20],
  );
  await expect(grille).toHaveAccessibleName(/11 colonnes sur 10 lignes/);
  await expect(murs).toHaveCount(8);
});

test("en mode Cases, un vrai appui tactile ouvre le panneau qui glisse, un glissé non ; le numéro est écrit en 13 px", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Tour");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Tour" }).click();
  await page.getByRole("radio", { name: "Cases" }).check({ force: true });

  const cdp = await page.context().newCDPSession(page);
  const touche = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
    });
  const bouton = page.getByRole("button", {
    name: "Carreau 4-4, vide",
    exact: true,
  });
  const { x, y, width, height } = (await bouton.boundingBox())!;
  expect(width).toBe(44);
  expect(height).toBe(44);
  const centre = { x: x + 22, y: y + 22 };

  // Un glissé qui part de la case n'ouvre rien : il trace un couloir de deux cases (leurs murs nord et sud).
  await touche("touchStart", centre.x, centre.y);
  for (let pas = 1; pas <= 6; pas++) {
    await touche("touchMove", centre.x + pas * 10, centre.y);
  }
  await touche("touchEnd", centre.x + 60, centre.y);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Case / })).toHaveCount(2);
  await expect(page.locator('line[data-etat="mur"]')).toHaveCount(4);

  // Un appui ouvre le panneau, qui glisse depuis le bas.
  await touche("touchStart", centre.x, centre.y);
  await touche("touchEnd", centre.x, centre.y);
  const panneau = page.getByRole("dialog", { name: "Case 4-4" });
  await expect(panneau).toBeVisible();
  expect(
    await panneau.evaluate((e) => getComputedStyle(e).animationName),
  ).toContain("glisser");

  await page.getByRole("spinbutton", { name: "Chapitre" }).fill("47");
  await page.getByRole("textbox", { name: "Note" }).fill("clé");
  await page.getByRole("button", { name: "Fermer" }).click();

  const numero = page.locator("svg text", { hasText: "47" });
  await expect(numero).toHaveCount(1);
  expect(await numero.evaluate((e) => getComputedStyle(e).fontSize)).toBe(
    "13px",
  );
  await expect(
    page.getByRole("button", { name: "Case 4-4, chapitre 47, note : clé" }),
  ).toBeVisible();
});

test("en mode Cases, une case du bas reste visible au-dessus du panneau qu'un vrai appui ouvre", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Cave");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Cave" }).click();
  await page.getByRole("radio", { name: "Cases" }).check({ force: true });

  // La dernière ligne de la grille : le panneau, haut de plus de 400 px, la couvrirait.
  const carreau = page.getByRole("button", {
    name: "Carreau 4-8, vide",
    exact: true,
  });
  const { x, y } = (await carreau.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x + 22, y: y + 22, id: 1 }],
  });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  const panneau = page.getByRole("dialog", { name: "Case 4-8" });
  await expect(panneau).toBeVisible();
  // Le panneau a fini de glisser quand son bas touche celui de l'écran.
  const hauteurDeLEcran = page.viewportSize()!.height;
  await expect
    .poll(async () => {
      const b = (await panneau.boundingBox())!;
      return Math.round(b.y + b.height);
    })
    .toBe(hauteurDeLEcran);
  const hautDuPanneau = (await panneau.boundingBox())!.y;
  const bouton = page.getByRole("button", { name: "Case 4-8", exact: true });
  const laCase = (await bouton.boundingBox())!;
  const cadre = (await page.getByTestId("vue-du-plan").boundingBox())!;
  expect(laCase.y + laCase.height).toBeLessThanOrEqual(hautDuPanneau - 12);
  expect(laCase.y).toBeGreaterThanOrEqual(cadre.y);
});

test("à l'ouverture, la vue montre le repère, au milieu du cadre sur un grand plan ; le disque est plein de craie, pâle quand le chapitre est absent", async ({
  page,
}) => {
  const plan = {
    id: 1,
    nom: "Labyrinthe",
    grille: { colonne: 0, ligne: 0, colonnes: 24, lignes: 24 },
    murs: [],
    cases: [
      { colonne: 18, ligne: 17, chapitre: 112, note: "", ordre: 1 },
      { colonne: 2, ligne: 3, chapitre: 9, note: "", ordre: 2 },
    ],
    repere: null,
  };
  // Posé avant tout chargement : la page ne garde que cet enregistrement.
  await page.addInitScript(
    (enregistrement) =>
      localStorage.setItem("dagda-compagnon", JSON.stringify(enregistrement)),
    enregistrementDeTest({ plans: [plan] }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /^Labyrinthe/ }).click();

  const disque = page.locator("circle[data-repere]");
  await expect(disque).toHaveCount(1);
  const cadre = (await page.getByTestId("vue-du-plan").boundingBox())!;
  const centre = async () => {
    const d = (await disque.boundingBox())!;
    return { x: d.x + d.width / 2, y: d.y + d.height / 2 };
  };
  const vers = await centre();
  expect(vers.x).toBeCloseTo(cadre.x + cadre.width / 2, 0);
  expect(vers.y).toBeCloseTo(cadre.y + cadre.height / 2, 0);

  // Disque plein de craie, à 36 px, sans couleur nouvelle.
  expect((await disque.boundingBox())!.width).toBeCloseTo(36, 0);
  expect(await disque.evaluate((e) => getComputedStyle(e).fill)).toBe(
    "rgb(236, 235, 228)",
  );

  // Chapitre absent du plan : même place, craie pâle.
  await page.getByRole("button", { name: "Retour à la feuille" }).click();
  await page.getByRole("button", { name: /Dernier chapitre lu/ }).click();
  await page.getByLabel("Dernier chapitre lu").fill("205");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /^Labyrinthe/ }).click();
  await expect(page.locator("circle[data-repere]")).toHaveAttribute(
    "data-etat",
    "pale",
  );
  expect(
    await page
      .locator("circle[data-repere]")
      .evaluate((e) => getComputedStyle(e).fill),
  ).toBe("rgb(133, 131, 122)");
  await expect(page.getByText("n'est pas sur ce plan")).toBeVisible();
});

test("la grille grandit sous le doigt qui trace, avant qu'il se lève, et le mur continue dans la rangée apparue", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Labyrinthe");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Labyrinthe" }).click();
  await page.getByRole("radio", { name: "Murs" }).check({ force: true });

  const grille = page.getByRole("img", { name: /Grille du plan/ });
  const coin = (await grille.boundingBox())!;
  const murs = grille.locator('line[data-etat="mur"]');
  const cdp = await page.context().newCDPSession(page);
  const toucher = (
    type: "touchStart" | "touchMove" | "touchEnd",
    c: number,
    l: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd"
          ? []
          : [{ x: coin.x + c * 44, y: coin.y + l * 44, id: 1 }],
    });

  await toucher("touchStart", 3, 0);
  await toucher("touchMove", 4, 0);
  // Le doigt est encore posé : la grille a déjà grandi en haut.
  await expect(grille).toHaveAccessibleName(/8 colonnes sur 10 lignes/);
  // Le mur continue vers le haut, dans la place qui vient d'apparaître.
  await toucher("touchMove", 4, -1);
  await toucher("touchMove", 4, -2);
  await expect(murs).toHaveCount(3);
  await toucher("touchEnd", 0, 0);
});

test("un plan de 45 × 45 reste fluide : un long glissé tactile suit le doigt", async ({
  page,
}) => {
  const plan = {
    id: 1,
    nom: "Géant",
    grille: { colonne: 0, ligne: 0, colonnes: 45, lignes: 45 },
    murs: [],
    cases: [],
    repere: null,
    outil: "murs" as const,
  };
  await page.addInitScript(
    (enregistrement) =>
      localStorage.setItem("dagda-compagnon", JSON.stringify(enregistrement)),
    enregistrementDeTest({ plans: [plan] }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: /^Géant/ }).click();
  const grille = page.getByRole("img", { name: /Grille du plan/ });
  await expect(grille).toHaveAccessibleName(/45 colonnes sur 45 lignes/);

  const cdp = await page.context().newCDPSession(page);
  // Un point de grille bien à l'écran, quelle que soit la vue d'ouverture.
  const boite = (await grille.boundingBox())!;
  const y = boite.y + Math.ceil((300 - boite.y) / 44) * 44;
  const x0 = boite.x + Math.ceil((100 - boite.x) / 44) * 44;
  const debut = Date.now();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: x0, y, id: 1 }],
  });
  for (let pas = 1; pas <= 6; pas++) {
    // Un bord (44 px) par saut de 11 px : 4 mouvements par carreau.
    for (let m = 1; m <= 4; m++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x0 + (pas - 1) * 44 + m * 11, y, id: 1 }],
      });
    }
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(grille.locator('line[data-etat="mur"]')).toHaveCount(6);
  expect(Date.now() - debut).toBeLessThan(3000);
});

for (const [cote, dx, dy] of [
  ["le haut", 0, -1],
  ["le bas", 0, 1],
  ["la gauche", -1, 0],
  ["la droite", 1, 0],
] as const) {
  test(`un vrai doigt qui s'arrête dans la bande de 44 px près de ${cote} fait défiler la vue : un mur de 20 carreaux se trace d'un seul glissé`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Nouveau plan" }).click();
    await page.getByLabel("Nom du plan").fill("Couloir");
    await page.getByRole("button", { name: "Créer le plan" }).click();
    await page.getByRole("button", { name: "Couloir" }).click();

    const grille = page.getByRole("img", { name: /Grille du plan/ });
    const cadre = (await page.getByTestId("vue-du-plan").boundingBox())!;
    const coin = (await grille.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const toucher = (
      type: "touchStart" | "touchMove" | "touchEnd",
      x: number,
      y: number,
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
      });

    // Du point (4, 4), au centre de la grille, vers le bord du cadre, le long
    // de la ligne de points ; le doigt s'arrête à 20 px du bord.
    const depart = { x: coin.x + 4 * 44, y: coin.y + 4 * 44 };
    const arrivee = {
      x: dx < 0 ? cadre.x + 20 : dx > 0 ? cadre.x + cadre.width - 20 : depart.x,
      y:
        dy < 0 ? cadre.y + 20 : dy > 0 ? cadre.y + cadre.height - 20 : depart.y,
    };
    await toucher("touchStart", depart.x, depart.y);
    const pas = Math.ceil(
      Math.hypot(arrivee.x - depart.x, arrivee.y - depart.y) / 10,
    );
    for (let i = 1; i <= pas; i++) {
      await toucher(
        "touchMove",
        depart.x + ((arrivee.x - depart.x) * i) / pas,
        depart.y + ((arrivee.y - depart.y) * i) / pas,
      );
    }
    // Le doigt ne bouge plus : la vue défile seule, et le mur suit.
    await expect
      .poll(() => grille.locator('line[data-etat="mur"]').count(), {
        timeout: 10000,
      })
      .toBeGreaterThanOrEqual(20);
    await toucher("touchEnd", 0, 0);
  });
}

test("hors d'un trait, un doigt dans la bande du bord ne fait pas défiler la vue", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Calme");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Calme" }).click();

  const grille = page.getByRole("img", { name: /Grille du plan/ });
  const cadre = (await page.getByTestId("vue-du-plan").boundingBox())!;
  await page.waitForTimeout(300);
  const avant = (await grille.boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  // Deux doigts posés dans la bande, immobiles : ils font défiler le plan s'ils
  // bougent, mais rien ne le pousse tout seul.
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: cadre.x + 10, y: cadre.y + 100, id: 1 },
      { x: cadre.x + 10, y: cadre.y + 200, id: 2 },
    ],
  });
  await page.waitForTimeout(1000);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  expect(await grille.boundingBox()).toEqual(avant);
});

test("en mode Cases, un vrai doigt qui glisse du sud au nord trace un couloir : cases et murs sont retrouvés après rechargement", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Nouveau plan" }).click();
  await page.getByLabel("Nom du plan").fill("Couloir");
  await page.getByRole("button", { name: "Créer le plan" }).click();
  await page.getByRole("button", { name: "Couloir" }).click();
  await page.getByRole("radio", { name: "Cases" }).check({ force: true });

  const cdp = await page.context().newCDPSession(page);
  const touche = async (
    type: "touchStart" | "touchMove" | "touchEnd",
    x: number,
    y: number,
  ) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }],
    });
  const bas = page.getByRole("button", {
    name: "Carreau 4-6, vide",
    exact: true,
  });
  const { x, y } = (await bas.boundingBox())!;
  const colonne = x + 22;
  await touche("touchStart", colonne, y + 22);
  // Quatre carreaux vers le haut (cinq cases), par pas de 11 px.
  for (let pas = 1; pas <= 16; pas++) {
    await touche("touchMove", colonne, y + 22 - pas * 11);
  }
  await touche("touchEnd", colonne, y + 22 - 176);

  await expect(page.getByRole("button", { name: /^Case / })).toHaveCount(5);
  await expect(page.locator('line[data-etat="mur"]')).toHaveCount(10);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.reload();
  await page.getByRole("button", { name: "Couloir" }).click();
  await expect(page.locator('line[data-etat="mur"]')).toHaveCount(10);
  await expect(page.locator('rect[data-etat="voile"]')).toHaveCount(5);
});
