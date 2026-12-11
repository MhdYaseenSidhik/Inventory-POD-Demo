# Design direction: "Stripe-dense calm"

No Figma file or brand kit was supplied, so the direction was chosen, not matched. Tokens live in `src/styles/tokens.css`; Tailwind maps to them in `tailwind.config.js`. Components never hold a literal colour, size or spacing.

- **Type.** Inter, then system-ui. Scale 12 / 14 / 16 / 20 / 24 / 32. Tabular numerals (`.num`) on every figure.
- **Space.** 4px scale (4, 8, 12, 16, 24, 32, 48, 64). Page max width 80rem, centred.
- **Shape and depth.** Two radii (6px, 10px), three elevations, one motion duration (180ms ease-out). `prefers-reduced-motion` sets the duration to 0 and stops the skeleton shimmer.
- **Colour.** Neutral surfaces, one blue accent, semantic success / warning / danger / info. One categorical palette of eight series colours with separate light and dark values. Shutdowns are shaded with `--c-shade`; backtests carry an amber badge.
- **Dark.** Designed values: lighter surfaces give depth, shadows become a 1px ring. `data-theme` on `<html>` follows the system until the person toggles it.
- **Controls.** 40px high (touch target). 2px accent focus ring with 2px offset. No browser-default controls: selects, inputs, buttons and tables are styled.
- **States.** Skeleton in the final layout, empty state with a next step, inline error with Retry, error boundary per screen, success shown by the updated status and history.
- **Verified.** axe-core 0 violations on 26 screens × 1440 / 390 × light / dark; light contrast pairs ≥ 4.58:1, dark ≥ 5.80:1.
