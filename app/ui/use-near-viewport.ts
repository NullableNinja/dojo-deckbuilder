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
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setNear(true);
    }, { root: scrollRoot(target), rootMargin: margin });
    observer.observe(target);
    return () => observer.disconnect();
  }, [margin, ready]);
  return [ref, ready] as const;
}
