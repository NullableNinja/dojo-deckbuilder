// Every fighter's chapters as Story Mode arcs (owner, Dec 12: the Classic boards retire, nothing playable is lost). The
// importer (scripts/story/story-import.mjs) builds Parry's and Bento's arcs from their hand-made plans (story-demo-plan.mjs);
// this builds a plan for every other fighter the Classic boards held, from their data alone: content/story/story-mode.json
// (the acts, their order, key and side pages, each act's bout terms) and content/story/campaigns/<id>.json (the scenes).
// No ID is special here: every choice is read from the data or taken by position, so a fighter added to the data gets
// an arc the same way. Copy invented here starts with "Draft:"; boards and backdrops are first drafts for the designers.

const GOLD_STARS = (amount) => [{ kind: "forgeMaterial", id: "gold-star", amount, for: "protagonist" }];

/**
 * Board drafts, taken in turn by a chapter's position in its arc. Each is a ring with one or two wings and the
 * objective its tokens serve (`key` objectives need their key and door tokens: `{key}` is filled per chapter).
 */
const BOARDS = [
  {
    topology: "ring-wings",
    ring: ["start", "boss-gate", "event", "witness*", "bout", "story:open", "event^", "crossroads", "treasure", "shortcut>t14", "hazard", "bout", "event", "shop", "witness*", "story:mid", "event^", "rest", "bout", "event", "treasure", "story:pre-boss", "rest", "event"],
    wings: [{ at: 7, rejoin: 11, label: "The side office", tiles: ["event", "elite", "witness*", "training", "treasure"] }],
    objective: { kind: "collect", count: 3, label: "Draft: take three witness statements", reward: [{ kind: "maxHp", amount: 3 }, { kind: "token.add", token: "reroll" }] },
    mutations: [{ onLap: 2, label: "Draft: the office fills up", effects: [{ kind: "board.plant", tileKind: "hazard", ahead: [2, 7] }] }],
  },
  {
    topology: "figure-8",
    ring: ["start", "boss-gate", "event", "crossroads", "key:{key}*", "bout", "story:open", "crossroads", "event^", "hazard", "treasure", "event", "witness", "bout", "rest", "event", "shop", "story:mid", "event", "shortcut>t22", "event", "rest", "bout", "story:pre-boss", "event^", "treasure"],
    wings: [
      { at: 3, rejoin: 6, label: "The locked cupboard", toward: [40, 76], tiles: ["door:{key}", "witness*", "elite", "witness*"] },
      { at: 7, rejoin: 12, label: "The queue", via: [[56, 30], [48, 18]], tiles: ["event", "rest", "treasure", "event"] },
    ],
    objective: { kind: "key", count: 3, label: "Draft: find the key, then two files behind its door", reward: [{ kind: "deskItem.add", offer: 2 }] },
    mutations: [{ onLap: 2, label: "Draft: the queue reaches the door", effects: [{ kind: "board.plant", tileKind: "event", ahead: [2, 8] }] }],
  },
  {
    topology: "two-loops",
    ring: ["start!", "boss-gate", "event", "bout", "story:open", "treasure", "event^", "hazard", "event", "crossroads", "witness*", "rest", "bout", "training", "shop", "treasure", "event^", "witness*", "event", "rest", "treasure", "story:mid", "crossroads", "shortcut>t26", "rest", "event", "bout", "story:pre-boss", "event", "witness"],
    wings: [
      { at: 9, rejoin: 21, label: "The back room", via: [], tiles: ["event", "witness", "hazard", "event", "rest"] },
      { at: 22, rejoin: 26, label: "The front desk", toward: [66, 64], tiles: ["event", "elite", "training", "rest"] },
    ],
    objective: { kind: "collect", count: 3, label: "Draft: file three statements before closing", reward: [{ kind: "hp", amount: "full" }, { kind: "deskItem.add", offer: 2 }] },
    mutations: [{ onLap: 2, label: "Draft: closing time is called", effects: [{ kind: "board.plant", tileKind: "rest", ahead: [2, 8] }] }],
  },
];

/** The fighter's catalog number ("DDB-CHR-CORE-005" → "005"): the arc's and its chapters' ids, and its art folder. */
const numberOf = (fighterId) => fighterId.split("-").at(-1);
/** A stable pick from a list by a string (a backdrop for an arc): the same arc always gets the same one. */
function pick(list, key) {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return list[hash % list.length];
}

/**
 * The plan of every arc the Classic boards held whose lead `planned` does not already cover. `story` is
 * story-mode.json; `titleOf(fighterId, node)` is a chapter's title (the Living Dojo's); `backdrops` are the location ids there is art for; `titleCardFor(number, node)` is the chapter's title
 * card path, or null when there is none.
 */
export function classicArcs(story, { planned, titleOf, backdrops, titleCardFor }) {
  const acts = story.acts.map((act) => act.id);
  // Each act's elites (a Boss profile on one stage, with its encounter), by the Classic chapter they stood before: that
  // chapter's elite bout is the Boss fight.
  const eliteBefore = new Map(story.acts.flatMap((act) => act.elites ?? []).filter((elite) => elite.placement?.type === "beforeNode")
    .map((elite) => [elite.placement.node, { bossProfileId: elite.bossProfileId, stage: elite.stage, encounter: elite.encounter }]));
  const byOrder = [...story.campaigns].sort((a, b) => acts.indexOf(a.act) - acts.indexOf(b.act) || a.order - b.order);
  const arcIdOf = (fighterId) => planned.get(fighterId) ?? `arc-${numberOf(fighterId)}`;
  // Key testimonies build on one another in their act. Side testimonies open with the act and never block the key path.
  const keyArcs = (act) => byOrder.filter((campaign) => campaign.act === act && campaign.path === "key").map((campaign) => arcIdOf(campaign.id));
  const opensAfter = (campaign) => {
    const keys = keyArcs(campaign.act);
    const keyIndex = keys.indexOf(arcIdOf(campaign.id));
    if (keyIndex > 0) return { arcComplete: keys[keyIndex - 1] };
    const actIndex = acts.indexOf(campaign.act);
    const gate = actIndex === 0 ? keys.slice(0, 1) : keyArcs(acts[actIndex - 1]);
    return gate.length === 1 ? { arcComplete: gate[0] } : { allOf: gate.map((arcId) => ({ arcComplete: arcId })) };
  };
  return byOrder.filter((campaign) => !planned.has(campaign.id)).map((campaign) => {
    const act = story.acts.find((entry) => entry.id === campaign.act);
    const number = numberOf(campaign.id);
    const id = `arc-${number}`;
    const roster = byOrder.filter((other) => other.act === campaign.act && other.id !== campaign.id).map((other) => other.id);
    const backdrop = pick(backdrops, id);
    // One chapter per Classic chapter (its Living Dojo node), then a closing chapter cut from the fighter's ending and
    // post-credits beat, as Parry's and Bento's arcs end (an arc has 4 to 6 chapters).
    const steps = [...campaign.chapters.map((node) => ({ node: node.nodeId, boss: node.opponentId })), { node: null, boss: null }];
    const chapters = steps.map((step, index) => {
      const board = BOARDS[index % BOARDS.length];
      const chapterId = `ch-${number}-${index + 1}`;
      const key = `run.${chapterId}-key`;
      const boss = step.boss ?? roster[(index + roster.length - 1) % roster.length];
      const others = roster.filter((fighterId) => fighterId !== boss);
      const from = (offset) => others[(index * 3 + offset) % others.length];
      const closing = !step.node;
      return {
        id: chapterId, title: (step.node && titleOf(campaign.id, step.node)) || (closing ? `Draft: ${campaign.title}, the ending` : `Chapter ${index + 1}`),
        campaign: campaign.id, node: step.node, canonId: closing ? `${number}-ending` : undefined, backdrop,
        withOpening: index === 0, titleCard: step.node ? titleCardFor(number, step.node) : null, cast: [campaign.id, boss],
        noticeboard: "Draft: noticeboard",
        tornPage: { id: `torn-${chapterId}`, title: `Draft: ${campaign.title}, page ${index + 1}`, text: `Draft: a page torn from ${campaign.title}. The rest of it is still on file.` },
        ...(closing ? { defeat: [{ kind: "narration", delivery: "night_book", text: "Draft: Entry. Not tonight. The file stays open on the desk." }] } : {}),
        // An act elite's opponent is its Boss profile (a card the screens name and show like a fighter).
        fights: [from(0), from(1)], elite: eliteBefore.get(step.node)?.bossProfileId ?? from(2), ...(eliteBefore.has(step.node) ? { eliteBoss: eliteBefore.get(step.node) } : {}), boss, bossDifficulty: act.chapters.difficulty,
        objective: board.objective, mutations: board.mutations,
        board: {
          topology: board.topology,
          ring: board.ring.map((token) => token.replace("{key}", key)),
          wings: board.wings.map((wing) => ({ ...wing, theme: wing.label.toLowerCase().replace(/^the /, "").replace(/[^a-z]+/g, "-"), tiles: wing.tiles.map((token) => token.replace("{key}", key)) })),
        },
        generated: true,
      };
    });
    return {
      id, act: campaign.act, difficulty: act.bouts.difficulty,
      file: {
        id, title: campaign.title, protagonistId: campaign.id, protagonistTags: campaign.pageStyle ? [campaign.pageStyle] : [], act: campaign.act,
        cover: `covers/${id}`, tease: campaign.tease, opensAfter: opensAfter(campaign), introducedIn: null,
        chapters: chapters.map((chapter) => chapter.id), next: [], keepsake: { offer: 3 }, rewards: { onComplete: GOLD_STARS(campaign.path === "key" ? 6 : 4) },
        path: campaign.path,
      },
      chapters,
    };
  });
}

// ---------- The Renewal Hearing ----------

/** A Classic box ({ text, delivery, speakerId }) as Story beats: spoken lines are said, the rest are captions. */
function beatsOf(boxes, prefix, splitLine) {
  let count = 0;
  return boxes.flatMap((box) => splitLine(box.text).map((text) => {
    count += 1;
    const id = `${prefix}${count}`;
    if (box.delivery === "spoken" && box.speakerId) return { id, kind: "line", speaker: box.speakerId, text };
    if (box.delivery === "stage_direction") return { id, kind: "action", text };
    return { id, kind: "caption", delivery: box.delivery === "minutes" ? "minutes" : "night_book", text };
  }));
}

/**
 * The Renewal Hearing (the Classic boards' finale, story-mode.json `finale`) as the Saga's last arc: the Board's claims,
 * each answered by presenting one of the exhibits (a choice: the right exhibit takes the ruling, a wrong one the dry
 * line and a second try), the contest, the final bout against the finale's Boss profile, then the coda. It opens once
 * every key arc of the finale's act is complete (the Classic boards called the hearing when that act was filed). Its
 * lead is the lead of that act's last key arc. Returns null when the data has no finale.
 */
export function hearingArc(story, { planned, backdrops, splitLine }) {
  const finale = story.finale;
  if (!finale?.claims?.length || !finale.boss) return null;
  const keyCampaigns = story.campaigns.filter((campaign) => campaign.act === finale.act && campaign.path === "key").sort((a, b) => a.order - b.order);
  const arcIdOf = (fighterId) => planned.get(fighterId) ?? `arc-${numberOf(fighterId)}`;
  const lead = keyCampaigns.at(-1).id;
  const roster = story.campaigns.filter((campaign) => campaign.act === finale.act && campaign.id !== lead).map((campaign) => campaign.id);
  const exhibits = (story.corkboard ?? []).filter((item) => item.exhibit).sort((a, b) => a.exhibit - b.exhibit);
  const board = finale.speakerId;
  const backdrop = backdrops.find((id) => id.includes("hearing")) ?? pick(backdrops, "arc-hearing");
  const caption = (id, text, delivery = "minutes") => splitLine(text).map((part, index) => ({ id: `${id}${index + 1}`, kind: "caption", delivery, text: part }));

  /** A claim's scenes: the claim, the exhibits to present, the ruling, and a second try after a wrong exhibit. */
  const claimScenes = (sceneId, claim, cast) => {
    const ruled = `${sceneId}-ruled`;
    const again = `${sceneId}-again`;
    const flag = `arc.hearing-${claim.id}`;
    // A story choice offers 2 or 3 options: the right exhibit and two others, a different two on the second try, in
    // exhibit order.
    const others = exhibits.filter((exhibit) => exhibit.exhibit !== claim.exhibit);
    const offered = (shift) => exhibits.filter((exhibit) => exhibit.exhibit === claim.exhibit || [0, 1].some((n) => others[(claim.exhibit + shift + n) % others.length] === exhibit));
    const present = (prompt, beatId, right, wrong, shift) => ({
      id: beatId, kind: "choice", prompt,
      options: offered(shift).map((exhibit) => (exhibit.exhibit === claim.exhibit
        ? { label: exhibit.title, goto: ruled, effects: right }
        : { label: exhibit.title, goto: wrong })),
    });
    return {
      [sceneId]: { backdrop, cast, legacyIds: [`finale:claim:${claim.id}`], beats: [
        ...splitLine(claim.claim).map((text, index) => ({ id: `c${index + 1}`, kind: "line", speaker: board, text })),
        present("Present an exhibit", "present", [{ kind: "flag.set", flag }, { kind: "xp", amount: 3 }], again, 0),
      ] },
      [again]: { backdrop, cast, beats: [
        ...splitLine(finale.dryLine?.line ?? "Not that one.").map((text, index) => ({ id: `d${index + 1}`, kind: "line", speaker: board, text })),
        present("Present another exhibit", "present-again", [{ kind: "flag.set", flag }, { kind: "xp", amount: 1 }], ruled, 2),
      ] },
      [ruled]: { backdrop, cast, beats: [...(claim.extraLine ? beatsOf([claim.extraLine], "x", splitLine) : []), ...caption("r", claim.ruling)] },
    };
  };
  const scene = (beats, cast) => ({ backdrop, cast, beats });
  const [first, second, third, fourth, fifth] = finale.claims;
  const fighter = (index) => roster[index % roster.length];
  const castOf = (opponent) => [{ id: lead, side: "right" }, { id: opponent, side: "left" }];

  const chapters = [
    { title: "The Claims", claims: [first, second, third], preBoss: null },
    { title: "The Exhibits", claims: [fourth, fifth].filter(Boolean), preBoss: finale.contest?.line ?? null },
    { title: "The Final Bout", claims: [], finalBout: true },
    { title: "Coda", claims: [], coda: true },
  ].map((plan, index) => {
    const id = `ch-hearing-${index + 1}`;
    const tokens = BOARDS[index % BOARDS.length];
    const key = `run.${id}-key`;
    const boss = plan.finalBout ? finale.boss.bossProfileId : fighter(index);
    const cast = castOf(plan.finalBout ? fighter(index) : boss);
    const stops = ["open", "mid", "pre-boss"];
    const scenes = {};
    stops.forEach((stop, at) => {
      const claim = plan.claims[at];
      if (claim) Object.assign(scenes, claimScenes(`${id}.${stop}`, claim, cast));
    });
    if (plan.preBoss) scenes[`${id}.pre-boss`] = scene(splitLine(plan.preBoss).map((text, at) => ({ id: `p${at + 1}`, kind: "line", speaker: board, text })), cast);
    if (plan.finalBout) {
      const ruling = finale.fullRuling ?? {};
      scenes[`${id}.open`] = scene(caption("e", (ruling.exhibits ?? []).join(" ") || "The exhibits are entered into the record."), cast);
      scenes[`${id}.mid`] = scene(caption("f", (ruling.findings ?? []).join(" ") || "The Board considers its findings."), cast);
      scenes[`${id}.pre-boss`] = scene(caption("a", [ruling.admission].flat().filter(Boolean).join(" ") || "The Board calls its last witness."), cast);
    }
    if (plan.coda) {
      const panels = finale.coda ?? [];
      stops.forEach((stop, at) => { scenes[`${id}.${stop}`] = scene(panels.slice(at, at + (at === 2 ? panels.length : 1)).flatMap((panel, n) => caption(`k${n}-`, panel.line || panel.caption, "night_book")), cast); });
    }
    for (const stop of stops) scenes[`${id}.${stop}`] ??= scene(caption("s", "The hearing continues.", "minutes"), cast);
    scenes[`${id}.vs`] = scene(plan.finalBout ? beatsOf([{ text: finale.contest?.line ?? "The Board rises.", delivery: "spoken", speakerId: board }], "v", splitLine) : caption("v", "The Board calls a witness.", "minutes"), cast);
    scenes[`${id}.won`] = scene(plan.finalBout ? beatsOf([...(finale.victory ?? []), ...(finale.signature ? [{ text: finale.signature, delivery: "spoken", speakerId: finale.signatureSpeakerId }] : [])], "w", splitLine)
      : plan.coda ? beatsOf(finale.postCredits ?? [], "w", splitLine) : caption("w", "Noted in the Minutes.", "minutes"), cast);
    scenes[`${id}.lost`] = scene(caption("l", "The Board adjourns. The hearing will sit again.", "minutes"), cast);
    return {
      id, title: plan.title, campaign: null, node: null, canonId: `hearing-${index + 1}`, backdrop, cast: [lead, boss],
      noticeboard: "The Board's noticeboard",
      tornPage: { id: `torn-${id}`, title: `Draft: the Minutes, page ${index + 1}`, text: "Draft: a page of the Minutes. Somebody has underlined 'renewed' in pencil." },
      fights: [fighter(index + 1), fighter(index + 2)], elite: plan.finalBout ? fighter(index + 3) : (finale.cameos?.[index] ?? fighter(index + 3)),
      ...(!plan.finalBout && finale.cameos?.[index] ? { eliteBoss: { bossProfileId: finale.cameos[index], stage: "rival", encounter: null } } : {}),
      boss, ...(plan.finalBout ? { bossBoss: { bossProfileId: finale.boss.bossProfileId, stage: finale.boss.stage, encounter: finale.boss.encounter } } : {}),
      bossDifficulty: story.acts.find((act) => act.id === finale.act)?.chapters?.difficulty,
      objective: tokens.objective, mutations: tokens.mutations,
      board: {
        topology: tokens.topology, ring: tokens.ring.map((token) => token.replace("{key}", key)),
        wings: tokens.wings.map((wing) => ({ ...wing, theme: wing.label.toLowerCase().replace(/^the /, "").replace(/[^a-z]+/g, "-"), tiles: wing.tiles.map((token) => token.replace("{key}", key)) })),
      },
      script: scenes, generated: true,
    };
  });
  return {
    id: "arc-hearing", act: finale.act, difficulty: story.acts.find((act) => act.id === finale.act)?.bouts?.difficulty,
    file: {
      id: "arc-hearing", title: "The Renewal Hearing", protagonistId: lead, protagonistTags: [], act: finale.act, cover: "covers/arc-hearing",
      tease: "The Board is sitting. The license is up for renewal.", introducedIn: null, next: [],
      opensAfter: { allOf: keyCampaigns.map((campaign) => ({ arcComplete: arcIdOf(campaign.id) })) },
      chapters: chapters.map((chapter) => chapter.id), keepsake: { offer: 3 }, rewards: { onComplete: GOLD_STARS(10) }, path: "finale",
    },
    chapters,
  };
}
