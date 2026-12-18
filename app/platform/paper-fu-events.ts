// The app-wide toast event: its name and the detail a page sends to show a paper toast.
export const PAPER_FU_TOAST_EVENT = "paper-fu-toast";

export type PaperFuToastDetail = {
  kind?: "note" | "success" | "warning" | "stamp" | "critical";
  eyebrow?: string;
  title: string;
  message?: string;
  duration?: number;
  variant?: number;
  /** Waiting news (app/shell/shell-busy.ts toastWaits): told on a quiet Home, never pushed out unread. */
  cosmetic?: boolean;
};
