# RC4 Security audit

Reviewed repository firestore.rules and RC3 regression run 48989304150 (success, 22 cases). Deployed rules have not been independently verified.

## Existing controls
- Verified Google sign-in and administrator email restriction.
- Active student account link, course eligibility and enrollment checks.
- Own submission, progress and enrollment access; administrator-only roster and certificate registry updates.
- Submission revision, attempt bounds, score range and best-score consistency checks.

## Remaining trust boundaries
- Published answer keys are readable by enrolled students for client-side scoring. Scores are not independently recomputed by rules; use formative learning only.
- Progress writes do not independently prove video playback or prerequisite completion.
- History creation compares with getAfter parent but does not require a parent change; duplicate history records may be created.
- Certificate issuance rechecks completion client-side but is not atomic across all records.

## Acceptance required
Use isolated test accounts and test course. Verify cross-student reads/writes denied, inactive account denied, draft course denied, enrollment ownership, attempt limits, certificate registry writes denied for students, and normal learning flow. Compare deployed rules with repository before declaring stable. Do not use real student records for destructive tests.

No rules changes or paid services introduced by this audit. Live Firebase access is not available through the current connector set.
