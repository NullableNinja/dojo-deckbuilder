// The Card Forge's simpler screens (app/forge/card-forge-page.tsx owns the state and picks the screen): My cards, the
// recipes list, and the note for a card that is no longer in My cards.
import type { ComponentProps, ReactNode } from "react";
import { RECIPES, type ForgeRecipe } from "./forge-flow";
import { ForgeBinderPanel } from "./forge-binder-panel";
import { RecipeRow } from "./forge-home";
import { navigate } from "../shell/routing";
import { PfScreen, usePfScreen } from "../ui/pf-screen";
import "./forge-screens-phone.css";

const toBinder = () => navigate({ page: "forge", screen: "binder" });

/** A card's address names a card that is gone: say so, and point to My cards. */
export function ForgeMissingCard({ back }: { back: ReactNode }) {
  return <section className="forge-screen" aria-labelledby="forge-missing-title">{back}<h1 id="forge-missing-title">That card is not in My cards</h1><p className="forge-hint">It may have been removed. Your other cards are in My cards.</p><button type="button" className="button ghost" onClick={toBinder}>My cards</button></section>;
}

/** Every recipe: a finished, fairly priced card that opens on the builder's last step. */
export function ForgeRecipesScreen({ back, pictures, onPick }: { back: ReactNode; pictures: Record<string, string>; onPick: (recipe: ForgeRecipe) => void }) {
  // On a phone the list is one screen (APP-FEEL): it scrolls in the body; each recipe is its own way in.
  return <section className="forge-screen" aria-labelledby="forge-recipes-page-title"><PfScreen>
    {back}
    <span className="eyebrow">Recipes</span>
    <h1 id="forge-recipes-page-title">Ready-made cards</h1>
    <p className="forge-lead">Each one is a finished, fairly priced card. It opens on the last step: change anything, then save it.</p>
    <ul className="forge-recipes">{RECIPES.map((recipe) => <RecipeRow key={recipe.id} recipe={recipe} pictures={pictures} onPick={onPick} />)}</ul>
  </PfScreen></section>;
}

type BinderScreenProps = Omit<ComponentProps<typeof ForgeBinderPanel>, "openUid" | "empty" | "storedBytes"> & { back: ReactNode; onNew: () => void };

/** My cards: every saved design, the Forge Five strip, export and import. Empty, it offers a first card or a recipe. */
export function ForgeBinderScreen({ back, onNew, ...panel }: BinderScreenProps) {
  // On a phone My cards is one screen (APP-FEEL): the cards scroll in the body and + New card is the action row. An
  // empty binder keeps its own Start my first card, so the row is only there when there are cards.
  const screen = usePfScreen();
  const pinned = screen && panel.binder.designs.length > 0;
  const newCard = <button type="button" className="button primary" onClick={onNew}>+ New card</button>;
  return <div className={`forge-screen${screen ? " is-screen" : ""}`}><PfScreen action={pinned ? <div className="forge-start-actions forge-screen-action">{newCard}</div> : undefined}>
    <div className="forge-screen-bar">{back}{!pinned && newCard}</div>
    <ForgeBinderPanel {...panel} openUid={null} storedBytes={JSON.stringify(panel.binder).length}
      empty={<><p className="forge-hint">No cards yet. Make one in five short steps, or start from a recipe.</p><div className="forge-start-actions"><button type="button" className="button primary" onClick={onNew}>Start my first card</button><button type="button" className="button ghost" onClick={() => navigate({ page: "forge", screen: "recipes" })}>Recipes</button></div></>} />
  </PfScreen></div>;
}
