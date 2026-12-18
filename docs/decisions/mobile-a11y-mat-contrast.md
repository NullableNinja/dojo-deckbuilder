# Decisions: mobile/a11y-mat-contrast

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-14 | The phone mat's HP numbers sit on a paper chip (`--pf-surface-raised`), not a halo | Right-aligned, they cross the green fill at high HP and the dark track at low HP. Ink on the night green was 2.2:1 and the halo reached only 4.4:1; on the chip it is well above 4.5:1 in both themes (Accessibility lane, WCAG 1.4.3). |
| Mobile-15 | The Proceed button's damage preview is no longer faded | At .92 opacity the 12px preview fell to 4.4:1 on ember in the light theme (4.9:1 without it). |
