import { GameController } from "./controller";
import { MenuController } from "./menuController";
import { MenuView } from "./build/menu";
import { bindKeyboard } from "./keyboard";
import { SettingsStorage } from "../shared/db/SettingsStorage";
import { SaveStorage } from "../shared/db/Storage";
import { StoryEngine } from "../story/engine";
import { NewGameFactory } from "./newGame";
import { storyScenes } from "../chapters/scenes";
import { StartScreen } from "./build/startScreen";
import { StoryView } from "../story/build";
import { StoryTextRenderer } from "../text/renderer";
import { AnimationClock } from "../shared/utils/AnimationClock";
import { FadeEffect } from "../text/effects/fadeEffect";
import { TypewriterEffect } from "../text/effects/typewriterEffect";
import { ScrambleEffect } from "../text/effects/scrambleEffect";
import { TextAnimator } from "../text/animator";
import { QteSequence } from "../qte/sequence";
import { BarQteView } from "../qte/build";
import { RandomEncounters } from "../story/encounters";
import { SidebarView } from "./build/sidebar";
import { ALL_EVENTS } from "../chapters/events";
import { COMBAT_ENCOUNTERS } from "../chapters/fights";

function bootstrap(): void {
    const appRoot = document.querySelector<HTMLElement>(".app");
    if (!appRoot) throw new Error("Could not start the game: the .app element is missing.");
    const sidebarRoot = document.querySelector<HTMLElement>("#Side-Menu");
    if (!sidebarRoot) throw new Error("Could not start the game: the #Side-Menu element is missing.");
    const saves = new SaveStorage(window.localStorage);
    const settings = new SettingsStorage(window.localStorage);
    // `menu` is created below; these only run once the player clicks something.
    const sidebar = new SidebarView(sidebarRoot, Object.values(storyScenes), (panel) => menu.toggle(panel));

    const animationClock = new AnimationClock();
    const textAnimator = new TextAnimator({
        typewriter: new TypewriterEffect(animationClock),
        fade: new FadeEffect(animationClock),
        scramble: new ScrambleEffect(animationClock),
    });
    const textRenderer = new StoryTextRenderer(textAnimator);
    const qteSequence = new QteSequence(animationClock);
    const game = new GameController(
        new StartScreen(appRoot),
        new StoryView(appRoot, textRenderer, new BarQteView(qteSequence), sidebar, () => settings.load().slowTyping),
        saves,
        new NewGameFactory("0_0"),
        new StoryEngine(storyScenes, ALL_EVENTS),
        new RandomEncounters(ALL_EVENTS),
        COMBAT_ENCOUNTERS,
        (panel) => menu.open(panel),
    );
    const menu = new MenuController(new MenuView(document.body), game, saves, settings, (message) => window.confirm(message));
    bindKeyboard(document, appRoot, menu);

    game.start();
}

document.addEventListener("DOMContentLoaded", bootstrap, { once: true });
