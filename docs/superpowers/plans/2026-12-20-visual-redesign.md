# Visual Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the story screen, sidebar, menus, start screen and combat screen one dark stone-and-ink look with a single gold accent.

**Architecture:** CSS only. A new `tokens.css` holds every colour, font, spacing and radius value. Each screen's stylesheet is rewritten against those tokens, using the class names the TypeScript already renders. Legacy rules for classes that no file in `scripts/` or `pages/` uses are deleted.

**Tech Stack:** Plain CSS, Vite, Vitest (jsdom) for the existing suite.

**Spec:** `docs/superpowers/specs/2026-12-20-visual-redesign-design.md`

## Global Constraints

- CSS only. No changes to `scripts/` or `tests/`. `pages/GachaTower.html` changes only its stylesheet and font links.
- Fonts: Fondamento for titles and floor names, Alike Angular for body text. Drop Foldit, Protest Revolution and Redacted Script.
- Gold accent for anything you can act on. Red only for danger and damage, green only for health.
- Inline colours set by the story, choice and item content (`STORY_CHOICE_COLORS`, `item.color`, text styler) must still show.
- Keep the 640px breakpoint and every `prefers-reduced-motion` rule.
- Nothing is committed. The user reviews the working tree.

## Review Focus

- **Inline choice colours.** A choice coloured by the story must keep its colour. Only its border and background turn gold on hover.
- **Disabled and blocked choices.** During a QTE and for blocked choices, these must look visibly inert.
- **Death screen.** `.story-dead` story text is set to red inline. The page around it must not clash with it.
- **Combat under 640px.** Every part (cards, board, bar, foot, log) must stack with no horizontal scroll.
- **The SVG board.** It must keep `fill: none` hit areas on `.hex`, or tap and drag targeting breaks.

Verification for each task: `npm run typecheck && npm test` pass, then a look at the screen in `npm run dev`.

---

### Task 1: Tokens, base and layout

**Files:**
- Create: `assets/styles/general/tokens.css`
- Modify: `assets/styles/general/base.css`, `assets/styles/general/layout.css`, `pages/GachaTower.html`
- Delete: `assets/styles/general/style.css`, `assets/styles/general/overlayContent.css` (every class in them is unused)

**Interfaces:**
- Produces these custom properties on `:root`:
  - Colours: `--bg`, `--bg-raised`, `--panel`, `--panel-2`, `--line`, `--line-strong`, `--ink`, `--ink-dim`, `--ink-faint`, `--accent`, `--accent-soft`, `--danger`, `--danger-soft`, `--health`, `--hot`
  - Fonts: `--font-title`, `--font-body`
  - Spacing: `--space-1` to `--space-6`
  - Radii: `--radius-sm`, `--radius`
  - Shadow: `--shadow`
- Legacy variable names that the menu and sidebar still use stay in `base.css`, mapped onto the new tokens.

- [ ] Step 1: Write `tokens.css`, rewrite `base.css` (reset, body type, focus ring, legacy aliases) and `layout.css`.
- [ ] Step 2: Update the `<link>`s in `GachaTower.html`: add `tokens.css` first, drop the two deleted files, and trim the Google Fonts URL to Alike Angular and Fondamento.
- [ ] Step 3: Run `npm run typecheck && npm test`. Expected: all pass.

### Task 2: Story screen and start screen

**Files:**
- Modify: `assets/styles/general/components.css`, `assets/styles/start-screen/startScreen.css`

- [ ] Step 1: Remove the dead classes listed in the spec recon (`BtnBlock`, `Choices`, `choices_section*`, `Objectives`, `Loot`, `inventoryItem`, `pages`, `page`, `MapParent`, `map-canvas`, `Sh_1`, `Btn_1`, the `data-position` rules for dead blocks).
- [ ] Step 2: Style the live classes:
  - `.main` becomes a centred reading column of about 42rem.
  - `.Quest_Title` uses the title font with a rule underneath.
  - `.story-choices` becomes a vertical list, and `.story-choice` a full-width bordered row with a gold border and background on hover or focus.
  - `.story-choice--back` is muted.
  - Also style `.random-event`, `.story-notice`, and the QTE bar using the tokens.
- [ ] Step 3: Start screen: a centred title in the title font, and stacked buttons that use the same row style as the choices.
- [ ] Step 4: Run `npm run typecheck && npm test`. Expected: all pass.

### Task 3: Sidebar and menus

**Files:**
- Modify: `assets/styles/sidebar/sidebar.css`, `assets/styles/menu/menu.css`

- [ ] Step 1: Sidebar on `--panel`, with section headings in small caps and `--ink-dim`, meters drawn on the health and accent colours, and buttons in the shared button style.
- [ ] Step 2: The menu overlay gets a blurred dark backdrop and a `--panel` card. The save, inventory, map and info lists use the tokens. The save, map and floor status colours map to accent, health and faint.
- [ ] Step 3: Run `npm run typecheck && npm test`. Expected: all pass.

### Task 4: Combat screen

**Files:**
- Modify: `assets/styles/combat/combat.css`

- [ ] Step 1: Layout on wide screens. The grid areas are `"hex header header" / "cards board log" / "foot foot foot"`. The log becomes a side panel, and the cards, the action counter and the foot form one bar style. The mobile stack keeps the existing area order.
- [ ] Step 2: Board:
  - The board sits on a `--bg` panel.
  - `.hex` keeps `fill` for hover only, with a faint stone stroke.
  - Player tokens get a gold ring, enemies a red ring, neutral units a muted ring.
  - Intents glow amber (`--hot`).
  - Obstacles are stone-coloured.
- [ ] Step 3: Buttons: `.combat-end-turn` is the primary gold button, `.combat-retreat-button` is a quiet danger button, and the mode buttons are a segmented group.
- [ ] Step 4: Run `npm run typecheck && npm test`. Expected: all pass. Then play one fight in `npm run dev` and check that dragging and the intent highlights still work.
