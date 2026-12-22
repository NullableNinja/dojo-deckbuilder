// The browser's career for the Daily Bout's reward (app/today/daily-reward.ts): what this career owns and holds in foil,
// what it has been paid, and the one reward door it files through (careerStore.fileIdeaPay).
import { careerStore, economy } from "../career/career.ts";
import { alreadyPaid } from "../../engine/economy/wallet.mjs";
import { idWasPaid } from "../../engine/economy/paid-ids.mjs";
import type { RewardCareer } from "./daily-reward.ts";

export const browserRewardCareer = (): RewardCareer => ({
  owns: (key) => { const state = careerStore.get().state; return Boolean(state && economy.ownedCards(state).has(key)); },
  foiled: (key) => { const state = careerStore.get().state; return Boolean(state && economy.ownedFoils(state).has(key)); },
  fileIdeaPay: (ruleId, receiptId, usage) => careerStore.fileIdeaPay(ruleId, receiptId, usage),
  wasPaid: (receiptId) => { const state = careerStore.get().state; return Boolean(state && (alreadyPaid(state, receiptId) || idWasPaid(state, receiptId))); },
});
