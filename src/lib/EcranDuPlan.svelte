<script lang="ts">
  /**
   * Écran plein d'un plan, sur le modèle de l'écran « Combats » : le bouton
   * retour à gauche du titre ramène à la feuille, et le titre est le nom du
   * plan, que le lecteur corrige d'un appui. Dessous, la grille (GrilleDuPlan),
   * où le lecteur trace les murs au doigt, et, tant que le plan n'a ni mur ni case,
   * un indice qui dit, selon le mode, comment tracer un mur ou un couloir. La grille prend toute la hauteur
   * libre de l'écran ; le plan y défile à deux doigts (GrilleDuPlan). « Supprimer ce plan », sous la
   * grille, demande une confirmation avant d'effacer.
   *
   * La barre fixe du bas porte le contrôle « Murs / Cases » et « Annuler ».
   * En mode Murs, un doigt trace ; en mode Cases, un appui sur une case ouvre
   * son panneau (PanneauDeCase), un carreau vide devient une case, et si la case passe sous le panneau, la vue la
   * remonte au-dessus de lui (GrilleDuPlan, `degagerLaCase`). « Annuler » défait le dernier trait entier
   * (un couloir : ses cases et ses murs, posés ou effacés), sans rétrécir la grille. L'historique des traits tient à l'écran ouvert :
   * il repart à zéro quand on revient à la feuille.
   *
   * Le repère « vous êtes ici » (reperes.ts) est déjà à jour quand l'écran
   * s'ouvre : l'écran le montre, et la grille s'ouvre sur lui. Plein ou pâle,
   * et l'indice « § N n'est pas sur ce plan », viennent de reperes.ts
   * (`repereAffiche`, `chapitreAbsentAAnnoncer`).
   */
  import ControleSegmente from "./ControleSegmente.svelte";
  import Dock from "./Dock.svelte";
  import EnTeteDEcran from "./EnTeteDEcran.svelte";
  import GrilleDuPlan from "./GrilleDuPlan.svelte";
  import Indice from "./Indice.svelte";
  import BoutonContour from "./BoutonContour.svelte";
  import PanneauDeCase from "./PanneauDeCase.svelte";
  import PanneauDeConfirmation from "./PanneauDeConfirmation.svelte";
  import {
    agrandirLaGrille,
    agrandirPourLaCase,
    appliquerLeTrait,
    defaireLeTrait,
    type Bord,
    type Changement,
  } from "./murs";
  import {
    appliquerLeCouloir,
    defaireLeCouloir,
    type Carreau,
    type ChangementDeCouloir,
  } from "./couloirs";
  import {
    definirLaCase,
    laCase,
    poserLaCase,
    retirerLaCase,
    type Case,
    type Contenu,
  } from "./cases";
  import type { Grille, OutilDuPlan, Plan } from "./plans";
  import { chapitreAbsentAAnnoncer, repereAffiche } from "./reperes";

  interface Props {
    plan: Plan;
    onrenommer: (nom: string) => void;
    /** Les murs ont changé (un trait, ou « Annuler ») : le plan les enregistre. */
    onmurs: (murs: Bord[]) => void;
    /** Un mur tracé sur le bord a fait grandir la grille : le plan l'enregistre. */
    ongrille: (grille: Grille) => void;
    /** Une case a été écrite ou vidée : le plan enregistre les cases. */
    oncases: (cases: Case[]) => void;
    /** Le dernier chapitre lu, pour savoir si le repère est pâle. */
    chapitre: number;
    /** « Je suis ici » : le plan place le repère sur cette case. */
    onrepere: (colonne: number, ligne: number) => void;
    /** Le lecteur a changé de mode : le plan le retient pour la prochaine ouverture. */
    onoutil: (outil: OutilDuPlan) => void;
    onretour: () => void;
    /** Le lecteur a confirmé : le plan est effacé. */
    onsupprimer: () => void;
  }

  let {
    plan,
    onrenommer,
    onmurs,
    ongrille,
    oncases,
    chapitre,
    onrepere,
    onoutil,
    onretour,
    onsupprimer,
  }: Props = $props();

  let grilleDuPlan: GrilleDuPlan;
  let confirmation = $state(false);
  /** La case dont le panneau est ouvert, en coordonnées du plan. */
  let selection = $state<{ colonne: number; ligne: number } | null>(null);
  // Le mode de départ : celui que le plan a retenu, sinon Cases.
  // svelte-ignore state_referenced_locally
  let outil = $state<OutilDuPlan>(plan.outil ?? "cases");
  $effect(() => {
    if (outil !== (plan.outil ?? "cases")) onoutil(outil);
  });
  /**
   * Les traits de cet écran, du plus ancien au dernier : un trait de murs, ou
   * un couloir (cases et murs), appui sur un carreau vide compris.
   */
  type Trait = { murs: Changement } | { couloir: ChangementDeCouloir };
  let traits = $state.raw<Trait[]>([]);

  function tracer(changement: Changement) {
    const grille = agrandirLaGrille(plan.grille, changement);
    if (grille !== plan.grille) ongrille(grille);
    onmurs(appliquerLeTrait(plan.murs, changement));
    traits = [...traits, { murs: changement }];
  }

  /** Un glissé en mode Cases : les carreaux traversés deviennent des cases, avec leurs murs. */
  function tracerLeCouloir(chemin: readonly Carreau[]) {
    const apres = appliquerLeCouloir(plan.cases, plan.murs, { chemin });
    // La grille a déjà grandi pendant le glissé (ongrille) ; ceci ne change rien.
    if (apres.cases !== plan.cases) oncases(apres.cases);
    if (
      apres.murs.length !== plan.murs.length ||
      apres.changement.mursEfface.length > 0
    ) {
      onmurs(apres.murs);
    }
    traits = [...traits, { couloir: apres.changement }];
  }

  function ecrireLaCase(contenu: Contenu) {
    if (!selection) return;
    const cases = definirLaCase(
      plan.cases,
      selection.colonne,
      selection.ligne,
      contenu,
    );
    if (cases !== plan.cases) oncases(cases);
  }

  /** Un appui en mode Cases : un carreau vide devient une case (la grille grandit si besoin), puis le panneau s'ouvre. */
  function toucherLaCase(colonne: number, ligne: number) {
    if (!laCase(plan.cases, colonne, ligne)) {
      const grille = agrandirPourLaCase(plan.grille, colonne, ligne);
      if (grille !== plan.grille) ongrille(grille);
      oncases(poserLaCase(plan.cases, colonne, ligne));
      traits = [
        ...traits,
        {
          couloir: {
            casesPosees: [{ colonne, ligne }],
            mursPoses: [],
            mursEfface: [],
          },
        },
      ];
    }
    selection = { colonne, ligne };
  }

  function retirerLaCaseOuverte() {
    if (!selection) return;
    const apres = retirerLaCase(
      plan.cases,
      plan.murs,
      selection.colonne,
      selection.ligne,
    );
    oncases(apres.cases);
    if (apres.murs.length !== plan.murs.length) onmurs(apres.murs);
  }

  const repere = $derived(repereAffiche(plan.repere, plan.cases, chapitre));
  const annoncerLeChapitreAbsent = $derived(
    chapitreAbsentAAnnoncer(plan.repere, plan.cases, chapitre),
  );

  function annuler() {
    const dernier = traits.at(-1);
    if (!dernier) return;
    if ("murs" in dernier) {
      onmurs(defaireLeTrait(plan.murs, dernier.murs));
    } else {
      const avant = defaireLeCouloir(plan.cases, plan.murs, dernier.couloir);
      if (avant.cases.length !== plan.cases.length) oncases(avant.cases);
      onmurs(avant.murs);
    }
    traits = traits.slice(0, -1);
  }
</script>

<main class="ecran">
  <EnTeteDEcran
    titre={plan.nom}
    retour="Retour à la feuille"
    {onretour}
    {onrenommer}
  />
  <GrilleDuPlan
    bind:this={grilleDuPlan}
    grille={plan.grille}
    murs={plan.murs}
    cases={plan.cases}
    {repere}
    actif={outil === "murs"}
    ontrait={tracer}
    ongrille={(agrandie) => ongrille(agrandie)}
    oncouloir={tracerLeCouloir}
    oncase={toucherLaCase}
  />
  <div class="bas">
    {#if plan.murs.length === 0 && plan.cases.length === 0}
      <Indice icone="info" role="note" marge="0">
        {#if outil === "murs"}
          Glissez le doigt le long des points pour tracer un mur.
        {:else}
          Glissez le doigt de carreau en carreau pour tracer un couloir.
        {/if}
      </Indice>
    {/if}
    {#if annoncerLeChapitreAbsent}
      <Indice icone="info" role="status" marge="0">
        <b>§ {chapitre}</b> n'est pas sur ce plan.
      </Indice>
    {/if}
    <BoutonContour danger onclick={() => (confirmation = true)}>
      Supprimer ce plan
    </BoutonContour>
  </div>

  <Dock variante="plan">
    <ControleSegmente
      etiquette="Outil"
      bind:valeur={outil}
      options={[
        { valeur: "murs", libelle: "Murs" },
        { valeur: "cases", libelle: "Cases" },
      ]}
    />
    <BoutonContour disabled={traits.length === 0} onclick={annuler}>
      Annuler
    </BoutonContour>
  </Dock>
</main>

{#if selection}
  <PanneauDeCase
    grille={plan.grille}
    cases={plan.cases}
    colonne={selection.colonne}
    ligne={selection.ligne}
    onmodifier={ecrireLaCase}
    onretirer={retirerLaCaseOuverte}
    onici={() => onrepere(selection!.colonne, selection!.ligne)}
    onfermer={() => (selection = null)}
    onouvert={(haut) => grilleDuPlan.degagerLaCase(selection!.ligne, haut)}
  />
{/if}

{#if confirmation}
  <PanneauDeConfirmation
    titre="Supprimer ce plan"
    icone="alerte"
    confirmer="Supprimer le plan"
    onconfirmer={() => {
      confirmation = false;
      onsupprimer();
    }}
    onfermer={() => (confirmation = false)}
  >
    <b>Le plan «&nbsp;{plan.nom}&nbsp;» sera effacé</b>, avec tout ce que vous y
    avez tracé. Cela ne peut pas être annulé.
  </PanneauDeConfirmation>
{/if}

<style>
  /* L'écran tient dans la hauteur du téléphone : en-tête, grille (qui prend
     la place libre), indice et « Supprimer ce plan », puis la barre fixe. */
  .ecran {
    display: flex;
    flex-direction: column;
    min-height: 100dvh;
    max-width: 480px;
    margin: 0 auto;
    /* Place pour la barre fixe : 1 + 12 + 52 + 22 px, puis l'écart d'une
       section, pour que « Supprimer ce plan » reste au-dessus d'elle. */
    padding-bottom: calc(
      87px + var(--esp-section) + env(safe-area-inset-bottom)
    );
  }
  .bas {
    display: grid;
    gap: var(--esp-section);
    padding: var(--esp-section) var(--gutter) 0;
  }
</style>
