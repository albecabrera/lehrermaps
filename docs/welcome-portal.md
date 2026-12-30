# Welcome courtyard

`LoginWelcome.jsx` and its scoped stylesheet replace the old earthquake and floating labels. The existing CSS animation system is retained; there are no new dependencies. The original `school-courtyard.webp` is unchanged.

## Behavior

The four-second sequence runs once per tab session, then remains on a usable final composition. Entry is available immediately; skip settles the composition, replay is voluntary. Reduced motion renders the final composition without camera or character movement. Storage failures fall back to process memory. Desktop uses a split composition, tablet moves the greeting above the scene, and mobile places controls before the photo with a three-column subject grid. Short displays scroll rather than clip content.

The old welcome hardcoded a name. The component now accepts `displayName` and otherwise reads name claims from the existing token for display only. The currently issued teacher token has no name claim, so the truthful fallback is “Hallo! Willkommen.” Authentication and navigation remain unchanged; token decoding does not authorize access.

## Assets and attribution

- School photograph: existing repository asset `client/src/assets/school-courtyard.webp`; preserved, not regenerated.
- Robot, runner, and subject emblems: original articulated SVG artwork in the component. No external artwork or fonts.
- Python: unchanged official SVG from https://s3.dualstack.us-east-2.amazonaws.com/pythondotorg-assets/media/files/python-logo-only.svg, linked by https://www.python.org/community/logos/. Python and its logo are trademarks of the Python Software Foundation. Nominative educational identification, not endorsement; original proportions and colors preserved. Policy: https://www.python.org/psf/trademarks/.
- Java: uses the existing `httpdocs/assets/Java.png` icon supplied for the welcome portal.

## Validation and rollback

Run `node scripts/lehrermaps-welcome-e2e.mjs`. The test starts a loopback-only Vite development transform server and isolated browser pages, never a production build, deployment, real login, or production data request. Screenshots and a real-time recording are written to `/tmp/lehrermaps-welcome-preview/`.

Rollback boundary: revert the welcome component, its stylesheet, removed legacy welcome styles, the isolated welcome test, this document, and the new Python asset together. No authentication, route, server, or database changes are involved.

## 3D objects

The logo, theme switch and three subject cards carry Blender models from `design/blender/portal.py` (the reflection board uses `koffer_muellkorb.py`). To change them, run the script with `--render` and copy the GLB and WebP files from `design/blender/out/` to `client/src/assets/portal3d/`.

- `lib/modelStage.js` draws every `[data-model]` placeholder of an area on one click-through WebGL canvas, `lib/portalStage.js` configures it for the portal; `lib/portalMotion.js` holds the movements and `lib/pointerTilt.js` the card tilt.
- three.js is loaded at runtime from `/maestro/assets/three.js`. Without that file, without WebGL, with reduced motion or with data saver, the rendered still images remain. The Vite dev server does not serve `/maestro`, so it always shows the stills.
- The app sections (Schule, Mathematik, Informatik, Spanisch, Sport) use the same stage through `components/SectionIcons.jsx`, with models from `design/blender/icons.py` in `client/src/assets/icons3d/`. three.js is loaded there on first hover, focus or press, and nothing is drawn at rest.
- Touch devices draw only while something moves; pointer devices keep a 30 fps idle float.
