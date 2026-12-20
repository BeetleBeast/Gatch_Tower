import { ABILITIES } from "../chapters/abilities";
import type { ActionPreview, ActiveCombat, CombatEncounterDefinition, CombatEvent, CombatUnit, CombatViewActions, Hex } from "../shared/types";
import { HEX_SIZE, hexCenter, renderBoard, setHotIntents } from "./build/board";
import { clearArrow, commitPreview, DragController, drawArrow } from "./build/drag";
import { playEvents, rewindBoard, STEP_MS } from "./build/playback";
import { boardHexes, sameHex } from "./hex";

type ActionMode = "move" | "attack" | "interact" | "ability";

const LOG_LINES = 5;
const NO_ENEMY_IN_REACH = "No enemy in reach";
const NO_ACTIONS = "No team actions left";

const MODES: readonly { mode: ActionMode; label: string }[] = [
    { mode: "move", label: "Move" },
    { mode: "attack", label: "Attack" },
    { mode: "interact", label: "Interact" },
    { mode: "ability", label: "Ability" },
];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, text?: string): HTMLElementTagNameMap[K] {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function pips(total: number, filled: number): HTMLElement {
    const wrap = el("span", "combat-pips");
    for (let i = 0; i < total; i += 1) wrap.append(el("span", i < filled ? "combat-pip combat-pip--full" : "combat-pip"));
    return wrap;
}

function hpBar(unit: CombatUnit): HTMLElement {
    const bar = el("div", "combat-hp");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-label", `${unit.name} health`);
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(unit.maxHealth));
    bar.setAttribute("aria-valuenow", String(unit.health));
    const fill = el("div", "combat-hp-fill");
    fill.style.width = `${unit.maxHealth > 0 ? Math.max(0, Math.min(100, (unit.health / unit.maxHealth) * 100)) : 0}%`;
    bar.append(fill);
    return bar;
}

function unitAtHex(combat: ActiveCombat, hex: Hex): CombatUnit | undefined {
    return combat.units.find((unit) => unit.health > 0 && sameHex(unit.position, hex));
}

interface ViewState {
    encounterId: string;
    selectedUnitId: string;
    focusedId: string;
    mode: ActionMode;
    logOpen: boolean;
}

export class CombatView {
    private readonly root: HTMLElement;
    private state: ViewState = { encounterId: "", selectedUnitId: "", focusedId: "", mode: "move", logOpen: false };
    /** Ends the playback that is running, without redrawing. */
    private cancelPlayback: () => void = () => {};

    constructor(root: HTMLElement) {
        this.root = root;
    }

    /** Stops a running playback without redrawing. */
    public cancel(): void {
        this.cancelPlayback();
    }

    /**
     * Draws the combat screen in its final state, then replays `events` over it. Input is locked until the replay ends.
     * `onDone` runs once when the replay ends or is skipped (at once when there is nothing to replay), never after `cancel`.
     */
    public render(
        encounter: CombatEncounterDefinition, combat: ActiveCombat, actions: CombatViewActions, events: CombatEvent[] = [],
        onDone?: () => void,
    ): void {
        this.cancelPlayback();
        let playing = events.length > 0;
        const playerUnits = combat.units.filter((unit) => unit.side === "player" && unit.health > 0);
        const enemies = combat.units.filter((unit) => unit.side === "enemy" && unit.health > 0);
        const st = this.state;
        if (st.encounterId !== encounter.id) {
            Object.assign(st, { encounterId: encounter.id, selectedUnitId: "", focusedId: "", mode: "move", logOpen: false });
        }
        if (!playerUnits.some((unit) => unit.id === st.selectedUnitId)) {
            st.selectedUnitId = playerUnits.find((unit) => unit.id === "player")?.id ?? playerUnits[0]?.id ?? "player";
        }
        if (!enemies.some((unit) => unit.id === st.focusedId)) st.focusedId = enemies[0]?.id ?? "";
        let confirmingRetreat = false;
        let error = "";
        let playbackStarted = false;
        let skipPlayback: () => void = () => {};

        const canAct = combat.phase === "player" && !combat.result;
        const hexes = boardHexes(combat.cols, combat.rows);

        const reasonFor = (kind: ActionMode): string => {
            const unit = combat.units.find((candidate) => candidate.id === st.selectedUnitId);
            if (!canAct || !unit) return combat.result ? `Combat ${combat.result}` : "Not your turn";
            if (kind === "ability" && !unit.abilityId) return "No ability";
            const previews = hexes.map((hex) => kind === "ability" ? actions.previewAbility(unit.id, hex)
                : kind === "interact" ? actions.previewInteract(unit.id, hex)
                    : actions.preview(unit.id, hex));
            const wanted = (preview: ActionPreview): boolean => kind === "move" || kind === "attack" ? preview.kind === kind : true;
            if (previews.some((preview) => preview.ok && wanted(preview))) return "";
            if (kind === "attack") return previews.some((preview) => preview.reason === NO_ACTIONS) ? NO_ACTIONS : NO_ENEMY_IN_REACH;
            const failures = previews.filter((preview) => preview.reason);
            return (failures.find((preview) => preview.reason === NO_ACTIONS) ?? failures.find((preview) => preview.kind === kind) ?? failures[0])?.reason ?? "Not available";
        };

        /** The single path from a clicked hex to an engine action. A later step routes this through the drag controller. */
        const activate = (hex: Hex): void => {
            const unit = combat.units.find((candidate) => candidate.id === st.selectedUnitId);
            if (!unit || !canAct || playing) return;
            const preview: ActionPreview = st.mode === "ability" ? actions.previewAbility(unit.id, hex)
                : st.mode === "interact" ? actions.previewInteract(unit.id, hex)
                    : actions.preview(unit.id, hex);
            const matches = preview.ok && (st.mode === "ability" || st.mode === "interact" || preview.kind === st.mode);
            if (!matches) {
                error = preview.ok ? "That action does not apply there" : preview.reason || "Can't do that there";
                draw();
                return;
            }
            error = "";
            if (st.mode === "ability") actions.onAbility(unit.id, hex);
            else commitPreview(actions, combat, unit.id, hex, preview);
        };

        const hexFromTarget = (event: Event): Hex | null => {
            const target = event.target as Element | null;
            const tile = target?.closest?.("[data-q]");
            if (tile) return { q: Number(tile.getAttribute("data-q")), r: Number(tile.getAttribute("data-r")) };
            const unitId = target?.closest?.("[data-unit-id]")?.getAttribute("data-unit-id");
            return combat.units.find((unit) => unit.id === unitId)?.position ?? null;
        };

        /** The hex under a pointer event: screen geometry when the browser has it, else the hex or token the event targeted. */
        const hexFromEvent = (svg: SVGSVGElement, event: Event): Hex | null => {
            const pointer = event as MouseEvent;
            const ctm = typeof svg.getScreenCTM === "function" ? svg.getScreenCTM() : null;
            if (ctm && typeof svg.createSVGPoint === "function" && Number.isFinite(pointer.clientX)) {
                const point = svg.createSVGPoint();
                point.x = pointer.clientX;
                point.y = pointer.clientY;
                const local = point.matrixTransform(ctm.inverse());
                let best: Hex | null = null;
                let bestDistance = HEX_SIZE;
                for (const hex of hexes) {
                    const c = hexCenter(hex, HEX_SIZE);
                    const d = Math.hypot(c.x - local.x, c.y - local.y);
                    if (d < bestDistance) { best = hex; bestDistance = d; }
                }
                return best;
            }
            return hexFromTarget(event);
        };

        const drag = new DragController(
            (unitId, hex) => actions.preview(unitId, hex),
            (unitId, hex, preview) => { error = ""; commitPreview(actions, combat, unitId, hex, preview); },
        );

        const buildFocus = (): HTMLElement => {
            const box = el("div", "combat-focus");
            const enemy = combat.units.find((unit) => unit.id === st.focusedId);
            if (!enemy) return box;
            box.append(el("strong", "combat-focus-name", enemy.name), hpBar(enemy), el("span", "combat-focus-hp", `${enemy.health} / ${enemy.maxHealth} HP`), pips(enemy.actions, enemy.actions));
            return box;
        };

        const draw = (): void => {
            const focusKey = (this.root.contains(document.activeElement) ? document.activeElement : null)?.getAttribute("data-focus-key") ?? null;
            const screen = el("section", "combat-screen");

            const actionsHex = el("div", "combat-actions-hex");
            actionsHex.setAttribute("role", "status");
            actionsHex.setAttribute("aria-label", `Team actions: ${combat.playerActionsRemaining} of ${combat.playerActions}`);
            actionsHex.append(el("span", "combat-actions-count", String(combat.playerActionsRemaining)), pips(combat.playerActions, combat.playerActionsRemaining));

            const header = el("header", "combat-header");
            header.append(el("h1", "", encounter.title), el("p", "combat-description", encounter.description));
            let focus = buildFocus();
            header.append(focus);

            const cards = el("div", "combat-cards");
            cards.setAttribute("aria-label", "Your units");
            for (const unit of playerUnits) {
                const card = el("button", "combat-card");
                card.type = "button";
                card.dataset["unitId"] = unit.id;
                card.setAttribute("data-focus-key", `card:${unit.id}`);
                card.setAttribute("aria-pressed", String(unit.id === st.selectedUnitId));
                card.append(el("strong", "combat-card-name", unit.name), hpBar(unit), el("span", "combat-card-hp", `${unit.health} / ${unit.maxHealth} HP`));
                const ability = unit.abilityId ? ABILITIES[unit.abilityId] : undefined;
                if (ability) {
                    card.append(el("span", "combat-card-ability", unit.cooldownRemaining > 0 ? `${ability.name} (cooldown ${unit.cooldownRemaining})` : ability.name));
                }
                if (unit.hasMoved) card.append(el("span", "combat-card-moved", "Moved"));
                card.addEventListener("click", () => {
                    if (playing) return;
                    st.selectedUnitId = unit.id;
                    error = "";
                    draw();
                });
                cards.append(card);
            }

            const board = renderBoard(combat, { selectedUnitId: st.selectedUnitId });
            const status = el("p", "combat-error", error);
            status.setAttribute("role", "alert");
            let stopDrag = (): void => {};
            const endDrag = (): void => {
                drag.cancel();
                stopDrag();
                setHotIntents(board, []);
            };
            const showPreview = (hex: Hex | null, from: Hex): void => {
                const preview = drag.over(hex);
                if (preview && hex) {
                    drawArrow(board, from, preview, hex);
                    setHotIntents(board, preview.threatenedBy);
                } else {
                    clearArrow(board);
                    setHotIntents(board, []);
                }
            };
            board.addEventListener("pointerdown", (event) => {
                if ((event as MouseEvent).button !== 0 || !canAct || playing || drag.active) return;
                const unitId = (event.target as Element | null)?.closest?.("[data-unit-id]")?.getAttribute("data-unit-id");
                const unit = playerUnits.find((candidate) => candidate.id === unitId);
                if (!unit) return;
                clearArrow(board);
                drag.start(unit.id, unit.position);
                const from = unit.position;
                let left = false;
                const onMove = (e: Event): void => {
                    const hex = hexFromEvent(board, e);
                    if (!hex || !sameHex(hex, from)) left = true;
                    showPreview(hex, from);
                };
                const abort = (): void => {
                    endDrag();
                    clearArrow(board);
                };
                const onUp = (e: Event): void => {
                    const hex = hexFromEvent(board, e);
                    // Released off the board: always a cancelled drag, never a tap.
                    if (!hex) { abort(); return; }
                    if (sameHex(hex, from)) {
                        abort();
                        if (left) return; // dragged away and came back: cancelled
                        // A true tap: pick the unit, or let the active mode use it as a target.
                        if (st.mode !== "move" && unit.id !== st.selectedUnitId) activate(unit.position);
                        else { st.selectedUnitId = unit.id; error = ""; draw(); }
                        return;
                    }
                    showPreview(hex, from);
                    const preview = drag.last;
                    if (preview && !preview.ok) {
                        // Snap back, keep the red arrow and its reason on screen until the next interaction.
                        error = preview.reason;
                        status.textContent = preview.reason;
                        board.querySelector(".combat-arrow")?.classList.add("combat-arrow--dropped");
                        endDrag();
                        return;
                    }
                    drag.drop();
                    stopDrag();
                    setHotIntents(board, []);
                };
                const onKey = (e: KeyboardEvent): void => {
                    if (e.key !== "Escape") return;
                    abort();
                };
                const onContext = (e: Event): void => {
                    e.preventDefault();
                    abort();
                };
                board.addEventListener("pointermove", onMove);
                document.addEventListener("pointerup", onUp);
                document.addEventListener("keydown", onKey);
                document.addEventListener("contextmenu", onContext);
                document.addEventListener("pointercancel", abort);
                window.addEventListener("blur", abort);
                try {
                    const pointerId = (event as PointerEvent).pointerId;
                    if (pointerId !== undefined) (event.target as Element).setPointerCapture?.(pointerId);
                } catch { /* capture is a nicety */ }
                stopDrag = (): void => {
                    board.removeEventListener("pointermove", onMove);
                    document.removeEventListener("pointerup", onUp);
                    document.removeEventListener("keydown", onKey);
                    document.removeEventListener("contextmenu", onContext);
                    document.removeEventListener("pointercancel", abort);
                    window.removeEventListener("blur", abort);
                    stopDrag = (): void => {};
                };
            });
            board.addEventListener("click", (event) => {
                // Taps on a player token are handled on pointer up; any other tap on a hex or enemy token uses the active mode.
                if ((event.target as Element | null)?.closest?.(".token--player")) return;
                const hex = hexFromTarget(event);
                if (hex) activate(hex);
            });
            board.addEventListener("keydown", (event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                const target = event.target as Element | null;
                const q = target?.getAttribute?.("data-q");
                const r = target?.getAttribute?.("data-r");
                if (q == null || r == null) return;
                event.preventDefault();
                activate({ q: Number(q), r: Number(r) });
            });
            board.addEventListener("pointerover", (event) => {
                const target = event.target as Element | null;
                const q = target?.getAttribute?.("data-q");
                const r = target?.getAttribute?.("data-r");
                if (q == null || r == null) return;
                const hovered = unitAtHex(combat, { q: Number(q), r: Number(r) });
                if (hovered && hovered.side === "enemy" && hovered.id !== st.focusedId) {
                    st.focusedId = hovered.id;
                    const next = buildFocus();
                    focus.replaceWith(next);
                    focus = next;
                }
            });
            const boardWrap = el("div", "combat-board-wrap");
            boardWrap.append(board);
            if (playing) {
                board.toggleAttribute("inert", true);
                boardWrap.addEventListener("click", () => skipPlayback());
            }

            const bar = el("div", "combat-action-bar");
            if (playing) bar.toggleAttribute("inert", true);
            for (const { mode: candidate, label } of MODES) {
                const button = el("button", "combat-mode", label);
                button.type = "button";
                button.dataset["combatMode"] = candidate;
                button.setAttribute("data-focus-key", `mode:${candidate}`);
                const reason = reasonFor(candidate);
                button.disabled = reason !== "";
                if (reason) button.title = reason;
                button.setAttribute("aria-pressed", String(candidate === st.mode));
                button.addEventListener("click", () => {
                    if (playing) return;
                    st.mode = candidate;
                    error = "";
                    draw();
                });
                bar.append(button);
            }

            const foot = el("div", "combat-foot");
            const retreatBox = el("div", "combat-retreat");
            if (confirmingRetreat) {
                retreatBox.append(el("span", "combat-confirm-text", "Retreat from this fight? (1 action)"));
                const yes = el("button", "", "Yes");
                yes.type = "button";
                yes.addEventListener("click", () => { if (!playing) actions.onRetreat(); });
                const no = el("button", "", "No");
                no.type = "button";
                no.addEventListener("click", () => {
                    if (playing) return;
                    confirmingRetreat = false;
                    draw();
                });
                retreatBox.append(yes, no);
            } else {
                const retreat = el("button", "combat-retreat-button", "Retreat");
                retreat.type = "button";
                retreat.disabled = !canAct || combat.playerActionsRemaining < 1;
                if (retreat.disabled) retreat.title = canAct ? NO_ACTIONS : "Not your turn";
                retreat.addEventListener("click", () => {
                    if (playing) return;
                    confirmingRetreat = true;
                    draw();
                });
                retreatBox.append(retreat);
            }
            const endBox = el("div", "combat-end");
            if (canAct && combat.playerActionsRemaining > 0) {
                endBox.append(el("span", "combat-end-hint", `${combat.playerActionsRemaining} actions unused`));
            }
            const endTurn = el("button", "combat-end-turn", "End Turn");
            endTurn.type = "button";
            endTurn.disabled = !canAct;
            endTurn.addEventListener("click", () => { if (!playing) actions.onEndTurn(); });
            endBox.append(endTurn);
            foot.append(retreatBox, endBox);

            if (combat.result) status.textContent = `Combat ${combat.result}.`;
            else if (combat.phase !== "player") status.textContent = `${combat.phase === "enemy" ? "Enemy" : "Neutral"} phase`;

            const log = el("details", "combat-log");
            log.open = this.state.logOpen;
            log.addEventListener("toggle", () => { this.state.logOpen = log.open; });
            log.append(el("summary", "", "Combat log"));
            const list = el("ul");
            for (const line of combat.log.slice(-LOG_LINES)) list.append(el("li", "", line));
            log.append(list);

            const boardArea = el("div", "combat-board-area");
            boardArea.append(boardWrap, bar, status);
            if (playing) for (const part of [cards, bar, foot]) part.toggleAttribute("inert", true);
            screen.append(actionsHex, header, cards, boardArea, foot, log);
            this.root.replaceChildren(screen);
            if (playing && !playbackStarted) {
                playbackStarted = true;
                rewindBoard(this.root, combat, events);
                // The board is drawn in its end state; hide the next round's intents until the replay reaches it.
                board.querySelector(".board-intents")?.setAttribute("visibility", "hidden");
                board.getBoundingClientRect();
                board.classList.add("is-playing");
                let cancelled = false;
                const skip = playEvents(this.root, events, {
                    stepMs: STEP_MS,
                    onDone: () => {
                        if (cancelled) return;
                        playing = false;
                        this.cancelPlayback = () => {};
                        draw();
                        onDone?.();
                    },
                });
                skipPlayback = skip;
                this.cancelPlayback = () => { cancelled = true; skip(); };
            }
            if (focusKey) {
                const target = [...this.root.querySelectorAll<HTMLElement | SVGElement>("[data-focus-key]")].find((node) => node.getAttribute("data-focus-key") === focusKey);
                target?.focus();
            }
        };

        draw();
        if (!playing && events.length === 0) onDone?.();
    }
}
