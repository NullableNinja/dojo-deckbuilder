// Certified Reader: the chapters read to the end on this device (stored under PERSONAL_STORAGE_KEYS.rulesCertified).
import { useState } from "react";
import { PERSONAL_STORAGE_KEYS, readStoredList, writeStoredList } from "../career/personal-record";
import { RULE_CHAPTERS } from "./rule-chapters";

function readCertified() {
  const known = new Set(RULE_CHAPTERS.map((chapter) => chapter.id));
  return new Set(readStoredList(PERSONAL_STORAGE_KEYS.rulesCertified).filter((id) => known.has(id)));
}

export function useCertifiedChapters() {
  const [certified, setCertified] = useState<Set<string>>(readCertified);
  const save = (next: Set<string>) => writeStoredList(PERSONAL_STORAGE_KEYS.rulesCertified, next);
  const certify = (chapterId: string) => setCertified((current) => {
    if (current.has(chapterId)) return current;
    const next = new Set(current).add(chapterId);
    save(next);
    return next;
  });
  const reset = () => { const next = new Set<string>(); save(next); setCertified(next); };
  return { certified, certify, reset };
}
