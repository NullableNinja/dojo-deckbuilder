function checkIds(edits, ids, description) {
  const known = new Set(ids);
  const unknown = Object.keys(edits ?? {}).find((id) => !known.has(id));
  if (unknown !== undefined) throw new Error(`Story copy names unknown ${description}: ${unknown}`);
}

export function chapterWithCopy(chapter, copy) {
  if (!copy) return chapter;
  const { title, objectiveLabel, noticeboard, titleCard, tornPage, lapLabels, worldChanges, addedWorldChanges } = copy;
  if (tornPage && tornPage.id !== chapter.tornPage?.id) throw new Error(`Story copy names unknown Torn Page: ${tornPage.id}`);
  checkIds(lapLabels, (chapter.mutations ?? []).map((mutation) => String(mutation.onLap)), `lap in ${chapter.id}`);
  checkIds(worldChanges, (chapter.worldChanges ?? []).map((change) => change.id), `World Change in ${chapter.id}`);
  const changed = (chapter.worldChanges ?? []).map((change) => worldChanges?.[change.id]
    ? { ...change, bulletin: { ...change.bulletin, ...worldChanges[change.id] } }
    : change);
  return {
    ...chapter,
    title: title ?? chapter.title,
    objective: objectiveLabel === undefined ? chapter.objective : { ...chapter.objective, label: objectiveLabel },
    noticeboard: noticeboard ?? chapter.noticeboard,
    titleCard: titleCard ?? chapter.titleCard,
    tornPage: tornPage ?? chapter.tornPage,
    mutations: (chapter.mutations ?? []).map((mutation) => lapLabels?.[mutation.onLap] === undefined
      ? mutation : { ...mutation, label: lapLabels[mutation.onLap] }),
    worldChanges: [...changed, ...(addedWorldChanges ?? [])],
  };
}

export function scriptWithCopy(script, edits) {
  if (!edits) return script;
  checkIds(edits, Object.keys(script.scenes), "scene");
  const scenes = Object.fromEntries(Object.entries(script.scenes).map(([id, scene]) => {
    const copy = edits[id];
    if (!copy) return [id, scene];
    const { lines = {}, before = [], after = [] } = copy;
    checkIds(lines, scene.beats.filter((beat) => typeof beat.text === "string").map((beat) => beat.id), `beat in ${id}`);
    const beats = scene.beats.map((beat) => lines[beat.id] === undefined ? beat : { ...beat, text: lines[beat.id] });
    return [id, { ...scene, beats: [...before, ...beats, ...after] }];
  }));
  return { ...script, scenes };
}

export function boardWithCopy(board, copy) {
  const { boardLabels, wingLabels } = copy ?? {};
  if (!boardLabels && !wingLabels) return board;
  checkIds(boardLabels, board.tiles.map((tile) => tile.id), `tile in ${board.id}`);
  checkIds(wingLabels, Object.keys(board.wings ?? {}), `wing in ${board.id}`);
  const tiles = board.tiles.map((tile) => boardLabels?.[tile.id] === undefined ? tile : { ...tile, label: boardLabels[tile.id] });
  const wings = Object.fromEntries(Object.entries(board.wings ?? {}).map(([id, wing]) => [
    id, wingLabels?.[id] === undefined ? wing : { ...wing, label: wingLabels[id] },
  ]));
  return { ...board, tiles, wings };
}
