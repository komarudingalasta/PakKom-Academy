# PakKom Academy V2.0 release candidate

Status: core logic regression passed; production acceptance pending. Current application baseline V1.9.7. Do not declare stable until browser and Firebase checks pass.

## Repeatable checks
Run `node tests/regression.mjs` from repository root (Node 20+). No Firebase credentials required.

## Administrator acceptance
- [ ] Google login, student approval, roster editing
- [ ] Create draft course, add published modules and materials, publication checklist
- [ ] Configure pre/post/module tests and shuffle settings
- [ ] Export and import course JSON, including targeted student course
- [ ] Reorder modules and lessons; verify sequential prerequisites
- [ ] Monitor results, reset remedial, issue and revoke certificate

## Student acceptance
- [ ] Activate NIS, login, verify only own records accessible
- [ ] Join course; pre-test, video, PDF, module test, post-test
- [ ] Shuffle preserves correct scoring and image associations
- [ ] Remedial cycle, best score, history, resume after reload
- [ ] Certificate preview and PDF download after administrator issuance
- [ ] Test mobile portrait, desktop mode, desktop browser

## Constraints
Firebase Spark and GitHub Pages only. No paid services or question bank. Scoring is client-side and not suitable for high-stakes examinations. Backups contain answer keys and must remain private. External PDF/video availability depends on host permissions. No live Firebase acceptance has been performed in this release session.
