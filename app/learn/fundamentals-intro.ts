// The Fundamentals page's intro line (P2-10; the copy half of P2-04): when an exam pays Merit (the payroll's minimum
// rounds, from content/packs.json) and whether the Kata Problems it links are open yet. Pure, so the words are tested.

export function fundamentalsIntro({ rounds, kataLevel, kataOpen }: { rounds: number; kataLevel: number | null; kataOpen: boolean }) {
  const exams = `Exams earn Merit when the bout goes ${rounds} rounds or more.`;
  const kata = kataOpen || kataLevel === null ? "Kata Problems are optional practice." : `Kata Problems open at Clearance Level ${kataLevel}.`;
  return `${exams} ${kata}`;
}
