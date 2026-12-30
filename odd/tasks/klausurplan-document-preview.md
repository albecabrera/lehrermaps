# Klausurplan document opening
Unify pencil-editor actions and provide safe previews for uploaded documents.
Preserve existing navigation, unrelated changes, stored files and server download-only provenance.

## Specs
S1: "wenn ich auf editieren (auf dem Pencil) gehe, steht mir nicht die Möglichkeit zur Verfügung, das Dokument zu öffnen. Implementiere dies"
S2: "Bei den anderen existierenden Dokumente steht momentan die Optionen Speichern, Öffnen oder Löschen. Bei dem neuen Dokument steht aber nur Speichern und Herunterladen. Ändere dies, es sollte für alle Dokumente dasselbe gelten. Speichern, Öffnen und Löschen. Die Mögichkeit die Dokumente in der Vorschau zu sehen ist auch super. Implementiere dies"

## Tasks
T1 | S1-S2 | bounded writer at context backstop | done | Missing Öffnen reproduced RED; consistent actions and safe PDF/raster/DOCX text/table preview implemented. Helper 4/4, browser and isolated production build PASS. Risk: item 2 (untrusted-file rendering), item 3 (existing shared document interaction). Commit: this work-unit commit.
T2 | S1-S2 | independent verifier then parent spot check | blocked | Verifier mwnuala8-d-xj6f failed runtime unavailable before tests; no retry or independent PASS. Parent helper 4/4; client suite 171/174 (same three baseline launcher failures). Commit: this work-unit commit, unverified independently.
T3 | S1-S2 | parent | done | Partial implementation saved as b693dcc (364 changed lines). Exact committed ASSESS: reviewDue=false under_budget, independentVerifier=true (security escalation). Missing independent proof remains T2 blocker; no push/deployment authorized or performed.

## Log
L1: wenn ich auf editieren (auf dem Pencil) gehe, steht mir nicht die Möglichkeit zur Verfügung, das Dokument zu öffnen. Implementiere dies
L2: Bei den anderen existierenden Dokumente steht momentan die Optionen Speichern, Öffnen oder Löschen. Bei dem neuen Dokument steht aber nur Speichern und Herunterladen. Ändere dies, es sollte für alle Dokumente dasselbe gelten. Speichern, Öffnen und Löschen. Die Mögichkeit die Dokumente in der Vorschau zu sehen ist auch super. Implementiere dies
L3: Read-only explorer reproduced structural cause: KlausurplanWorkspace replaces Öffnen with Herunterladen for dedicated download-only MIME; existing browser script explicitly expects no Öffnen. Prior server security policy must remain intact (attachment/octet-stream/nosniff, no server conversion/promotion). Existing PDF.js and docx-preview dependencies available; validate renderer safety before use. Existing UCS/source/generated changes remain unrelated and must be preserved. Engram provider known unavailable (obsolete binary); local task document is recovery source, no mirror persistence claimed.

L4: Writer mwntx8qx-b-rjsc: browser RED new-upload Öffnen count 0; implementation GREEN with real PDF/DOCX/PNG/JPEG fixtures, existing actions/save/delete/legacy preview and unsupported-file download fallback. New viewer uses PDF.js canvas, typed raster decoding, DOCX plain React text/table (no injected HTML/relationships/external media); server provenance and routes unchanged.
L5: Independent verifier mwnuala8-d-xj6f failed runtime unavailable; result query confirmed no usable output/probes. No retry. Writer security self-review corrected ZIP-metadata-only bound: forged metadata regression RED, streamed actual XML byte cap 2097152 before accumulation/UTF-8 conversion GREEN. Metadata check remains an early hint; crossing decompressor chunk may exist transiently, not a total decoder-memory guarantee.
L6: Final writer helper4/4, browser PASS, temporary Vite build PASS; parent helper4/4 PASS and full client171/174, only pre-existing clickTeachIcons/customAppRail failures. Warnings: stale Browserslist, isolated Tailwind/PDF.js dynamic imports and large production chunks. No new dependencies, server edits, production data, deployment, push or native approval. Independent proof missing; feature is partial, not released.
