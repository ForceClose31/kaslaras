# DESIGN.md: KasLaras

## Design Read
Reading this as: personal financial management workspace for Indonesian professionals and households, in an Editorial Private Ledger style, dial ENERGY 2 / RHYTHM 3 / MOTION 2.

## Dial Rationale
- ENERGY 2: Confident editorial typography paired with crisp hairline accounting rules, commanding attention without flashy neon or clutter.
- RHYTHM 3: Asymmetric multi-band layouts (7:5 focal net worth, 5:7 cashflow ledger, wide priority goal vs 2-column secondary grid) so each screen reflects its financial decision.
- MOTION 2: Purposeful spring transitions for active navigation indicators, budget/goal progress fills, and modal/drawer entrances, respecting `prefers-reduced-motion`.

## Verified WCAG AA Palette (R-21, R-25, R-29)
Active core palette: warm paper/charcoal neutral base + Bottle Green / Sage Mint primary accent + Vermilion/Coral danger + Amber caution.

### Light Mode (Alabaster Ledger)
- `--bg-canvas`: `#F6F4EE` (warm alabaster paper, reduces glare for long financial review)
- `--bg-surface`: `#FFFFFF` (elevated ledger sheet)
- `--bg-well`: `#EDE9DF` (inset control / secondary band)
- `--text-primary`: `#171614` (16.44:1 on canvas, 18.08:1 on surface)
- `--text-muted`: `#57534C` (6.95:1 on canvas, 7.64:1 on surface)
- `--border-subtle`: `#DCD6CA` (hairline ledger dividers)
- `--border-control`: `#767168` (interactive input/button borders, >=3:1 non-text contrast)
- `--accent`: `#14533C` (bottle green: 8.19:1 on canvas, `#FFFFFF` text on accent is 9.00:1)
- `--danger`: `#B42318` (5.98:1 on canvas, 6.57:1 on surface)
- `--caution`: `#8A4B08` (6.18:1 on canvas, 6.79:1 on surface)

### Dark Mode (Charcoal Ledger)
- `--bg-canvas`: `#111210` (deep matte charcoal)
- `--bg-surface`: `#1A1C19` (elevated sheet)
- `--bg-well`: `#222521` (inset control / secondary band)
- `--text-primary`: `#F2EFE9` (16.37:1 on canvas, 14.95:1 on surface)
- `--text-muted`: `#A8A39A` (7.49:1 on canvas, 6.84:1 on surface)
- `--border-subtle`: `#2E322C` (hairline ledger dividers)
- `--border-control`: `#6F736C` (3.55:1 non-text contrast on surface)
- `--accent`: `#5CC99B` (sage mint: 9.20:1 on canvas, `#0E1713` text on accent is 8.94:1)
- `--danger`: `#F2746B` (6.70:1 on canvas, 6.12:1 on surface)
- `--caution`: `#E8A849` (9.06:1 on canvas, 8.27:1 on surface)

## Typography (R-06)
- Display / Headings: `Fraunces` (editorial serif authority suited to a private wealth ledger)
- UI / Body: `Plus Jakarta Sans` (clean Indonesian readability at dense sizes)
- Numeric / Tabular: `IBM Plex Mono` with `font-variant-numeric: tabular-nums` strictly for Rupiah amounts, dates, and percentages so columns align vertically

## Identity Motif & Surface Rules (R-10, R-11, R-12, R-13, R-31)
- Motif: Architectural double-hairline ledger rule (`2px solid var(--text-primary)` top rule paired with `1px solid var(--border-subtle)` dividers).
- Border Radius: `2px` for badges/tags, `4px` for inputs/buttons, `6px` for major ledger sheets (no pill-shaped everywhere).
- Shadows: Zero shadow on static cards; shadow reserved exclusively for floating modals and mobile slide-over drawers.
- Glassmorphism & Glow: None on static surfaces; focus rings use crisp `2px solid var(--accent)` with `2px` offset.
- Icons: Custom angular 1.5px geometric SVG icons tailored to accounting, cashflow, and debt amortization.
