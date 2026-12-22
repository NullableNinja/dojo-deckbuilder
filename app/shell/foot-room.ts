// A page that already fits the phone's screen never scrolls just to show its own foot margin (mobile app-feel). The
// paper sheet (.page-shell) keeps 68px of margin under it on phones; when that margin is the only thing past the
// window, the sheet is marked `data-fits` and the margin is dropped (app/shell/mobile-pages.css). The frame's own foot
// room for the thumb bar and PLAY is untouched, so the sheet still ends clear of the bar.
import { useEffect, type RefObject } from "react";

/** True when the page overflows the window by no more than the sheet's foot margin (measured with it in place). */
export function onlyFootMarginOverflows(overflow: number, footMargin: number, marked: boolean): boolean {
  // The same 2px slack both ways (sub-pixel rounding), or a page sitting exactly on the line would flip every frame.
  return marked ? overflow <= 2 : overflow <= footMargin + 2;
}

export function useFootRoomTrim(stage: RefObject<HTMLElement | null>, routeKey: unknown) {
  useEffect(() => {
    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const sheet = stage.current?.querySelector<HTMLElement>(".page-shell");
        if (!sheet) return;
        const root = document.scrollingElement ?? document.documentElement;
        const marked = sheet.dataset.fits !== undefined;
        const fits = onlyFootMarginOverflows(root.scrollHeight - window.innerHeight, parseFloat(getComputedStyle(sheet).marginBottom) || 0, marked);
        if (fits && !marked) sheet.dataset.fits = "";
        else if (!fits && marked) delete sheet.dataset.fits;
      });
    };
    check();
    // A lazy page can mount inside a sheet held at its min-height, so nothing resizes: look again as it settles.
    const later = [150, 500, 1200].map((delay) => window.setTimeout(check, delay));
    // The page mounts late (lazy routes) and grows as its pictures load: watch the stage as well as the document.
    const observer = new ResizeObserver(check);
    observer.observe(document.body);
    if (stage.current) observer.observe(stage.current);
    window.addEventListener("resize", check);
    return () => { cancelAnimationFrame(frame); later.forEach(clearTimeout); observer.disconnect(); window.removeEventListener("resize", check); };
  }, [stage, routeKey]);
}
