# Presentify-inspired presentation tools

Open **Tools → Presentify** or **Präsentieren** in the app header, or the floating pen button at the bottom right. Annotations cover the authenticated workspace, including previews, portal dialogs and app-owned fullscreen views. They never change lesson documents and are discarded at logout/reload. This is a browser implementation, not the native macOS application.

Presentify starts immediately in an authenticated LehrerMaps session: no additional password, external Presentify account or native application is required. **Tools → LehrerMaps-Konto → LehrerMaps-Passwort ändern** is a separate account action, not a prerequisite for drawing. Browser tab-sharing permission is still required for capture-based zoom and screenshots.

## Quick path

1. Choose a drawing tool and favorite color. Use Shift for straight lines/squares/circles and Alt for translucent shape fills.
2. Hold Command or choose Selection to select and move ink; drag an empty area for multiple selection. Backspace deletes the selection, or clears the current board if nothing is selected.
3. Toggle **Interagieren** or hold Space to use the app underneath. Escape closes text entry, then dialogs, then the lens, then the presentation. Whiteboard and screen retain separate session histories for each app area, folder and open document. Settings and shortcut assignments are stored locally.
4. Enable the lens or export PNG. The browser asks to share **this LehrerMaps tab only**. Whiteboard PNG needs no sharing permission.

## Drawing studio

Freihand, highlighter, arrow, line, rectangle, circle, text, selection and eraser are available in the draggable, collapsible glass toolbar. Configure opacity, line width and shape fills directly; settings include five favorite colors, cursor appearance, spotlight dimming and light/dark gridded whiteboards. Erasing is undoable; history is limited to 50 states. Drawings are session-only structured objects with creation-viewport geometry, projected on resize and adjusted for their content container's scrolling. Navigation never transfers ink onto another document.

## Original shortcuts

Defaults follow [Presentify's published shortcut reference](https://presentifyapp.com/presentify-keyboard-shortcuts). Ctrl+A draws; Ctrl+Alt+A hides controls; Ctrl+S and Command+S remain reserved for app saving; Ctrl+Alt+H highlights the cursor (old conflicting Ctrl/Cmd+S cursor assignments are migrated without overriding custom bindings); Ctrl+L enables spotlight; **Ctrl+Z is zoom, not undo**. Command+Z undoes and Shift+Command+Z redoes. Command+S remains reserved for the existing app rail action. Shortcut **6** selects Random Colors: every new annotation snapshots a fresh pair of random gradient endpoints, which remain stable through redraw and undo/redo. The separate gradient control uses the current favorite colors. German character-producing Shift/AltGraph combinations for `/`, `=`, `[` and `]` are normalized without losing deliberate custom chords. The in-app help lists all tools, colors, weights and cursor shortcuts. Settings allow recording, removing (Backspace), resetting or canceling (Escape) assignments.

Editable fields keep normal keyboard behavior. Browser/system shortcuts, Fn, native PDF viewers and foreign iframes may not forward keyboard events. All operations have visible controls; hold Space or use Interagieren when Fn is unavailable. Existing app shortcuts remain available whenever the presentation layer does not consume an action.

## Capture and browser limits

| Capability | Behavior |
| --- | --- |
| Live lens | Requires `getDisplayMedia`, successful self-only Element Capture (`RestrictionTarget` + `restrictTo`) and current frames. The captured opaque app subtree includes dialog portals but excludes the presentation overlay, preventing recursive feedback. |
| Snapshot lens | When Element Capture is missing but current-tab Capture Handle identity is verifiable, overlays are hidden while a clean frame is sampled, restored in `finally`, and the one-shot stream is stopped. Clearly labeled **STANDBILD**; refresh requires another explicit grant. |
| Unverifiable/wrong source | Stop every track before consuming video frames. Capture-only functions remain unavailable; drawing and highlighting still work. |
| PNG | Clean app frame plus current ink, cursor, spotlight and lens, excluding the toolbar. Whiteboard exports the selected light/dark background, optional grid and ink without capture. Files stay local. |
| Native media fullscreen/protected content | Browser-owned video fullscreen is outside the workspace shell. DRM/protected content can appear blank. Use app-owned fullscreen where available. |

No audio, recording, server upload or persistent capture permission is used. Captures stop at logout, unmount, page/view change, cancellation, source change or stream end. Source verification uses an ephemeral same-origin Capture Handle nonce, or successful self-only restriction. The detached video never renders unrestricted frames into the page. Existing APIs remain unchanged.

The current authentication API has a single teacher role and no user identifier. Local settings use the `teacher` scope fallback; if the JWT provides an id/userId/sub/username, that stable identity is used instead. No token is stored in the settings key.

## Verification and rollback

- Node: `node --test client/src/lib/__tests__/presentify.test.js client/src/lib/__tests__/presentifyCapture.test.js client/src/lib/__tests__/randomizerFullscreen.test.js client/src/lib/__tests__/workspaceSurface.test.js`
- Build: `npm run build --prefix client`
- Browser: start local Vite, then `LEHRERMAPS_URL=http://localhost:5173 node scripts/lehrermaps-presentify-e2e.mjs`. Uses mocked API responses and a synthetic teacher token; no production records are read or changed. Optional `CHROME_PATH` selects an installed browser.
- Manual browser acceptance: current-tab grant, wrong-tab refusal, real live lens over animation/preview/dialog, native app fullscreen, stream-ended behavior and snapshot refresh on a browser without Element Capture. Headless fixtures do not prove native capture support.

Rollback is one feature boundary: remove the presentation provider/overlay, restore native portal imports and fullscreen helpers/selectors at their original call sites, remove the Tools entry and feature tests/docs. No schema migration, server change or saved-document change requires reversal. Do not revert unrelated changes.

## Screenshot-aligned studio

The toolbar groups drawing tools, five favorite colors/random colors/highlighter/weight, and presentation actions into three horizontal rows; narrow screens wrap them without horizontal scrolling. Shortcut badges reflect the current settings. Additional opacity, fill and gradient controls remain in Settings. The footer exposes **Ansicht im Vollbild** (actual workspace fullscreen, independent of the magnifier) and **Zeichnungen als PNG**. Fullscreen remains subject to browser support; rejected requests show a notice. Existing saved favorite colors are preserved.
