// The small line under a fighter's name on the phone mat's strip (app/mat/phone-mat.tsx). The player's reads "You",
// then the agent's name when it is not the fighter's, else the worn title; the opponent's reads "CPU" for the
// computer, the kicker when its name is the fighter's, else its name (a friend's name in Pass and Play). A seat already
// named "You" (Kata Problems) is not named twice. A ranked fighter's rank title is in the player's Stats sheet, not here
// (M1: the line keeps the earned title, the rank gave way). A Boss's line is its stage, drawn by the strip itself.

export type SeatLabelInput = { side: "player" | "ai"; name: string; title: string; kicker?: string };

const isYou = (name: string) => name.trim().toLocaleLowerCase() === "you";

export function phoneSeatLabel({ side, name, title, kicker }: SeatLabelInput): string {
  if (side === "player") {
    const extra = name !== title && !isYou(name) ? name : kicker;
    return ["You", extra].filter(Boolean).join(" · ");
  }
  if (name === "Computer") return "CPU";
  return name === title ? kicker ?? "Opponent" : name;
}
