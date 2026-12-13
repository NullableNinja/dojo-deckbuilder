// Paper confetti over a won chapter's receipt (app/ui/fx/atlas-confetti.tsx), at the tier useFx() gives: lying still
// under reduced motion, quicker in fast play. Loaded lazily by app/story/story-receipt.tsx.
import AtlasConfetti from "../ui/fx/atlas-confetti";
import { useFx } from "../ui/fx/use-fx";
import { readSagaPrefs } from "./story-prefs";

export default function ChapterConfetti({ seed }: { seed: number }) {
  const fx = useFx({ fast: readSagaPrefs().fast });
  return <AtlasConfetti fx={fx} seed={seed} />;
}
