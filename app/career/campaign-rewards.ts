// A fighter's campaign chapter won (the Living Dojo), from any mode that plays one: Story Mode v1's runner and Story
// Mode v2's chapters. Files the chapter and, on the campaign's first completion, grants a foil of the fighter's
// character card, once, cosmetic only (Command Center CHAR-02). One place for the rule, so both modes pay the same.
import { campaignDone, readLivingSave, recordChapterWin, type CampaignNode, type LivingSave } from "./living-dojo";
import { careerStore } from "./career";

type CampaignWin = { save: LivingSave; firstCompletion: boolean; foil: boolean };

/** Files a won chapter; `foil` is true when this win completed the campaign for the first time and paid its foil. */
export function fileCampaignWin(fighterId: string, nodeId: string, chapters: Pick<CampaignNode, "id" | "requiresNode">[]): CampaignWin {
  const wasDone = campaignDone(readLivingSave(), fighterId);
  const save = recordChapterWin(fighterId, nodeId, chapters);
  const firstCompletion = !wasDone && campaignDone(save, fighterId);
  return { save, firstCompletion, foil: firstCompletion && careerStore.awardFoil(fighterId) };
}
