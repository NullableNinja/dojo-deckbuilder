// Renders the mat's plug-in slots for one area (app/mat/mat-slots.ts). With no slots registered it renders nothing,
// so the mat's DOM, ARIA and focus order stay exactly as they were.
import { Suspense } from "react";
import { slotsIn, type MatSlotArea, type MatSlotProps } from "./mat-slots";
import "./mat-slots.css";

const AREA_LABEL: Record<MatSlotArea, string> = { hud: "Match status", actions: "More actions" };

export function MatSlotStrip({ area, ...props }: MatSlotProps & { area: MatSlotArea }) {
  const slots = slotsIn(area);
  if (!slots.length) return null;
  return <div className={`mat-slots mat-slots--${area} mat-slots--${props.layout}`} role="group" aria-label={AREA_LABEL[area]}>
    {slots.map(({ id, component: Slot }) => <Suspense key={id} fallback={null}><Slot {...props} /></Suspense>)}
  </div>;
}
