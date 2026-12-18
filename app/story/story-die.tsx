// Story's paper die, shared with the Corporate Ladder's corridor (app/ladder/ladder-corridor.tsx). Presentation only: the
// face shown is whatever the caller's engine rolled. `image` is the die's painted art (optional; the paper die without
// it). Decorative: the control around the die carries the words.
import "./story-die.css";

export function PaperDie({ value, label = null, image, piece, tumbling = false, small = false, idle = false }: {
  value: number | null; label?: string | null; image?: string; piece?: string; tumbling?: boolean; small?: boolean; idle?: boolean;
}) {
  const classes = ["saga-die", tumbling && "is-tumbling", value === null && !idle && "is-wheel", image && "is-painted", small && "is-small", idle && "is-idle"].filter(Boolean).join(" ");
  return <span className={classes} aria-hidden="true">
    {image && <img src={image} data-board-piece={piece} alt="" width={320} height={320} />}
    {idle ? <i>⚂</i> : tumbling ? <i>?</i> : value !== null ? <i>{value}</i> : <small>{label ?? "Wheel"}</small>}
  </span>;
}
