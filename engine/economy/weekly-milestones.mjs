// The Quarterly Review's damage milestones for one Boss rules revision (content/packs.json earnRules.weeklyBoss), on
// their own so the review's page and Home can read them without the rest of the economy.

/**
 * The milestones for an attempt on Boss rules `bossRevision`: the revision's own table when it has one, else the
 * default. A revision deals different damage (the Bosses V3 raid runs longer than today's Quick Duel), so each keeps the
 * week's expected pay the same (lead, Dec 18; docs/decisions/bosses-v3-quarterly.md).
 */
export function weeklyMilestones(earn, bossRevision = null) {
  const byRevision = earn.weeklyBoss?.milestonesByBossRevision ?? {};
  return (bossRevision !== null && bossRevision !== undefined && byRevision[String(bossRevision)]) || earn.weeklyBoss?.milestones || [];
}
