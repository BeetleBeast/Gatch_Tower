import type { ActionPreview, ActiveCombat, CombatViewActions, Hex } from "../../shared/types";
import { sameHex } from "../hex";
import { HEX_SIZE, hexCenter } from "./board";

const SVG_NS = "http://www.w3.org/2000/svg";
const ARROW_GRADIENT_ID = "combat-arrow-gradient";
const SWORD = "\u2694";
const HAND = "\u270B";

type Commit = (unitId: string, hex: Hex, preview: ActionPreview) => void;
type Previewer = (unitId: string, hex: Hex) => ActionPreview;

/** The state machine behind drag to move. It holds no DOM, so the view owns the pointer wiring. */
export class DragController {
    private readonly previewFn: Previewer;
    private readonly commitFn: Commit;
    private dragging = false;
    private dragUnitId = "";
    private origin: Hex = { q: 0, r: 0 };
    private target: Hex | null = null;
    private lastPreview: ActionPreview | null = null;

    constructor(preview: Previewer, commit: Commit) {
        this.previewFn = preview;
        this.commitFn = commit;
    }

    public get active(): boolean { return this.dragging; }
    public get unitId(): string { return this.dragUnitId; }
    public get last(): ActionPreview | null { return this.lastPreview; }
    public get hovered(): Hex | null { return this.target; }

    public start(unitId: string, from: Hex): void {
        this.dragging = true;
        this.dragUnitId = unitId;
        this.origin = from;
        this.target = null;
        this.lastPreview = null;
    }

    /** Previews the hex under the pointer. Off the board, or over the unit's own hex, there is nothing to preview. */
    public over(hex: Hex | null): ActionPreview | null {
        if (!this.dragging) return null;
        if (!hex || sameHex(hex, this.origin)) {
            this.target = null;
            this.lastPreview = null;
            return null;
        }
        this.target = hex;
        this.lastPreview = this.previewFn(this.dragUnitId, hex);
        return this.lastPreview;
    }

    /** Commits only a valid preview; anything else snaps back and spends nothing. */
    public drop(): void {
        if (!this.dragging) return;
        const { lastPreview, target, dragUnitId } = this;
        this.cancel();
        if (lastPreview?.ok && target) this.commitFn(dragUnitId, target, lastPreview);
    }

    public cancel(): void {
        this.dragging = false;
        this.dragUnitId = "";
        this.target = null;
        this.lastPreview = null;
    }
}

/** Maps a resolved preview to the engine action it stands for. Tap and drag both end here. */
export function commitPreview(actions: CombatViewActions, combat: ActiveCombat, unitId: string, hex: Hex, preview: ActionPreview): void {
    if (preview.kind === "move") actions.onMove(unitId, hex);
    else if (preview.kind === "attack") {
        const target = combat.units.find((unit) => unit.health > 0 && sameHex(unit.position, hex));
        if (target) actions.onAttack(unitId, target.id);
    } else if (preview.kind === "shove" || preview.kind === "interact") actions.onInteract(unitId, hex);
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, className?: string): SVGElementTagNameMap[K] {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
    if (className) node.setAttribute("class", className);
    return node;
}

export function clearArrow(svg: SVGSVGElement): void {
    svg.querySelector(".board-arrow")?.replaceChildren();
}

/**
 * Draws the drag arrow on the board's arrow layer, replacing the last one. Moves follow `path`; attacks, shoves and
 * interacts go straight to `target`. The 3D look is CSS only; the gradient stops are styled there too.
 */
export function drawArrow(svg: SVGSVGElement, from: Hex, preview: ActionPreview, target?: Hex): void {
    let layer = svg.querySelector(".board-arrow");
    if (!layer) {
        layer = svgEl("g", {}, "board-arrow");
        (layer as SVGGElement).style.pointerEvents = "none";
        svg.append(layer);
    }
    layer.replaceChildren();
    const isMove = preview.kind === "move" && preview.path.length > 0;
    const end = isMove ? preview.path[preview.path.length - 1] : target ?? preview.path[preview.path.length - 1];
    if (!end) return;

    const stops = isMove ? [from, ...preview.path] : [from, end];
    const points = stops.map((hex) => hexCenter(hex, HEX_SIZE));
    const start = points[0]!;
    const tip = points[points.length - 1]!;

    const classes = ["combat-arrow", `combat-arrow--${preview.kind}`];
    if (!preview.ok) classes.push("combat-arrow--invalid");
    if (preview.threatenedBy.length > 0) classes.push("combat-arrow--threatened");
    const group = svgEl("g", {}, classes.join(" "));

    const gradient = svgEl("linearGradient", { id: ARROW_GRADIENT_ID, gradientUnits: "userSpaceOnUse", x1: start.x.toFixed(2), y1: start.y.toFixed(2), x2: tip.x.toFixed(2), y2: tip.y.toFixed(2) });
    gradient.append(svgEl("stop", { offset: "0" }, "combat-arrow-stop combat-arrow-stop--from"), svgEl("stop", { offset: "1" }, "combat-arrow-stop combat-arrow-stop--to"));
    const defs = svgEl("defs");
    defs.append(gradient);

    const line = svgEl("polyline", { points: points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" "), fill: "none" }, "combat-arrow-line");
    line.setAttribute("stroke", `url(#${ARROW_GRADIENT_ID})`);

    const prev = points[points.length - 2] ?? start;
    const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const head = [0, 1, 2].map((i) => {
        const a = angle + (i === 0 ? 0 : i === 1 ? 2.5 : -2.5);
        const len = i === 0 ? 11 : 9;
        return `${(tip.x + Math.cos(a) * len).toFixed(2)},${(tip.y + Math.sin(a) * len).toFixed(2)}`;
    }).join(" ");
    const arrowHead = svgEl("polygon", { points: head }, "combat-arrow-head");

    const glyph = preview.kind === "move" ? String(preview.path.length) : preview.kind === "attack" ? SWORD : HAND;
    const tipText = svgEl("text", { x: tip.x.toFixed(2), y: tip.y.toFixed(2), "text-anchor": "middle", "dominant-baseline": "central" }, "combat-arrow-tip");
    tipText.textContent = glyph;

    group.append(defs, line, arrowHead, tipText);
    if (!preview.ok && preview.reason) {
        const message = svgEl("text", { x: tip.x.toFixed(2), y: (tip.y - HEX_SIZE * 0.9).toFixed(2), "text-anchor": "middle" }, "combat-arrow-message");
        message.textContent = preview.reason;
        group.append(message);
    }
    layer.append(group);
}
