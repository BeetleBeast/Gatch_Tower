# 📘 Gatcha Tower — Game Design Overview & Development Notes

---

## 🛠️ Running the TypeScript version

Install dependencies with `npm install`, then run `npm run dev`. Vite opens the game at `http://127.0.0.1:5173/pages/GachaTower.html` and serves TypeScript directly with hot reload.

Run `npm run build` to type-check the TypeScript and create a production build in `dist/`.

### Random events

Author random events in `scripts/chapters/events.ts`. `GameController.renderScene` calls `RandomEncounters.tryRandomEncounter(scene.id)` once when a scene is entered and passes the selected event(s) to `StoryView`.

`includeOriginalScene: true` displays the event together with the original scene, including both sets of text and choices. `includeOriginalScene: false` displays the event alone. If multiple events are selected and any excludes the original scene, the original scene is hidden. Event choices use the same navigation and choice-effect handling as story choices. A choice with destination `{ type: "None" }` dismisses that event and keeps the player on the current scene without rerolling the remaining selected events.

The selection is not persisted, so reloading or re-entering the same scene can select a different event. The presentation is separated into `scripts/story/build.ts` (render lifecycle and QTE), `scripts/story/build/content.ts` (scene composition), `scripts/story/build/event.ts` (event markup), and `scripts/story/build/choices.ts` (shared choice buttons). See `scripts/STRUCTURE.md` for where everything is.

### Story mechanics

Story navigation is an explicit scene graph: every moving choice uses `{ type: "scene", sceneId: "..." }` to name its destination. Do not rely on scene numbering or use an implicit “next” destination; the story engine validates scene and variant edges (and registered event edges) when it starts, so missing targets fail immediately.

Story choices and variants can use conditions for character choices, discoveries, and status thresholds. Choices can also record a discovery or change a status. Discoveries are saved and reveal matching `hiddenText` on the scene; `allOf` combines multiple conditions.

Health and Mana are bounded from 0 to 100. Comprehension has a minimum of 0. Pain, Fatigue, Fear, Stress, Trauma, Addiction, Sickness, Bleed, and Control are bounded influence meters that scenes can change through the existing `applyStatus` story effect. New games start with 0 Mana and 0 for each influence except Control, which starts at 70. Zero-valued statuses and influences are hidden, except Health remains visible. Mana is hidden until first gained, then stays visible even when depleted; this unlock state is saved. A scene can set `deathSceneId` to route choices that cause death or reduce Health to zero; the explicit saved death state prevents choices or events from returning the player to active gameplay. Scenes marked `gameOver` offer a new-game action. New games start with 100 Health and 0 Comprehension. The save repository migrates previous save versions to the current format.

The persistent sidebar displays current statuses, the legacy influence meters, character choices, active effects, and discovered clues. Clue details remain available there after leaving the discovery scene. The sidebar can be collapsed. Its buttons open the inventory, settings, saves, info and (once unlocked) tower map windows.

### Saves, items and death

The game autosaves after every action and keeps five named slots next to it. Keys 1-9 pick a choice, I opens the inventory and Escape closes a window. Scenes marked `checkpoint` are where a dead player respawns, keeping what they found. Items are defined in `scripts/chapters/items.ts`; a choice gives one with the `addItem` effect.

Scenes marked `hasEnemies` roll a random group from `scripts/chapters/enemies.ts`; `{count}`, `{enemy}` and `{plural}` in their text describe it. A `{ type: "chance" }` destination sends the player to one of two scenes.

### Grid combat prototype

Story content starts a battle with a choice destination such as `{ type: "combat", encounterId: "mossCrawler" }`. Define encounters in `scripts/chapters/fights.ts`; each definition supplies map settings, units, and separate victory, retreat, and defeat outcomes. Outcomes can display a message, move to a scene, grant status rewards, reveal existing discoveries, or explicitly set `gameOver: true`.

The current battlefield is a compact seeded grid (3–8 tiles per side). Use a fixed `seed` for a repeatable map or `randomizeSeed: true` to choose and save a seed when the battle begins. Units can move one tile in any of the eight directions, but cannot move diagonally between blocked tiles; basic attacks target an adjacent hostile. Movable walls can be pushed with Interact, hazards are pass-through and currently harmless, and moving terrain shifts after a configurable number of combat actions.

The protagonist and temporary allies share the visible team action counter. A move, attack, interaction, or retreat costs one action. Direct allies manually by selecting them; otherwise, remaining team actions are spent by ally AI when ending the team turn. Each enemy and neutral threat has its own authored action count. Ordinary enemies act after the player team; neutral threats act afterward and may attack either side. Battle state and procedural seeds are saved, and older TypeScript saves migrate to the combat-aware save format.

## 🎮 Game Concept

**Title:** *Gatsha Tower*  
**Genre:** Tower Defense / Tower Power-Up Hybrid  
**Platform:** PC / Mobile (APK build planned)  

**Core Mechanics:**

- Progress through a tower where each floor represents a chapter.
- Optional secret floors for exploration.
- Decision-based storytelling and varied gameplay mechanics.

---

## 📖 Narrative & Storytelling

- **Compelling Storyline**  
  Craft an immersive narrative with memorable characters, plot twists, and meaningful choices.

- **Interactive Choices**  
  Player decisions must impact the story. Branching paths increase replayability.

- **Rich Descriptions**  
  Use vivid language to describe locations, characters, and events.

- **Surprise and Discovery**  
  Hide secrets and include unexpected events. Reveal lore gradually to maintain curiosity.

---

## 🧱 Gameplay & Systems

### 🧠 Player Mechanics

- Input handling: Keyboard, mouse, and touch support.
- Movement actions consume **Fatigue (5%)**.
- Side inventory menu; **press item for more options**.

### 💢 Combat & Interaction

- Enemy system with spawning, pathfinding (A*), targeting logic.
- AI using behavior trees or state machines.
- Combat includes hit detection, damage calculation, and cooldowns.
- Optional spell/weapon logic.

### 💼 Inventory & Loot

- Full inventory system for pickups, gear, and consumables.
- **Loot screen** to view and collect items.
- Economy: Gold/premium currency, shop system, price balancing.

### 🧭 Quests & Objectives

- Track objectives and progress.
- Rewards tied to quest completion.
- Structure: Linear, branching, or open-ended.

### 📈 Leveling / Progression

- Player XP, skill trees, stat upgrades.
- Unlockables tied to progression and exploration.

### 💾 Save/Load System

- Save system using LocalStorage, IndexedDB, or cloud sync.
- Support for autosave and manual saves.
- Save different types of text content.

---

## 🎨 UI / UX / Audio

- **Text Display**

  - Support multiple text styles.
  - Auto-progress text (no click required).
  - Tap/click anywhere to continue text when necessary.

- **Audio / Visuals**

  - Add sound effects and background music for atmosphere.
  - Implement **screen shake** for damage or events.
  - Add **restore effects** for healing or recovery events.

---

## 🏗️ Level Design

- Each **chapter = one floor** in the tower.
- Include **secret floors** for optional exploration.
- Simplify **cave area** for first-time visit; allow revisits with deeper content.

---

## 🧪 Testing & Polish

- Play-test frequently.
- Iterate based on player feedback.
- Balance difficulty with progression to avoid frustration.

---

## ✅ TODO List

- [ ] remove colors i.e. make it more grey scale
- [x] do something with the QTE response
- [ ] {
    make a fight scene when in QTE mode a.e. when it is counting down and let
    it dissapear when the results are in
  }
- [ ] make navigateStory actually usable instead of being a pain in the ass.

- [ ] implement a button to open Inventory ( I )
- [ ] implement actionMap.

- [ ] Implement multiple text styles and save them.
- [ ] add better flavour text.

- [ ] Create a loot screen tied to inventory system.

- [ ] Simplify cave level for first encounter.

- [ ] when ?? is high enauf add | effect will hapen on button example: (1) Run | fatigue{red}

- [ ] add a better intro.

- [x] Add an initial content-authored, grid-based combat system.

### Far Future

- [ ] Build full player controller (movement, interaction).
- [ ] Add touch controls (mobile support).
- [ ] Generate and test APK build for Android.

---

## 🐞 FIXMEs

- [ ] when 2 or more events are there buttons don't exist for those events

---

## 🔄 Notes for Iteration

- Keep the game world dynamic and reactive.
- Layer in surprises and secrets for replay value.
- Test emotional beats using music/sound during key moments.
