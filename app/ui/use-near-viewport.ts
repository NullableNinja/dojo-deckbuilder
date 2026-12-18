// A hook that reports when an element comes near the viewport, so optional content loads only as it is about to be
// seen.
import { useEffect, useRef, useState } from "react";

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
    }, { rootMargin: margin });
    observer.observe(target);
    return () => observer.disconnect();
  }, [margin, ready]);
  return [ref, ready] as const;
}
