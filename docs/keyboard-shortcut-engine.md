# Shared keyboard bindings

App actions use `client/src/lib/keyboardShortcuts.js`. `Mod` means Cmd or Ctrl; Presentify retains concrete modifiers and its layout-aware character shortcuts. App bindings with Alt plus Cmd/Ctrl use physical alphabet keys so macOS Option-generated characters match the recorder. The known Option-T alias cannot bypass duplicate checks.

App overrides live in `lm_shortcuts_v1:<account>`; Presentify continues using `lm_presentify_v1:<account>`. `saveShortcut` validates before writing and returns a German warning for conflicting actions, fixed navigation or known browser/system reservations. Failure preserves existing stored bindings. OS-custom bindings cannot be enumerated. App keyboard actions leave editable targets alone.

Presentify's existing shortcut recorder uses the shared conflict validator. **Original-Shortcuts wiederherstellen** validates the complete default set before one atomic local write; a conflict leaves all bindings and other settings unchanged. Intentional historical browser-key defaults remain available through this bulk reset. `lm-shortcuts-changed` synchronizes mounted App and Presentify consumers.

Cmd/Ctrl+K belongs to the shortcut catalog, including in Schnellzugriff. Theme handling belongs to the workspace while mounted; the login page retains its original theme shortcut. Structural navigation remains fixed.

Verification: `node --test client/src/lib/__tests__/keyboardShortcuts*.test.js` and `npm run test:presentify`.
