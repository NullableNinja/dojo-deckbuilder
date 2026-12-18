# Decisions: mobile/notice-queue

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-8 | Cosmetic news ("New card faces") is told only on a quiet Home | It covered the head of the Ladder, Forge, Story and the Manual on a veteran's first visit (ChatGPT U1). News that can wait belongs on the dashboard, not over a page the player opened for something else. Results and warnings still show where they happen. Settings → Card style keeps the way back, so the toast is never the only route. |
| Mobile-9 | A new "intro" shell hold: first-visit cards, the Ladder's Floor 1 briefing and Orientation Day hold cosmetic news until answered | One signal any future introduction can raise (app/shell/shell-busy.ts). It is an activity, not an overlay, so ordinary toasts are unaffected. |
| Mobile-10 | A waiting cosmetic notice is exempt from the four-toast cap | It is told once (its flag is spent when queued) and may wait a whole match; newer results must not push it out unseen. |
