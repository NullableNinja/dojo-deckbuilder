// The page guard: a fault while a page renders (a damaged save, a request this build does not understand) replaces
// that page with a notice instead of unmounting the whole app. Only the class lives in Home's shell; the notice is its
// own chunk (app/shell/page-trouble.tsx), loaded only when a page has failed. The shell keys the page stage by route, so the
// next page starts with a fresh guard.
import { Component, Suspense, type ReactNode } from "react";
import { lazyWithRetry } from "./lazy-with-retry";

const PageTrouble = lazyWithRetry(() => import("./page-trouble"));

/** `onFault`: what the page leaves behind that would fail it again on a reload (#play's pending launch request). */
export class PageGuard extends Component<{ children: ReactNode; onFault?: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFault?.(); }
  render() { return this.state.failed ? <Suspense fallback={null}><PageTrouble /></Suspense> : this.props.children; }
}
