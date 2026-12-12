// The shell's line icons (bar, rail, top bar, Desk). Decorative: every control that shows one also has a text name.
type ShellIconName = "home" | "story" | "play" | "cards" | "desk" | "learn" | "search" | "back" | "close";

const PATHS: Record<ShellIconName, string> = {
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4Z",
  story: "M3 5c3-1 6-1 9 1 3-2 6-2 9-1v14c-3-1-6-1-9 1-3-2-6-2-9-1ZM12 6v14",
  play: "M7 4v16l13-8Z",
  cards: "M4 6h12v15H4ZM8 3h12v14",
  desk: "M3 3h7.5v7.5H3ZM13.5 3H21v7.5h-7.5ZM3 13.5h7.5V21H3ZM13.5 13.5H21V21h-7.5Z",
  learn: "M3 8l9-4 9 4-9 4ZM7 10v5c3 2 7 2 10 0v-5M21 8v6",
  search: "M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0ZM15.5 15.5 21 21",
  back: "M15 5 8 12l7 7",
  close: "M6 6l12 12M18 6 6 18",
};

export function ShellIcon({ name, size = 22 }: { name: ShellIconName; size?: number }) {
  const filled = name === "play";
  return <svg className="shell-icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false"
    fill={filled ? "currentColor" : "none"} stroke={filled ? "none" : "currentColor"} strokeWidth={name === "search" || name === "back" || name === "close" ? 2.5 : 2} strokeLinecap="round" strokeLinejoin="round">
    <path d={PATHS[name]} />
  </svg>;
}
