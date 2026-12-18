# Mobile: exam lesson line

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-43 | The event context strip's facts (Lesson, Goal…) wrap at every width; the phone-only `nowrap` + fade mask is gone. | The Fundamentals exam lesson was cut mid-word at 390px. Wrapping costs one 14px line at 360–390 and nothing at 412+; a "Lesson" chip would hide the one sentence the exam is about behind a tap. |
| Mobile-44 | Fact labels go from 9px to 12px. | Owner floor for readable type on a phone; the label still fits beside its value. |
