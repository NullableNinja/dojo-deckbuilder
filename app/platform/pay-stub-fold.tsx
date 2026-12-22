// The Pay stub in the Field Agent card (case study proposal 10): a fold, like "Change your name", so it never opens a
// sheet over the card's own sheet. The fold's lines (and the Field Manual words they read) load only when it opens.
import { Suspense, useState } from "react";
import type { CareerState } from "../career/career";
import { PAY_STUB_WORDS } from "../career/pay-stub.ts";
import { lazyWithRetry } from "../shell/lazy-with-retry";

const PayStubLines = lazyWithRetry(() => import("./pay-stub-panel"));

export function PayStubFold({ career }: { career: CareerState | null }) {
  const [open, setOpen] = useState(false);
  return <details className="agent-card-rename pay-stub" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{PAY_STUB_WORDS.title}</summary>
    <p className="pay-stub-lede">{PAY_STUB_WORDS.lede}</p>
    {open && <Suspense fallback={<p className="pay-stub-lede" role="status">Opening the stub…</p>}><PayStubLines career={career} /></Suspense>}
  </details>;
}
