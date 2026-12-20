# Where everything is

The TypeScript game, sorted by part of the game. The old JavaScript version is kept on the `legacy-js` branch.

## I want to...

| I want to | Go to |
| --- | --- |
| Write or change a scene | `scripts/chapters/floors/floor-00.ts`, `floor-01.ts`, `floor-02.ts` |
| Change the death screen | `scripts/chapters/death.ts` |
| Add a floor | a new `scripts/chapters/floors/floor-XX.ts` with its id lists, then add it to `chapters/scenes.ts` and `shared/types/content.ts` |
| Add a random event | `scripts/chapters/events.ts` |
| Add a fight | `scripts/chapters/fights.ts` |
| Add an item | `scripts/chapters/items.ts` |
| Change the cavern enemies and their drops | `scripts/chapters/enemies.ts` |
| Change the influence wording and effect descriptions | `scripts/chapters/statuses.ts` |
| Rename the tower floors | `scripts/chapters/map.ts` |
| Change what a choice does | `scripts/story/engine.ts` |
| Change how enemies are rolled and looted | `scripts/story/enemies.ts` |
| Change how a scene looks on screen | `scripts/story/build.ts` and `story/build/` |
| Change combat rules / combat screen | `scripts/combat/engine.ts` / `combat/build.ts` |
| Change the QTE rules / QTE bar | `scripts/qte/sequence.ts` / `qte/build.ts` |
| Change the typing and fade effects | `scripts/text/` |
| Change the sidebar or start screen | `scripts/game/build/` |
| Change the inventory, saves, settings or map window | `scripts/game/build/` (one file each) |
| Change the keyboard controls | `scripts/game/keyboard.ts` |
| Add or change a type | `scripts/shared/types/` |
| Change what content is allowed to say | `scripts/shared/types/content.ts` |
| Change a default value or limit | `scripts/shared/constants/` |
| Change saving / upgrade old saves | `scripts/shared/db/Storage.ts` / `shared/migration/Save.ts` |
| Change styling | `assets/styles/` |

## Adding content

The compiler checks everything in `chapters/`: run `npm run typecheck`, or watch for red underlines.

- **A new scene:** add its id to the list at the top of the floor file, then write it. A new discovery goes in the list beside it.
- **A button that stays put** needs an effect, or `todo: true` while it is unfinished.
- **Items, fights, abilities, obstacle shapes:** adding one to its table is enough; the name is picked up from there.
- `tests/story/content.types.ts` lists mistakes that must not compile.

## How a part is laid out

- `engine.ts` or `sequence.ts`: the rules, no HTML.
- `build.ts` and `build/`: draws it on screen.
- Types go in `shared/types/`, one file per part.

## The game folder

| File | What it does |
| --- | --- |
| `game/main.ts` | Creates everything and starts the game. Start reading here. |
| `game/controller.ts` | `GameController`: takes a choice, gets the new state, saves it, draws it. |
| `game/menuController.ts` | `MenuController`: opens the windows and acts on what is clicked in them. |
| `game/keyboard.ts` | Number keys, I and Escape. |
| `game/newGame.ts` | The state a new game starts with. |
| `game/player.ts` | Player model. Not used by the game yet. |

## The chapters folder (combat content)

| File | What it does |
| --- | --- |
| `chapters/obstacles.ts` | The obstacle shape library (rocks, walls, moss) that encounters pick from. |
| `chapters/abilities.ts` | The ability library (Heave, Overgrow). |

## The combat folder

| File | What it does |
| --- | --- |
| `combat/engine.ts` | `CombatEngine`: create, preview, actions, rounds, ally AI, results, log. Returns `{ combat, events }`. |
| `combat/hex.ts` | Hex math: axial and offset coordinates, directions, rotation, lines. |
| `combat/random.ts` | The seeded random generator and weighted picks. |
| `combat/validate.ts` | Checks an encounter definition before it is used. |
| `combat/board.ts` | Starting positions, obstacle and hazard placement, board queries. |
| `combat/pathing.ts` | Paths and line of sight. |
| `combat/push.ts` | Shoves, pushes, collisions and hazard entry. |
| `combat/abilities.ts` | Ability preview and resolution. |
| `combat/intents.ts` | Enemy plans: choose, build, translate when pushed, resolve. |
| `combat/build.ts` | `CombatView`: the combat screen layout. |
| `combat/build/board.ts` | The SVG hex board, tokens and intent overlay. |
| `combat/build/drag.ts` | Drag-to-move state machine and the arrow. |
| `combat/build/playback.ts` | Plays the events of a step: banner, slides, floating damage, shake. |

## Tests

`tests/` has one folder per part, matching `scripts/`.
