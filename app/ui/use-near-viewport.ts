// A hook that reports when an element comes near the viewport (or near the edge of the box that scrolls it), so optional
// content loads only as it is about to be seen.
import { useEffect, useRef, useState } from "react";

/**
 * The box that scrolls `element`: its nearest ancestor that scrolls (a phone screen's body, app/ui/pf-screen.tsx), else
 * the viewport (null). The margin only reaches past the box it is measured against, so it must be the one that clips.
 */
function scrollRoot(element: Element): Element | null {
  for (let box = element.parentElement; box && box !== document.body; box = box.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(box).overflowY)) return box;
  }
  return null;
}

/** Load optional content as it approaches view. A direct link can reveal it immediately. */
export function useNearViewport<T extends Element>(margin: string, immediate = false) {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  const ready = immediate || near;
  useEffect(() => {
    if (ready) return;
    const target = ref.current;
    if (typeof IntersectionObserver === "undefined" || !target) {
      setNear(true);
      return;
    }
    // The box that scrolls the element can change with the window: a phone turned on its side stops being a fixed screen
    // (app/ui/pf-screen.tsx), and a box that no longer scrolls would never report the element near. So the observer is
    // rebuilt whenever a resize changes which box that is.
    let root = scrollRoot(target);
    const watch = () => {
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setNear(true);
      }, { root, rootMargin: margin });
      observer.observe(target);
      return observer;
    };
    let observer = watch();
    let frame = 0;
    const rewatch = () => {
      const next = scrollRoot(target);
      if (next === root) return;
      observer.disconnect();
      root = next;
      observer = watch();
    };
    // Checked two frames after the resize: the new media rules, and so which box scrolls, settle after the event.
    const onResize = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { frame = requestAnimationFrame(rewatch); }); };
    window.addEventListener("resize", onResize);
    return () => { window.removeEventListener("resize", onResize); cancelAnimationFrame(frame); observer.disconnect(); };
  }, [margin, ready]);
  return [ref, ready] as const;
}
