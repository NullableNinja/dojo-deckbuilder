// Which way a route change moves (mobile app-feel #4): pure, so it is tested without a browser. The motion itself is
// app/shell/route-motion.ts.
import { backRoute, isTabRoot } from "./site-navigation.ts";
import type { SiteRoute } from "./routing.ts";

export type RouteMove = "push" | "pop" | "none";

/** The pages from `route` up to its Thumb Tab's root, nearest first (the chain the header's back arrow climbs). */
function ancestry(route: SiteRoute): string[] {
  const pages = [route.page as string];
  let current = route;
  for (let step = 0; step < 8 && !isTabRoot(current); step += 1) {
    current = backRoute(current);
    pages.push(current.page);
  }
  return pages;
}

/**
 * Push into a page under the current one, pop up to one above it, nothing between Thumb Tabs or within a page. The
 * browser's Back follows the same map: back up to a parent pops. (A popstate flag can't tell Back apart: every hash
 * change fires popstate.)
 */
export function routeMove(from: SiteRoute, to: SiteRoute): RouteMove {
  if (from.page === to.page) return "none";
  if (ancestry(to).includes(from.page)) return "push";
  if (ancestry(from).includes(to.page)) return "pop";
  return "none";
}
