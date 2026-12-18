# Mobile W1-15: page titles fit on a 360 phone

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-56 | Below 430px the Field Agent badge is its photo (38px, button 48px) with a brass "L30" tab on the photo's corner. The "Saved here" word is hidden there; the level and save state stay in the badge's accessible name and in the ID card it opens. The photo's frame still flags an account that needs attention (dashed when signed out, ember when sync needs a look). | The badge's text column (about 120px) cut every page title at 360: "Personnel Fi…", "Kata Pro…", "Card Libr…". The photo alone gives the title about 70px back, and every title now reads whole at 360. |
| Mobile-57 | The level tab is `--pf-blue-deep` on `--pf-brass`: 5.5:1 in light, 9.4:1 in dark. | The same pairing as the starter tabs; `--pf-ink` on brass went light-on-gold in dark. |
| Mobile-58 | Below 380px a shell title may wrap to two lines at 17px (`line-clamp: 2`) rather than end in an ellipsis. | A safety net for titles longer than today's: none needs it at 360 now. |
| Mobile-59 | Not done: the brief's "the second line becomes the ticket count while the build is local-only". | W1-26 put the waiting-ticket count on the CARDS tab, and below 430px the badge has no second line. Showing it twice would be noise. |
