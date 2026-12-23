// Host capabilities: Scene, the current Location's events, counters, bets and markers.
// One of the capability adapters that make up Game.host() (engine/effects/host/index.mjs): the interface effect
// programs (engine/effects/effect-program.mjs) use to read and change the game. Each takes the game and returns
// plain functions; none of them reads a card's name or ID.
import { ZONES, clone } from "./shared.mjs";

export function sceneCapabilities(game) {
  return { ...sceneEvents(game), ...sceneBets(game), ...sceneMarkers(game) };
}

/** Scene counts and changes, and what the current Location noted about the Attack in progress. */
function sceneEvents(game) {
  const seat = (id) => game.players[id];
  return {
    /** A Location's shared count for this scene entry; at its threshold the scene asks to change. Only the current
     * Location counts (an effect of a Location that has just left play changes nothing). */
    countSceneEvent: (run, key, amount, threshold) => {
      if (!game.isCurrentScene(run)) return;
      const scene = game.scene();
      scene.counts[key] = (scene.counts[key] ?? 0) + amount;
      game.emitSceneEvent("scene-count", { key, count: scene.counts[key], threshold });
      // Only a request: the Location is replaced after the triggering effect finishes (rules glossary: Scene Change).
      if (scene.counts[key] >= threshold) game.requestSceneChange();
    },
    requestSceneChange: (run) => { if (game.isCurrentScene(run)) game.requestSceneChange(); },
    // Locations at strike time: the event's Attack record, the scene's own values, and this turn's facts.
    markEventAttack: (run, key) => {
      const record = game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId);
      if (!record || !game.isCurrentScene(run)) return false;
      if (!record.marks.includes(key)) record.marks.push(key);
      game.emitSceneEvent("scene-mark", { key, player: run.actorId });
      return true;
    },
    // Card unlocks wave 6.
    eventAttackIsCombo: (run) => Boolean(game.sp().comboAttacks?.[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]),
    previousZoneAgainstTarget: (run) => game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.previousZone ?? null,
    strikeArmorCoverage: (run, name) => game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.coverage?.[name] ?? 0,
    // Read through `_sp`: game.scene() would create the scene's state just to answer a question.
    blockedHereBefore: (defenseId) => (game._sp?.scene?.blockedDefenses ?? []).includes(defenseId),
    /** The follow-up waits until the enclosing action (an Attack, a Combo's whole payoff) is over. */
    afterEnclosingAction: (run, ops) => {
      if (!game.isCurrentScene(run)) return false;
      (game.sp().sceneQueue ??= []).push({ event: run.ctx.locationEvent ?? null, playerId: run.actorId, locationId: run.sourceId, context: {}, ops });
      return true;
    },
    /** "May generate 0 printed Focus": the event Attack's printed Focus gain is replaced. */
    replaceEventPrintedFocus: (run) => {
      const record = game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId);
      if (!record || !game.isCurrentScene(run)) return false;
      record.printedFocusReplaced = true;
      return true;
    },
    skipEventKata: (run) => {
      const card = run.ctx.eventCard ?? (run.ctx.eventCardId ? game.findInstance(seat(run.actorId), run.ctx.eventCardId) : null);
      if (!card) return false;
      game.sp().skippedKata = card.instanceId;
      return true;
    },
  };
}

/** Hand bets, Defense Guard marks, and the Scene state, counters and per-player values. */
function sceneBets(game) {
  const seat = (id) => game.players[id];
  return {
    /** A bet: one Attack in hand, revealed and remembered for its player while this scene entry lasts. */
    markHandBet: (run, cardId) => {
      const player = seat(run.actorId);
      const card = player.hand.find((entry) => entry.instanceId === cardId);
      if (!card || !game.isCurrentScene(run)) return false;
      (game.scene().bets ??= {})[player.id] = cardId;
      game.emitSceneEvent("scene-bet", { player: player.id, card: card.catalogId, cardName: card.name });
      return true;
    },
    isMarkedBet: (run, cardId) => Boolean(cardId) && game._sp?.scene?.bets?.[run.actorId] === cardId,
    settleHandBet: (run, cardId) => {
      const bets = game.scene().bets ?? {};
      if (!cardId || bets[run.actorId] !== cardId) return false;
      delete bets[run.actorId];
      game.emitSceneEvent("scene-bet-settled", { player: run.actorId });
      return true;
    },
    /** "Mark your active fighter": its next played Defense gains Guard (a new mark replaces the old one). */
    markNextDefenseGuard: (run, guard) => {
      if (!game.isCurrentScene(run)) return false;
      // The mark names the active fighter: after a Tag, another fighter's Defense leaves it in place (game.mjs).
      (game.scene().defenseMarks ??= {})[run.actorId] = { guard, fighter: seat(run.actorId).activeIndex ?? 0 };
      game.emitSceneEvent("scene-defense-mark", { player: run.actorId, guard });
      return true;
    },
    eventAttackFlowAtPlay: (run) => Boolean(game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.flowAtPlay),
    eventAttackMarked: (run, key) => Boolean(game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.marks.includes(key)),
    sceneState: (key) => game.scene().state?.[key] ?? null,
    /** A count of the scene's own counters ("the puddle"), and spending them as a payment. */
    sceneCounter: (key) => { const value = game.scene().state?.[key]; return Number.isInteger(value) ? value : 0; },
    spendSceneCounter: (run, key, amount) => {
      const state = game.scene().state ??= {};
      if (!game.isCurrentScene(run) || !(Number.isInteger(state[key]) && state[key] >= amount)) return null;
      state[key] -= amount;
      game.emitSceneEvent("scene-state", { key, value: state[key] });
      return true;
    },
    /** A zone a player chose for this scene entry. The choices stay secret until every player in the scene has made
     * theirs, then are revealed together (one event). */
    playerSceneValue: (playerId, key) => game.scene().players?.[key]?.[playerId] ?? null,
    setPlayerSceneValue: (run, key, value) => {
      if (!game.isCurrentScene(run)) return;
      const values = ((game.scene().players ??= {})[key] ??= {});
      values[run.actorId] = value;
      if (game.scenePlayers().every((player) => values[player.id] !== undefined)) game.emitSceneEvent("scene-choices", { key, values: { ...values } });
    },
  };
}

/** Scene zones, cycles, zone markers, Attack sequences and Scene Speed. */
function sceneMarkers(game) {
  return {
    /** The event strike's zone, collected for this scene entry; once every required zone is in, the scene changes. */
    collectSceneZone: (run, key, required) => {
      const zone = run.ctx.zone;
      if (!game.isCurrentScene(run) || !ZONES.includes(zone)) return;
      const state = game.scene().state ??= {};
      const collected = Array.isArray(state[key]) ? state[key] : [];
      if (!collected.includes(zone)) state[key] = [...collected, zone];
      game.emitSceneEvent("scene-collected", { key, values: [...state[key]], required: [...required] });
      if (required.every((value) => state[key].includes(value))) game.requestSceneChange();
    },
    /** "May go to their deck top instead": the event's Defense is offered back once the enclosing Attack is over. */
    offerDefenseTopdeck: (run, ops) => {
      const card = run.ctx.defenseCard;
      if (!card || !game.isCurrentScene(run)) return false;
      (game.sp().defenseTopdecks ??= []).push({ playerId: run.actorId, defenseId: card.instanceId, locationId: run.sourceId, catalogId: run.catalogId, ops });
      return true;
    },
    setSceneState: (run, key, value) => { if (game.isCurrentScene(run)) { (game.scene().state ??= {})[key] = clone(value); game.emitSceneEvent("scene-state", { key, value: clone(value) }); } },
    advanceSceneCycle: (run, key, cycle) => {
      if (!game.isCurrentScene(run)) return;
      const state = game.scene().state ??= {};
      // An unset value (indexOf gives -1) starts the cycle at its first entry.
      state[key] = cycle[(cycle.indexOf(state[key]) + 1) % cycle.length];
      game.emitSceneEvent("scene-state", { key, value: state[key] });
    },
    /** Take the declared zone's marker, if it is still here; the last one taken changes the scene. */
    claimZoneMarker: (run, key) => {
      const state = game.scene().state ??= {};
      const markers = Array.isArray(state[key]) ? state[key] : [];
      if (!game.isCurrentScene(run) || !markers.includes(run.ctx.zone)) return false;
      state[key] = markers.filter((zone) => zone !== run.ctx.zone);
      game.emitSceneEvent("scene-state", { key, value: [...state[key]] });
      if (!state[key].length) game.requestSceneChange();
      return true;
    },
    /** The declared zones of this player's first Attack cards against the event's target this turn and scene entry,
     * up to and including this one; null once `max` are recorded (a later Attack card is not part of the sequence). */
    recordAttackSequence: (run, key, max) => {
      const sequences = game.scene().sequences ??= {};
      const id = `${key}|${run.actorId}|${run.bindings?.fighters?.target ?? ""}|${game.round}:${game.turns}`;
      const zones = sequences[id] ??= [];
      if (zones.length >= max || !run.ctx.zone) return null;
      zones.push(run.ctx.zone);
      return [...zones];
    },
    // "Their then-active fighter has +1 Speed while this Location is current": kept by fighter, so a Tag leaves it behind.
    sceneSpeed: (run, amount) => { if (game.isCurrentScene(run)) { const speed = (game.scene().speed ??= {})[run.actorId] ??= {}; const fighter = game.players[run.actorId].activeIndex ?? 0; speed[fighter] = (speed[fighter] ?? 0) + amount; } },
  };
}
