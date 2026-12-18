// The Card Library and the Collection, in their own chunk: the shell never downloads the card database
// (docs/performance-audit.md).
import { CardLibrary } from "./card-library";
import CollectionPage from "../collection/collection-page";

export function CardsPage({ cardId, view, headerArt }: { cardId?: string; view?: "binder"; headerArt: string }) {
  return <CardLibrary cardId={cardId} view={view} headerArt={headerArt} />;
}

export function CollectionRoute({ routeTab, seriesId }: { routeTab?: string; seriesId?: string }) {
  return <CollectionPage routeTab={routeTab} seriesId={seriesId} />;
}
