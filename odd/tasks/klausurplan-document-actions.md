# Klausurplan document actions
Extend the pinned published frontend without replacing its design.
Prepare and verify an isolated candidate; publication is not authorized.

## Specs
S1. "Nun möchte ich, dass in den Klausurdokumente im Bereich \"Klausurplan\", dass ich die Dokumentnamen umbenennen kann, aber auch diese löschen, in der App öffnen, als Vorschau, ohne den Design in Frontend kaputt zu machen."
S2. "Die aktuell veröffentlichte Oberfläche (empfohlen)" — selected frontend basis.

## Tasks
T1 [done] S1-S2 — inline: extend pinned overlay with filename editing, confirmed deletion and in-app preview; add isolated behavioral and design checks and documentation. Commit: 8ac4a64c5f47495bce31a30f3b6fcbe27c6291d0.
T2 [blocked: managed asset sync authorization] S1-S2 — independent verification and due native review of the candidate; record evidence and commit reviewable work units. Commit: pending.

## Log
L1 User request: Nun möchte ich, dass in den Klausurdokumente im Bereich "Klausurplan", dass ich die Dokumentnamen umbenennen kann, aber auch diese löschen, in der App öffnen, als Vorschau, ohne den Design in Frontend kaputt zu machen.
L2 User selected: Die aktuell veröffentlichte Oberfläche (empfohlen).
L3 Exploration: published design is pinned to fe3d9abffe02e8acbb5a89cf427f5bb8958616a3 and reconstructed using scripts/build-klausurplan-upload.sh with client/overlays/klausurplan-upload.patch. Current client source differs. Preserve unrelated untracked assets and .pi files; do not publish or modify live records.
L4 Risk: item 5 (design-preserving build candidate); preview must reuse existing safe rendering. No backend contract or deletion implementation changes planned.
L5 Engram mirror unavailable: configured binary lacks instance-id support; filesystem task document remains authoritative. No memory repair is in scope.
L6 T1 evidence: visible-action RED failed as expected; first preview check failed because isolated fixture omitted the required workspace portal host, corrected in test only. Browser action/upload/preview checks PASS; preview helper suite 4/4 PASS; pinned production build PASS. Separate baseline/candidate comparison PASS at 390/768/1440 in light/dark. Logs: /tmp/gpoOK6aM/gentle-jobs-LI52vP/job-4.log and job-5.log. Candidate: /tmp/gpoOK6aM/lehrermaps-upload-build-Py2CiX/client/dist. Existing warnings: outdated Browserslist, test Tailwind content config, Vite CJS/dynamic import and large bundles. No publication or live-data mutation.
L8 Independent verifier: S1/S2 PASS on actual reconstructed build source, including baseline style comparison, six extra input/modal/fallback probes, and reverse-application check. No material blockers; live DB/auth and pixel identity remain outside proof. Inspection found repository commit hooks rebuild client/dist and automatically deploy/push; these actions are not authorized. Any local task commit must not execute those publication hooks.
L7 Rollback boundary: remove only the new document-actions overlay, its explicit build application/preview-copy lines, and corresponding tests/docs. Keep the original upload overlay and all unrelated files. No rollback performed.
L9 Work-unit slice: 8ac4a64c5f47495bce31a30f3b6fcbe27c6291d0, based on 311038500ca01b398462d3433d59dfd0a82c3652; 229 additions/7 deletions in 5 files. Existing branch contains unrelated earlier work; no whole-branch publication or review authorized. Commit used a command-local empty hooks path to prevent known auto-build/deploy/push effects; persistent hook configuration unchanged.
L10 Native review attempted for exactly that committed slice, excluding unrelated untracked assets. Inspect stopped before START: managed_assets_outdated; provider continuation is `/var/www/vhosts/lehrermaps.albertocabrera.de/.pi/agent/npm/node_modules/gentle-pi/.gentle-ai/v4.6.0/gentle-ai sync --agent pi`. No lineage or review verdict obtained; no consent granted or authority burned. T2 waits for explicit maintenance authorization before changing managed harness assets. Functional and independent verification already passed. Native review is pending, not approved. No publication.
