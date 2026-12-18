# Where everything is

The TypeScript game, sorted by part of the game. The JavaScript files in the project root are the old version, kept to port from.

## I want to...

| I want to | Go to |
| --- | --- |
| Write or change a scene | `scripts/chapters/floors/floor-00.ts`, `floor-01.ts`, `floor-02.ts` |
| Change the death screen | `scripts/chapters/death.ts` |
| Add a floor | a new `scripts/chapters/floors/floor-XX.ts`, then list it in `chapters/scenes.ts` |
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
| Change a default value or limit | `scripts/shared/constants/` |
| Change saving / upgrade old saves | `scripts/shared/db/Storage.ts` / `shared/migration/Save.ts` |
| Change styling | `assets/styles/` |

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

## Tests

`tests/` has one folder per part, matching `scripts/`.
