# PakKom Academy V2.0.0 — release candidate

Automated acceptance: 22 JavaScript regression checks passed (run 49027350597); 10 Firestore emulator checks passed (run 49028024404, rules commit 1e08fb1dbdcff3bc2da8617ca2400169ba1501cf).

Production acceptance pending: back up deployed rules, publish the tested rules from the pinned commit, verify administrator and student login, complete a test course including remedial, issue and download a certificate, check mobile and desktop layout. Use synthetic accounts. Roll back rules to the saved production copy if normal learning fails.

Firebase Spark and GitHub Pages remain unchanged. Client-side grading is formative only. No new paid services. Do not label this release stable until production acceptance is confirmed.

## Final automated acceptance
Candidate source commit `4af0351bf9a0efb5ef508ad7e7fae90c9e6b4272`: LMS regression run 49028380731 completed successfully. All 22 core checks and 10 previously verified emulator checks passed. Production rules publication and browser acceptance remain unconfirmed. Release status: V2.0.0 RC, not stable.
