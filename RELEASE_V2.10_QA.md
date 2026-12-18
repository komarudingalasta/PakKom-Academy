# V2.10 Midnight Batik — QA record

Tested source: `1e1595d7e46ffaee10b85a9d295434d17652001b`.
Production baseline: `6c5cd870a621eb84407522ae42fa21daeb3a70d9`.

## Verified
- AI backend run 50397709536: 71 tests passed, zero failed; syntax checks passed.
- LMS regression run 50397709813: success.
- Firestore run 50397709432: emulator acceptance, workbook security, synthetic admin batch authorization and atomic rollback passed.
- Browser run 50397709461: isolated exam shuffle and answer mapping at 390 and 1280 px passed in Chromium. This is not a full UI or real-account test.

## Pending release gates
- Real admin and student login, navigation, course progress and video completion.
- Live Gemini generation using authorized administrator session; no paid model activation.
- Physical Safari/Android responsive UI, certificate PDF download and visual inspection.
- Confirm production deployment and backend version after merge.

## Rollback
Keep the baseline SHA above. If release fails, revert the release changes through a reviewed PR and redeploy the known-good frontend/backend. Do not reset Firestore or change rules. Existing certificates may render with the new frame; registry data remains unchanged. No production merge authorized by this record.
