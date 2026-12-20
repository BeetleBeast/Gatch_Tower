import type { ActiveCombat, CombatEvent, Hex } from "../../shared/types";
import { HEX_SIZE, hexCenter, token } from "./board";

export interface PlaybackOptions {
    stepMs: number;
    onDone: () => void;
}

export const STEP_MS = 450;
const SHAKE_MS = 300;
const SVG_NS = "http://www.w3.org/2000/svg";

const BANNERS: Partial<Record<Extract<CombatEvent, { type: "phase" }>["phase"], string>> = {
    player: "Your turn",
    enemy: "Enemy turn",
};

function tokenOf(root: HTMLElement, id: string): SVGGElement | null {
    for (const node of root.querySelectorAll<SVGGElement>(".board-tokens [data-unit-id]")) {
        if (node.getAttribute("data-unit-id") === id) return node;
    }
    return null;
}

function place(node: SVGElement, hex: Hex): void {
    const { x, y } = hexCenter(hex, HEX_SIZE);
    node.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
}

function setHp(node: SVGGElement, hp: number): void {
    const max = Number(node.getAttribute("data-max-hp")) || 1;
    const back = node.querySelector(".token-hp-back");
    const fill = node.querySelector(".token-hp");
    const full = Number(back?.getAttribute("width")) || 0;
    node.setAttribute("data-hp", String(hp));
    fill?.setAttribute("width", (full * Math.max(0, Math.min(1, hp / max))).toFixed(2));
}

/** Where a unit stood before the batch: the origin of its first move or push. */
function startPositions(events: readonly CombatEvent[]): Map<string, Hex> {
    const starts = new Map<string, Hex>();
    for (const event of events) {
        if (event.type === "moved" && !starts.has(event.unitId)) starts.set(event.unitId, event.from);
        else if (event.type === "pushed" && !starts.has(event.id)) starts.set(event.id, event.from);
    }
    return starts;
}

/**
 * Takes a board drawn in its final state back to the start of `events`: tokens at their origin, damaged units at their
 * earlier health, and units that die in the batch put back. Playback then replays forward to the final state.
 */
export function rewindBoard(root: HTMLElement, combat: ActiveCombat, events: readonly CombatEvent[]): void {
    const layer = root.querySelector(".board-tokens");
    const lost = new Map<string, number>();
    for (const event of events) if (event.type === "hit") lost.set(event.targetId, (lost.get(event.targetId) ?? 0) + event.amount);
    for (const event of events) {
        if (event.type !== "died" || tokenOf(root, event.unitId) || !layer) continue;
        const unit = combat.units.find((candidate) => candidate.id === event.unitId);
        if (unit) layer.append(token(unit, HEX_SIZE, false));
    }
    for (const [id, hex] of startPositions(events)) {
        const node = tokenOf(root, id);
        if (node) place(node, hex);
    }
    for (const [id, amount] of lost) {
        const node = tokenOf(root, id);
        const unit = combat.units.find((candidate) => candidate.id === id);
        if (node && unit) setHp(node, Math.min(unit.maxHealth, unit.health + amount));
    }
}

/** Plays `events` one step at a time. Returns a function that skips to the end. `onDone` runs once. */
export function playEvents(root: HTMLElement, events: CombatEvent[], options: PlaybackOptions): () => void {
    const timers = new Set<number>();
    const temporary = new Set<Element>();
    const screen = root.querySelector<HTMLElement>(".combat-screen") ?? root;
    let finished = false;

    const later = (ms: number, run: () => void): void => {
        const id = window.setTimeout(() => { timers.delete(id); run(); }, ms);
        timers.add(id);
    };
    const finish = (): void => {
        if (finished) return;
        finished = true;
        for (const id of timers) window.clearTimeout(id);
        timers.clear();
        for (const node of temporary) node.remove();
        temporary.clear();
        screen.classList.remove("combat-shake");
        options.onDone();
    };

    const centerOf = (id: string): { x: number; y: number } | null => {
        const node = tokenOf(root, id);
        const match = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(node?.style.transform ?? "");
        if (match) return { x: Number(match[1]), y: Number(match[2]) };
        const attr = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(node?.getAttribute("transform") ?? "");
        return attr ? { x: Number(attr[1]), y: Number(attr[2]) } : null;
    };
    const floatText = (id: string, text: string, className: string): void => {
        const at = centerOf(id);
        const svg = root.querySelector("svg");
        if (!at || !svg) return;
        const label = document.createElementNS(SVG_NS, "text");
        label.setAttribute("class", `combat-float ${className}`);
        label.setAttribute("x", at.x.toFixed(2));
        label.setAttribute("y", (at.y - HEX_SIZE * 0.6).toFixed(2));
        label.setAttribute("text-anchor", "middle");
        label.textContent = text;
        svg.append(label);
        temporary.add(label);
        later(options.stepMs * 2, () => { label.remove(); temporary.delete(label); });
    };
    const nudge = (id: string): void => {
        const node = tokenOf(root, id);
        if (!node) return;
        node.classList.add("combat-nudge");
        later(SHAKE_MS, () => node.classList.remove("combat-nudge"));
    };
    const showBanner = (text: string | undefined): void => {
        root.querySelector(".combat-banner")?.remove();
        if (!text) return;
        const banner = document.createElement("div");
        banner.className = "combat-banner";
        banner.textContent = text;
        banner.setAttribute("aria-hidden", "true");
        screen.append(banner);
        temporary.add(banner);
    };

    const play = (event: CombatEvent): void => {
        switch (event.type) {
            case "phase":
                showBanner(event.phase === "roundEnd" ? undefined : BANNERS[event.phase]);
                break;
            case "moved": {
                const node = tokenOf(root, event.unitId);
                if (!node) break;
                const each = Math.max(1, Math.floor(options.stepMs / Math.max(1, event.path.length)));
                event.path.forEach((hex, index) => {
                    if (index === 0) place(node, hex);
                    else later(index * each, () => place(node, hex));
                });
                break;
            }
            case "hit": {
                floatText(event.targetId, `-${event.amount}`, "combat-float--hit");
                const node = tokenOf(root, event.targetId);
                if (node) {
                    if (node.hasAttribute("data-hp")) setHp(node, Math.max(0, Number(node.getAttribute("data-hp")) - event.amount));
                }
                if (event.targetId === "player") {
                    screen.classList.add("combat-shake");
                    later(SHAKE_MS, () => screen.classList.remove("combat-shake"));
                }
                break;
            }
            case "missed":
                floatText(event.unitId, "miss", "combat-float--miss");
                break;
            case "pushed": {
                const node = tokenOf(root, event.id);
                if (node) place(node, event.to);
                nudge(event.id);
                break;
            }
            case "bumped":
                nudge(event.unitId);
                break;
            case "died": {
                const node = tokenOf(root, event.unitId);
                node?.classList.add("token--dying");
                break;
            }
            case "obstacle":
                break;
        }
    };

    const step = (index: number): void => {
        const event = events[index];
        if (!event) { finish(); return; }
        play(event);
        later(options.stepMs, () => step(index + 1));
    };

    step(0);
    return finish;
}
