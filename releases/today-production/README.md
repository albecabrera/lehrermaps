# Production task panel · b749834

This patch targets the live frontend snapshot based on 2dace33, not the older main dashboard. Do not deploy main over that snapshot.
Apply tasks.patch with git apply --check followed by git apply in a matching checkout. Copy today-check.cjs into client/ and publish.sh into scripts/. Commit the sources before running the release.
Run bash scripts/publish.sh CURRENT_INDEX_SHA256 from the isolated release checkout. Set LM_USER, LM_HOST, LM_KEY (absolute path), LM_FINGERPRINT (verified ED25519 SHA256) in the local environment. Requires Chrome, Playwright, Vite, SSH agent, ripgrep, and macOS tar. The script tests and builds the client, stages assets without deleting older ones, saves the old HTML outside the web root, and verifies the published files. Only use for frontend changes with the same production base; check for server drift first.
