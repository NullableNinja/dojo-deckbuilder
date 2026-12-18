# Clean code lane: decisions (PR 3)

Rows to fold into docs/owner-decisions.md at the end of the push.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Clean code lane, PR 3: six long components split (functions over 60 lines 90 -> 84) | KataMat, CardCatalogPage, WhileYouWereOut, PlayPhone, RulesStep and CardInspectorContent each pass the 60-line limit. Each gives a named block its own component or hook (KataBriefing / KataResultCard, matchingCards / sortCards / CatalogToolbar, useReportReplay, FighterAbility / RecentFighters, TableRulesPanel, InspectorCardStage / useCopyCatalogId) with its JSX copied verbatim, so the rendered page is unchanged. State stays where it lived (PlayPhone keeps powerOpen) so no behaviour moves. The inspector parts go to their own module to keep card-inspector.tsx under 500 lines; only the inspector imports it, so it stays in the lazy chunk. The clipboard fallback catch stays: it is a real recovery (select the ID for a manual copy), not a swallowed error. | Claude (clean-code lane) | Done |
