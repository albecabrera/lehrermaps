# Add Klausurplan documents without replacing the published design

Open **Klausurplan → Klausurpläne hinzufügen**, choose one or more files, and wait for the success message. Files may be up to 300 MB each. The four existing quarter cards and school calendar remain; other uploaded documents appear as additional cards, including duplicates of quarter filenames. Upload errors are shown without removing successful uploads. Reload the page to see stored documents again.

## Rename, delete and preview

On every available document card:

- **Umbenennen** edits the filename without changing its extension. Choose **Speichern**, **Abbrechen**, or Escape. Errors leave the original filename intact.
- **Löschen** asks for confirmation before deleting the document. Cancelling or a failed request keeps the card.
- **Öffnen** displays an in-app preview. PDF, DOCX, PNG and JPEG use the existing bounded local renderer; unsupported or invalid content offers a download instead. DOCX uses a simplified text/table view, not Word layout. Close with **Schließen** or Escape.

The existing quarter slots, card styling and school calendar remain. Renaming a canonical quarter filename makes it an additional document; its original quarter slot becomes unavailable unless another matching document exists. Actions wrap below the filename on narrow cards.

## Design-preserving build

The root website currently uses the design from `fe3d9abffe02e8acbb5a89cf427f5bb8958616a3`, not the newer workspace in the normal client source tree. Publishing the ordinary current build would also change unrelated interface behavior.

```sh
bash scripts/build-klausurplan-upload.sh
```

This command reconstructs that pinned source in an OS temporary directory, applies `client/overlays/klausurplan-upload.patch` followed by `client/overlays/klausurplan-document-actions.patch`, copies the existing safe-preview component/helper/styles, and builds it with the installed client dependencies. It prints the resulting `client/dist` path. It neither publishes files nor accesses the database or restarts processes. No additional arguments are accepted. Keep the source commit available in Git.

## Isolated verification

```sh
KLAUSURPLAN_TEST_ROOT=/absolute/path/to/isolated/client \
  node scripts/klausurplan-upload-overlay.test.mjs
```

The browser test mocks all API requests and checks upload regressions; directly visible document actions; rename cancellation, extension preservation, errors, retry and reload; delete cancellation, errors, retry and reload; rendered DOCX/PDF previews and closing; and responsive original cards/calendar and action layout at 390, 768 and 1440 pixels in light and dark themes. To record the original design, run against the unmodified baseline with `--baseline` and `KLAUSURPLAN_DESIGN_REPORT=/tmp/design.json`; supply the same report to the candidate run for style/width comparison. This does not prove production database persistence or production authentication.

## Publication and rollback boundary

Copy verified, newly named assets first and replace only the root `index.html` last, atomically. Never delete older assets or run `scripts/deploy-static.sh` for this change: that script also restarts backend processes. Preserve unrelated files, database contents, service-worker files and the paused build watcher. Back up the root entrypoint before publication; restoring that exact backup selects the previous design and assets again. The normal source tree and `client/dist` intentionally remain unchanged by this targeted publication.
