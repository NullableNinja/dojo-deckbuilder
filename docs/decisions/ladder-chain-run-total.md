# Ladder chain run total: decisions

| Decision | Reason | Who | Status |
|---|---|---|---|
| Auto-continue's bar shows "+N Merit this run" | The owner-path pass (#8): during a chain, Merit showed only as a small header chip and in the log drawer. The bar is where the eye is. The figure is the same chainTally the Run Report uses, so the two never disagree. Not a live region: each bout's stamp is already announced. | Lead (Dec 22), Claude (ladder/chain-run-total) | Done |
| The header chip steps aside while the bar carries the total | One total on screen at a time. On short portrait phones (440x660 and under) and landscape phones, the bar has no room for the line, so the total stays in the header chip there, as before. | Claude (ladder/chain-run-total) | Done |
| The phone's pane gives up the line's 22px, floor included | The phone split is sized to the pixel. Taking the line from the pane (and lowering its floor from 296 to 274px) keeps the bar clear of the raised PLAY tab on every phone that fit before (806px tall and up). | Claude (ladder/chain-run-total) | Done |
