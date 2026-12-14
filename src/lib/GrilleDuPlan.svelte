<script lang="ts">
  /**
   * La grille d'un plan dans son cadre : la vue, et ce que font les doigts.
   * Le dessin est dans DessinDuPlan, les boutons du mode Cases dans
   * BoutonsDesCases, le sens de chaque doigt dans doigtsSurLePlan.ts.
   *
   * LA VUE. La grille est posée dans un cadre fixe (`.vue`) qui la coupe à ses
   * bords, et décalée par un `transform` : c'est nous qui la faisons défiler,
   * pas le navigateur (vueDuPlan.ts). Le dessin est dans les coordonnées du
   * plan et le décalage vaut « coin de la grille − point du plan au coin du
   * cadre ». Quand la grille grandit vers le haut ou la gauche, son coin
   * recule de 44 px et le `viewBox` du dessin aussi, dans la même mise à jour
   * du DOM : chaque mur reste au même pixel de l'écran, il n'y a rien à
   * compenser après coup. La vue est accrochée au coin haut-gauche du cadre,
   * pas à son milieu : quand le cadre change de hauteur (l'indice du plan vide
   * s'en va), rien ne bouge non plus. À l'ouverture, la vue montre le repère
   * (`vueDOuvertureSur`).
   *
   * LES DOIGTS. `touch-action: none` sur tout le cadre : le navigateur ne fait
   * ni défiler ni zoomer sous les doigts. Quand `actif` est vrai (mode Murs),
   * un doigt (ou la souris) trace : la logique du trait est dans murs.ts, ce
   * composant ne fait que convertir les pixels en cases et montrer le trait
   * pendant qu'il se fait. Le trait fini est remis à `ontrait`, qui l'applique
   * au plan. La grille, elle, grandit déjà pendant le trait (`ongrille`). Deux doigts, ou la molette d'une
   * souris, font défiler. En mode Cases (`actif` faux), un doigt qui glisse
   * trace un couloir (couloirs.ts), remis à `oncouloir` au lever ; un appui sur
   * une case l'ouvre (`oncase`).
   */
  import { untrack } from "svelte";
  import {
    agrandirLaGrille,
    appliquerLeTrait,
    avecLaGrille,
    changementEnCours,
    commencerUnTrait,
    finirLeTrait,
    prolongerLeTrait,
    type Bord,
    type Changement,
    type Position,
    type Trait,
  } from "./murs";
  import type { Case } from "./cases";
  import {
    appliquerLeCouloir,
    commencerUnCouloir,
    prolongerLeCouloir,
    type Carreau,
    type Couloir,
  } from "./couloirs";
  import { COTE_D_UNE_CASE, type Grille } from "./plans";
  import {
    deplacerLaVue,
    DELAI_AU_BORD,
    poussee,
    TREMBLEMENT,
    VITESSE_AU_BORD,
    vueDOuverture,
    vueDOuvertureSur,
    vueQuiDegageLaCase,
    type Vue,
  } from "./vueDuPlan";
  import { doigtsSurLePlan, type Intention } from "./doigtsSurLePlan";
  import DessinDuPlan from "./DessinDuPlan.svelte";
  import BoutonsDesCases from "./BoutonsDesCases.svelte";

  interface Props {
    grille: Grille;
    murs: Bord[];
    cases?: Case[];
    /** Le repère « vous êtes ici » (case en coordonnées du plan), pâle ou non. */
    repere?: { colonne: number; ligne: number; pale: boolean } | null;
    /** Faux en mode Cases : la grille ne trace pas, ses cases sont des boutons. */
    actif?: boolean;
    ontrait?: (changement: Changement) => void;
    /** Le trait en cours s'approche du bord : la grille grandit sans attendre le lever du doigt. */
    ongrille?: (grille: Grille) => void;
    /** Un couloir tracé d'un glissé en mode Cases : les carreaux que le doigt a traversés. */
    oncouloir?: (chemin: readonly Carreau[]) => void;
    /** Le lecteur a touché une case (coordonnées du plan). */
    oncase?: (colonne: number, ligne: number) => void;
  }

  let {
    grille,
    murs,
    cases = [],
    repere = null,
    actif = true,
    ontrait,
    ongrille,
    oncouloir,
    oncase,
  }: Props = $props();

  /** Le coin en haut à gauche de la grille, en px du plan. */
  const x0 = $derived(grille.colonne * COTE_D_UNE_CASE);
  const y0 = $derived(grille.ligne * COTE_D_UNE_CASE);

  let cadre: HTMLDivElement;
  /** La grille décalée dans le cadre : son coin est celui du dessin. */
  let plateau: HTMLDivElement;
  /** Le point du plan au coin en haut à gauche du cadre, en px du plan. */
  let vue = $state<Vue>({ x: 0, y: 0 });

  /**
   * À l'ouverture, une fois le cadre mesuré : sur chaque axe, la grille
   * centrée en largeur et en haut du cadre si elle y tient ; sinon, avec un
   * repère, la vue centrée sur lui sans passer une case au-delà du bord
   * (vueDuPlan.ts).
   */
  $effect(() => {
    untrack(() => {
      vue = repere
        ? vueDOuvertureSur(
            { x: repere.colonne + 0.5, y: repere.ligne + 0.5 },
            grille,
            tailleDuCadre(),
          )
        : vueDOuverture(grille, tailleDuCadre());
    });
  });

  /**
   * Le panneau d'une case s'est ouvert, son haut à `hautDuPanneau` px de
   * l'écran : si la case de la ligne `ligne` passe dessous, la vue la remonte
   * au milieu de ce qui reste visible du cadre (vueDuPlan.ts).
   */
  export function degagerLaCase(ligne: number, hautDuPanneau: number) {
    const { top, height } = cadre.getBoundingClientRect();
    vue = vueQuiDegageLaCase(vue, ligne, {
      haut: Math.max(0, -top),
      bas: Math.min(height, hautDuPanneau - top),
    });
  }

  const tailleDuCadre = () => ({
    largeur: cadre.clientWidth,
    hauteur: cadre.clientHeight,
  });

  function faireDefiler(glisse: { x: number; y: number }) {
    vue = deplacerLaVue(vue, glisse, grille, tailleDuCadre());
  }

  /** La molette (ou le pavé tactile) fait défiler ; Ctrl + molette reste le zoom. */
  function molette(evenement: WheelEvent) {
    if (evenement.ctrlKey) return;
    evenement.preventDefault();
    const pas = evenement.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
    faireDefiler({ x: -evenement.deltaX * pas, y: -evenement.deltaY * pas });
  }

  $effect(() => {
    // Écouteur non passif : sans lui, la molette ferait défiler la page.
    cadre.addEventListener("wheel", molette, { passive: false });
    return () => cadre.removeEventListener("wheel", molette);
  });

  const doigts = doigtsSurLePlan();
  let trait = $state.raw<Trait | null>(null);

  /**
   * Le trait en cours, réduit à ce qui change l'écran : `bords` et `mode`
   * gardent la même valeur tant que le doigt ne passe pas un nouveau bord,
   * donc les murs affichés ne sont pas recalculés à chaque mouvement.
   */
  const bordsDuTrait = $derived(trait?.bords);
  const modeDuTrait = $derived(trait?.mode);

  /**
   * Le couloir en cours (mode Cases). Son chemin ne change que quand le doigt
   * passe à un autre carreau : les cases et les murs affichés ne sont pas
   * recalculés à chaque mouvement.
   */
  let couloir = $state.raw<Couloir | null>(null);
  const cheminDuCouloir = $derived(couloir?.chemin);
  const apercu = $derived(
    cheminDuCouloir && cheminDuCouloir.length >= 2
      ? appliquerLeCouloir(cases, murs, { chemin: cheminDuCouloir })
      : null,
  );

  /** Les murs à l'écran : ceux du plan, plus le trait ou le couloir en train de se faire. */
  const affiches = $derived(
    apercu
      ? apercu.murs
      : modeDuTrait && bordsDuTrait
        ? appliquerLeTrait(murs, {
            mode: modeDuTrait,
            bords: [...bordsDuTrait],
          })
        : murs,
  );

  /** La position du pointeur, en cases, dans les coordonnées du plan. */
  function position(evenement: PointerEvent): Position {
    const coin = plateau.getBoundingClientRect();
    return {
      x: (evenement.clientX - coin.left) / COTE_D_UNE_CASE + grille.colonne,
      y: (evenement.clientY - coin.top) / COTE_D_UNE_CASE + grille.ligne,
    };
  }

  /**
   * Le doigt du trait à l'écran, et sa position dans le plan, en cases. Le
   * défilement au bord les garde : le doigt ne bouge pas, mais la vue oui.
   */
  let doigtDuTrait = { x: 0, y: 0 };
  /** Où le doigt s'est arrêté, et depuis quand (ms) : un doigt qui passe ne fait pas défiler. */
  let ancre = { x: 0, y: 0 };
  let immobileDepuis = 0;
  let positionDuTrait: Position = { x: 0, y: 0 };
  let image = 0;

  function retenir(evenement: PointerEvent): Position {
    const ici = position(evenement);
    doigtDuTrait = { x: evenement.clientX, y: evenement.clientY };
    if (
      Math.hypot(doigtDuTrait.x - ancre.x, doigtDuTrait.y - ancre.y) >
      TREMBLEMENT
    ) {
      ancre = doigtDuTrait;
      immobileDepuis = performance.now();
    }
    positionDuTrait = ici;
    return ici;
  }

  /**
   * Pendant un trait, un doigt immobile (depuis 0,25 s) à moins de 44 px d'un
   * bord du cadre fait défiler la vue de ce côté, image par image. Le doigt est resté où il est :
   * c'est le plan qui passe dessous, donc sa position dans le plan avance de ce
   * que la vue a avancé. Le trait la suit et la grille grandit (ticket 07). La
   * vue reste dans ses limites (`deplacerLaVue`) : une case au-delà du bord de
   * la grille, qui s'arrête donc à 45 cases.
   */
  function defilerAuBord(maintenant: number, avant: number) {
    image = 0;
    if (!trait && !couloir) return;
    const { left, top } = cadre.getBoundingClientRect();
    const pousse = poussee(
      { x: doigtDuTrait.x - left, y: doigtDuTrait.y - top },
      tailleDuCadre(),
    );
    const attendu = maintenant - immobileDepuis < DELAI_AU_BORD;
    if (!attendu && (pousse.x !== 0 || pousse.y !== 0)) {
      const pas = (VITESSE_AU_BORD * Math.min(maintenant - avant, 50)) / 1000;
      const apres = deplacerLaVue(
        vue,
        { x: -pousse.x * pas, y: -pousse.y * pas },
        grille,
        tailleDuCadre(),
      );
      positionDuTrait = {
        x: positionDuTrait.x + (apres.x - vue.x) / COTE_D_UNE_CASE,
        y: positionDuTrait.y + (apres.y - vue.y) / COTE_D_UNE_CASE,
      };
      vue = apres;
      avancerLeTrait(positionDuTrait);
    }
    image = requestAnimationFrame((suite) => defilerAuBord(suite, maintenant));
  }

  /** Le doigt est maintenant à `position` : le trait ou le couloir la suit, et la grille grandit. */
  function avancerLeTrait(position: Position, capture?: PointerEvent) {
    if (trait) {
      trait = grandirAvecLeTrait(prolongerLeTrait(trait, position));
    } else if (couloir) {
      const avant = couloir;
      const apres = prolongerLeCouloir(avant, position);
      couloir = apres;
      if (apres.grille !== avant.grille) ongrille?.(apres.grille);
      // Dès que le doigt a quitté son carreau, la capture le suit hors du cadre.
      if (capture && avant.chemin.length < 2 && apres.chemin.length >= 2) {
        capturer(capture, capture.pointerId);
      }
    }
  }

  function surveillerLeBord() {
    if (image) return;
    image = requestAnimationFrame((debut) => defilerAuBord(debut + 16, debut));
  }

  $effect(() => () => cancelAnimationFrame(image));

  /** La capture peut être refusée (pointeur déjà relâché, jsdom) : le geste se fait sans elle. */
  function capturer(evenement: PointerEvent, id: number) {
    try {
      (evenement.currentTarget as Element).setPointerCapture?.(id);
    } catch {
      // Sans capture, les mouvements hors du cadre sont simplement perdus.
    }
  }

  /**
   * Un mur posé à un carreau du bord ou moins fait grandir la grille tout de
   * suite : le doigt peut continuer dans la rangée qui vient d'apparaître. Le
   * trait suit la nouvelle grille ; la vue ne bouge pas (voir LA VUE).
   */
  function grandirAvecLeTrait(suite: Trait): Trait {
    const changement = changementEnCours(suite);
    if (!changement) return suite;
    const agrandie = agrandirLaGrille(suite.grille, changement);
    if (agrandie === suite.grille) return suite;
    ongrille?.(agrandie);
    return avecLaGrille(suite, agrandie);
  }

  /** Ce que les doigts veulent, appliqué au trait et à la vue. */
  function suivre(intention: Intention, evenement: PointerEvent) {
    switch (intention.quoi) {
      case "commencer le trait":
        if (actif) {
          trait = commencerUnTrait(murs, grille, retenir(evenement));
        } else {
          couloir = commencerUnCouloir(grille, retenir(evenement));
        }
        ancre = doigtDuTrait;
        immobileDepuis = performance.now();
        surveillerLeBord();
        break;
      case "prolonger le trait":
        if (trait || couloir) avancerLeTrait(retenir(evenement), evenement);
        break;
      case "finir le trait":
        if (trait) {
          const changement = finirLeTrait(
            prolongerLeTrait(trait, position(evenement)),
          );
          trait = null;
          if (changement) ontrait?.(changement);
        } else if (couloir) {
          avancerLeTrait(position(evenement));
          const chemin = couloir.chemin;
          couloir = null;
          if (chemin.length >= 2) {
            oncouloir?.(chemin);
          } else if (chemin.length === 1 && doigts.aGlisse()) {
            // Glissé de plus de 10 px resté dans un carreau : le `click` n'ouvrira
            // rien, ce glissé vaut un appui.
            oncase?.(chemin[0].colonne, chemin[0].ligne);
          }
        }
        break;
      case "abandonner le trait":
        trait = null;
        couloir = null;
        break;
      case "defiler":
        faireDefiler(intention.glisse);
        break;
    }
  }

  function poser(evenement: PointerEvent) {
    const { intention, capturer: aCapturer } = doigts.poser(evenement, actif);
    for (const id of aCapturer) capturer(evenement, id);
    suivre(intention, evenement);
  }

  function ouvrirSiAppui(colonne: number, ligne: number, detail: number) {
    if (doigts.cliquer(detail).quoi === "ouvrir la case") {
      oncase?.(colonne, ligne);
    }
  }
</script>

<!-- Tracer au clavier ou au lecteur d'écran est hors périmètre en v1 (spec des
     plans, « Contraintes ») : la zone de tracé n'a pas de rôle interactif. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="vue"
  bind:this={cadre}
  data-testid="vue-du-plan"
  data-etat={actif ? "actif" : undefined}
  onpointerdown={poser}
  onpointermove={(evenement) => suivre(doigts.glisser(evenement), evenement)}
  onpointerup={(evenement) => suivre(doigts.lever(evenement), evenement)}
  onpointercancel={(evenement) =>
    suivre(doigts.abandonner(evenement), evenement)}
>
  <div
    class="plateau"
    bind:this={plateau}
    style:transform="translate3d({x0 - vue.x}px, {y0 - vue.y}px, 0)"
  >
    <DessinDuPlan
      {grille}
      murs={affiches}
      cases={apercu?.cases ?? cases}
      {repere}
    />
    {#if !actif}
      <BoutonsDesCases {grille} {cases} {repere} onclic={ouvrirSiAppui} />
    {/if}
  </div>
</div>

<style>
  /* Le cadre : il prend la place libre de l'écran et coupe la grille à ses
     bords, sans barre de défilement. Un écart de 12 px sous le titre : les
     murs coupés au défilement ne collent pas à l'en-tête. */
  .vue {
    position: relative;
    margin-top: var(--esp-md);
    flex: 1 1 0;
    min-height: calc(6 * 44px);
    overflow: hidden;
    /* Les doigts sont à nous : un trace, deux font défiler. */
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  /* La grille, décalée pour que le point de la vue soit au coin du cadre. */
  .plateau {
    position: absolute;
    left: 0;
    top: 0;
    will-change: transform;
  }
</style>
