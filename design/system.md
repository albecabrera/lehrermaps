# Lehrermaps design system

Source: `client/src/index.css:5–165`. Recorded source tokens, not a new proposed system.

## Tokens
- `--c-bg`: `#eef3f6` — color/surface; source `client/src/index.css`.
- `--c-surface`: `#ffffff` — color/surface; source `client/src/index.css`.
- `--c-surface-2`: `#f4f8fa` — color/surface; source `client/src/index.css`.
- `--c-surface-elevated`: `#ffffff` — color/surface; source `client/src/index.css`.
- `--c-text`: `#13283d` — color/surface; source `client/src/index.css`.
- `--c-text-2`: `#52677b` — color/surface; source `client/src/index.css`.
- `--c-accent`: `#514bb6` — color/surface; source `client/src/index.css`.
- `--c-accent-soft`: `#edeefa` — color/surface; source `client/src/index.css`.
- `--c-border`: `rgba(23, 59, 102, .18)` — color/surface; source `client/src/index.css`.
- `--c-control-border`: `#8796ab` — color/surface; source `client/src/index.css`.
- `--c-focus`: `#49449f` — color/surface; source `client/src/index.css`.
- `--c-danger-bg`: `#fff1f0` — color/surface; source `client/src/index.css`.
- `--c-danger-text`: `#a61b13` — color/surface; source `client/src/index.css`.
- `--c-danger-border`: `#f4bbb5` — color/surface; source `client/src/index.css`.
- `--c-action-bg`: `#312f80` — color/surface; source `client/src/index.css`.
- `--c-action-text`: `#ffffff` — color/surface; source `client/src/index.css`.
- `--radius-md`: `.75rem` — layout/elevation; source `client/src/index.css`.
- `--radius-xl`: `1.5rem` — layout/elevation; source `client/src/index.css`.
- `--shadow-sm`: `0 1px 2px rgba(11,37,69,.07), 0 4px 12px rgba(11,37,69,.04)` — layout/elevation; source `client/src/index.css`.
- `--shadow-lg`: `0 26px 65px rgba(11,37,69,.18)` — layout/elevation; source `client/src/index.css`.
- `--space-4`: `1rem` — layout/elevation; source `client/src/index.css`.
- `--space-6`: `1.5rem` — layout/elevation; source `client/src/index.css`.
- `--touch-target`: `44px` — layout/elevation; source `client/src/index.css`.

## Typography and components
Font: Inter, -apple-system, BlinkMacSystemFont, SF Pro Text, sans-serif (`client/src/index.css:159–165`). Canvas uses the system fallback, without remote fonts.
Cards use surface/elevated tokens, radius-xl, border and shadow-sm. Controls use minimum touch-target (44px), control-border and visible focus. Body/help copy uses text-2, not low-contrast text-3. Dialogs use opaque surfaces. Preserve dark theme overrides from the source; do not encode a second theme palette.
