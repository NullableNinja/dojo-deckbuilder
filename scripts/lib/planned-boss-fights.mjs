// The Boss fights content plans by catalog ID (docs/second-printing-bosses-plan.md, step 3c): every Story Mode act elite
// and the finale (content/story/story-mode.json: one Profile on one stage, with its encounter) and every Case File
// (content/case-files.json: one Profile per ladder stage). These are the fights the app starts with named Profiles
// (the retired Classic boards read them; app/play/cases-page.tsx); a random Boss Blitz draws from whatever is dealt.
// scripts/build/build-cards.mjs checks each against the Second Printing pack (plannedFightReasons), so Boss fights
// keep dealing the First Printing until every one of them can be seated. Pure apart from readPlannedBossFights.
import { readFileSync } from "node:fs";

const fromStoryBoss = (name, boss) => ({ name, bossProfiles: [boss.bossProfileId], stages: [boss.stage], encounters: [boss.encounter ?? null] });

/** The planned fights in Story Mode and the Case Files, as `{ name, bossProfiles, stages?, encounters? }`. */
export function plannedBossFights(story, caseFiles) {
  return [
    ...story.acts.flatMap((act) => act.elites.map((elite, index) => fromStoryBoss(`Story Mode act ${act.id} elite ${index + 1}`, elite))),
    ...(story.finale?.boss ? [fromStoryBoss("Story Mode finale", story.finale.boss)] : []),
    ...caseFiles.cases.map((file) => ({ name: `Case File ${file.id}`, bossProfiles: file.bosses })),
  ];
}

const readJson = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));

/** The planned fights, read from the content files. */
export const readPlannedBossFights = () => plannedBossFights(readJson("content/story/story-mode.json"), readJson("content/case-files.json"));
