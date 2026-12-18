import { asObject } from "../platform/save-record.ts";

/** The minimum state needed to replay a saved chapter. */
export function savedStoryRun(value: unknown) {
  const run = asObject(value);
  return run && typeof run.arcId === "string" && typeof run.chapterId === "string"
    && Number.isInteger(run.seed) && Array.isArray(run.actions) ? run : null;
}
