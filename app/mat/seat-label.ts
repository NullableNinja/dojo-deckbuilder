// The small line under a fighter's name on the phone mat's strip (app/mat/phone-mat.tsx). The player's reads just "You"
// (SN-125: a handle or worn title after it read like your fighter's name; the rank is in the Stats sheet). The
// opponent's reads "CPU" for the computer, the kicker when its name is the fighter's, else its name (a friend's name in
// Pass and Play). A Boss's line is its stage, drawn by the strip itself.

export type SeatLabelInput = { side: "player" | "ai"; name: string; title: string; kicker?: string };

export function phoneSeatLabel({ side, name, title, kicker }: SeatLabelInput): string {
  // Your seat is just "You" (SN-125, the lead's call): a handle or worn title after it read like your fighter's name.
  if (side === "player") return "You";
  if (name === "Computer") return "CPU";
  return name === title ? kicker ?? "Opponent" : name;
}
