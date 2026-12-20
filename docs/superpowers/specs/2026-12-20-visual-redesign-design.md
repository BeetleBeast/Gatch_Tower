# Visual redesign: one look for the whole game

## Why

The game shows three looks that don't match: the old pink/purple gradient on the story screen, flat grey on the sidebar and menus, and a plain dev-style black box for combat v2. The goal is for Gacha Tower to look like one game, a dark tower you climb, now that combat adds a second big screen.

## Approved direction

- **Palette:** dark stone and ink. Deep blue-black background, warm off-white text, one candle-gold accent for anything you can act on. Red only for danger and damage, green only for health.
- **Type:** Fondamento for titles and floor names, Alike Angular for body and story text. The unused fonts (Foldit, Protest Revolution, Redacted Script) are dropped.
- **Story screen:** text in a readable centred column. Choices are full-width bordered rows that light up gold on hover or focus. The colours each choice is given in the story content stay as they are.
- **Sidebar and menus:** they share the panels, borders and buttons used everywhere else.
- **Combat:**
  - The board sits on a dark panel, with faint stone hex tiles.
  - Player units get a gold ring, enemies a red ring, neutral units a muted ring.
  - Enemy intents glow amber.
  - The action counter, unit cards and End Turn sit together in one bar.
  - The log is a small collapsible panel at the side on wide screens.
- **Clean-up:** one shared set of design tokens (colours, spacing, radius) and the dead legacy CSS removed.

## Approaches

1. **CSS only (chosen).** Restyle through the class names the TypeScript already renders. No logic or test changes, and it's easy to review.
2. Restructure the markup as well (for example, wrap combat parts in new containers). This gives more layout freedom but touches tested view code. It isn't needed for this design.
3. Add a CSS framework. This would be a new dependency and would fight the existing class names. Rejected.

## Constraints

- CSS only. No changes to `scripts/` or to `tests/`.
- Keep the story wording and the per-choice and per-item inline colours.
- Keep the mobile breakpoint (640px) and `prefers-reduced-motion` behaviour.
- Nothing is committed. Changes stay in the working tree for review.

## Left to the builder

The exact colour values, spacing scale and which legacy rules are dead, judged by whether `scripts/` or `pages/` still use the class.
