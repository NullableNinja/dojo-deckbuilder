# Decisions: screens/w1-13-learn-path (design study W1-13)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-44 | The Learn hub's syllabus cards become one vertical training path (app/learn/learn-path.tsx): Orientation Day, the four exams, then Certified Recruit, each with its examiner's portrait (Orientation shows the Dummy's) and one state: passed = brass "Certified" stamp; open = its own button in place; sealed = dashed rail, lock, muted text. A "N of 5" meter counts Orientation and the exams; the certificate is the finish line. | LEARN-1: Learn read like a syllabus, about 2.4 phone screens of six equal text cards. |
| SN-45 | Only the path's next step (the first open one) is the ember primary, with the ember ring and "Next"; other open steps (the Dummy's exam before Orientation is done) get a ghost button and an ink ring. | Two ember buttons on a new player's first Learn screen. |
| SN-46 | "Take the exam" on the path launches the same fight as the case file: the launch and the exam fighter (last picked this visit, else the sturdiest owned) move to app/learn/exam-launch.ts, shared by both pages. "Read the case file" opens #fundamentals (decision 228). | One fight, one code path; the case file stays the exam's home. |
| SN-47 | The separate "Your next lesson" card shows only to resume a fight left on the mat; otherwise the path is the next lesson, so Orientation is listed once. | Orientation was listed twice. |
