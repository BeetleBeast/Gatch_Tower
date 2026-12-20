import type { ActionPreview, ActiveCombat, CombatUnit, Hex } from "../../shared/types";
import { boardHexes, hexKey, hexToOffset, sameHex } from "../hex";

const SVG_NS = "http://www.w3.org/2000/svg";
const SQRT3 = Math.sqrt(3);
export const HEX_SIZE = 30;

export interface RenderBoardOptions {
    selectedUnitId: string;
    highlight?: ActionPreview;
    /** Unit ids whose intents get the `is-hot` class (a drag preview would put the unit under them). */
    hotIntentUnitIds?: readonly string[];
}

/** Pointy-top centre of `h`. Short rows (even) sit half a hex in from the long rows (odd), so the origin is the top-left corner of the board. */
export function hexCenter(h: Hex, size: number): { x: number; y: number } {
    return {
        x: SQRT3 * size * (h.q + h.r / 2 + 1),
        y: size * (1.5 * h.r + 1),
    };
}

function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, className?: string): SVGElementTagNameMap[K] {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
    if (className) el.setAttribute("class", className);
    return el;
}

function hexPoints(center: { x: number; y: number }, size: number): string {
    const points: string[] = [];
    for (let i = 0; i < 6; i += 1) {
        const angle = (Math.PI / 180) * (60 * i - 30);
        points.push(`${(center.x + size * Math.cos(angle)).toFixed(2)},${(center.y + size * Math.sin(angle)).toFixed(2)}`);
    }
    return points.join(" ");
}

function marker(h: Hex, size: number, className: string): SVGPolygonElement {
    const poly = svgEl("polygon", { points: hexPoints(hexCenter(h, size), size * 0.82) }, className);
    poly.style.pointerEvents = "none";
    return poly;
}

export function token(unit: CombatUnit, size: number, selected: boolean): SVGGElement {
    const { x, y } = hexCenter(unit.position, size);
    const g = svgEl("g", { transform: `translate(${x.toFixed(2)} ${y.toFixed(2)})` }, `token token--${unit.side}${selected ? " token--selected" : ""}`);
    g.setAttribute("data-unit-id", unit.id);
    g.setAttribute("data-max-hp", String(unit.maxHealth));
    // Player-side tokens take pointer events so a drag can start on them; everything else is hit-tested through the hex below.
    g.style.pointerEvents = unit.side === "player" ? "auto" : "none";
    const title = svgEl("title");
    title.textContent = `${unit.name}: ${unit.health} / ${unit.maxHealth} HP`;
    const radius = size * 0.55;
    const label = svgEl("text", { "text-anchor": "middle", "dominant-baseline": "central", y: -2 }, "token-label");
    label.textContent = unit.name.charAt(0).toUpperCase();
    const barWidth = size * 1.1;
    const ratio = unit.maxHealth > 0 ? Math.max(0, Math.min(1, unit.health / unit.maxHealth)) : 0;
    g.append(
        title,
        svgEl("circle", { r: radius }, "token-body"),
        label,
        svgEl("rect", { x: -barWidth / 2, y: radius + 2, width: barWidth, height: 4 }, "token-hp-back"),
        svgEl("rect", { x: -barWidth / 2, y: radius + 2, width: (barWidth * ratio).toFixed(2), height: 4 }, "token-hp"),
    );
    return g;
}

const center = (h: Hex): { x: number; y: number } => hexCenter(h, HEX_SIZE);

/** Marks the intents of `unitIds` hot and the rest cold, without redrawing the board. */
export function setHotIntents(svg: SVGSVGElement, unitIds: readonly string[]): void {
    for (const node of svg.querySelectorAll(".intent")) {
        node.classList.toggle("is-hot", unitIds.includes(node.getAttribute("data-intent-unit") ?? ""));
    }
}

function intentLayer(combat: ActiveCombat, hotIds: readonly string[]): SVGGElement {
    const layer = svgEl("g", {}, "board-intents");
    layer.style.pointerEvents = "none";
    for (const intent of combat.intents) {
        const unit = combat.units.find((u) => u.id === intent.unitId && u.health > 0);
        if (!unit) continue;
        const group = svgEl("g", { "data-intent-unit": intent.unitId }, `intent${hotIds.includes(intent.unitId) ? " is-hot" : ""}`);
        const from = center(unit.position);
        if (intent.moveTo && !sameHex(intent.moveTo, unit.position)) {
            group.append(svgEl("line", { x1: from.x.toFixed(2), y1: from.y.toFixed(2), x2: center(intent.moveTo).x.toFixed(2), y2: center(intent.moveTo).y.toFixed(2) }, "intent-path"));
        }
        for (const tile of intent.strikeTiles) {
            const c = center(tile);
            const strike = svgEl("g", {}, "intent-strike");
            strike.append(svgEl("polygon", { points: hexPoints(c, HEX_SIZE * 0.86) }, "intent-outline"));
            const damage = svgEl("text", { x: c.x.toFixed(2), y: (c.y + HEX_SIZE * 0.45).toFixed(2), "text-anchor": "middle" }, "intent-damage");
            damage.textContent = String(intent.tileDamage);
            strike.append(damage);
            group.append(strike);
        }
        if (intent.strikeUnit) {
            const target = combat.units.find((u) => u.id === intent.strikeUnit?.targetId && u.health > 0);
            if (target) {
                const origin = center(intent.moveTo ?? unit.position);
                const to = center(target.position);
                group.append(svgEl("line", { x1: origin.x.toFixed(2), y1: origin.y.toFixed(2), x2: to.x.toFixed(2), y2: to.y.toFixed(2) }, "intent-line"));
                const damage = svgEl("text", { x: to.x.toFixed(2), y: (to.y - HEX_SIZE * 0.6).toFixed(2), "text-anchor": "middle" }, "intent-damage");
                damage.textContent = String(intent.strikeUnit.damage);
                group.append(damage);
            }
        }
        const badgeAt = intent.strikeTiles[0] ? center(intent.strikeTiles[0]) : intent.moveTo ? center(intent.moveTo) : from;
        const badge = svgEl("g", { transform: `translate(${(badgeAt.x - HEX_SIZE * 0.55).toFixed(2)} ${(badgeAt.y - HEX_SIZE * 0.55).toFixed(2)})` }, "intent-badge");
        const label = svgEl("text", { "text-anchor": "middle", "dominant-baseline": "central" }, "intent-badge-label");
        label.textContent = String(intent.order);
        badge.append(svgEl("circle", { r: 8 }, "intent-badge-body"), label);
        group.append(badge);
        layer.append(group);
    }
    return layer;
}

function describeHex(combat: ActiveCombat, hex: Hex): string {
    const { col, row } = hexToOffset(hex);
    const contents: string[] = [];
    const unit = combat.units.find((u) => u.health > 0 && u.position.q === hex.q && u.position.r === hex.r);
    if (unit) contents.push(unit.name);
    if (combat.obstacles.some((o) => o.cells.some((c) => c.q === hex.q && c.r === hex.r))) contents.push("obstacle");
    for (const hazard of combat.hazards) if (hazard.position.q === hex.q && hazard.position.r === hex.r) contents.push(hazard.kind);
    return `Row ${row + 1}, column ${col + 1}${contents.length ? `: ${contents.join(", ")}` : ""}`;
}

/** Draws the hex board: tiles, terrain, hazards and unit tokens. Tiles carry `data-q`/`data-r` for hit-testing. */
export function renderBoard(combat: ActiveCombat, options: RenderBoardOptions): SVGSVGElement {
    const size = HEX_SIZE;
    const width = SQRT3 * size * combat.cols;
    const height = size * (1.5 * (combat.rows - 1) + 2);
    const svg = svgEl("svg", {
        viewBox: `-2 -2 ${(width + 4).toFixed(2)} ${(height + 4).toFixed(2)}`,
        role: "group",
        "aria-label": `${combat.cols} by ${combat.rows} hex battlefield`,
    }, "combat-board");

    const highlighted = new Set((options.highlight?.path ?? []).map(hexKey));
    const tiles = svgEl("g", {}, "board-tiles");
    for (const hex of boardHexes(combat.cols, combat.rows)) {
        const poly = svgEl("polygon", { points: hexPoints(hexCenter(hex, size), size) }, `hex${highlighted.has(hexKey(hex)) ? " hex--path" : ""}`);
        poly.setAttribute("tabindex", "0");
        poly.setAttribute("role", "button");
        poly.setAttribute("aria-label", describeHex(combat, hex));
        poly.setAttribute("data-focus-key", `hex:${hexKey(hex)}`);
        poly.setAttribute("data-q", String(hex.q));
        poly.setAttribute("data-r", String(hex.r));
        // Tiles have no fill, and a browser skips unpainted SVG areas when hit-testing; "all" keeps the whole hex clickable.
        poly.style.pointerEvents = "all";
        tiles.append(poly);
    }
    svg.append(tiles);

    const terrain = svgEl("g", {}, "board-terrain");
    for (const hazard of combat.hazards) {
        terrain.append(marker(hazard.position, size, `hazard hazard--${hazard.kind}`));
    }
    for (const obstacle of combat.obstacles) {
        for (const cell of obstacle.cells) terrain.append(marker(cell, size, `obstacle${obstacle.pushable ? " obstacle--pushable" : ""}`));
        if (obstacle.moving) terrain.append(marker(obstacle.moving.next, size, "obstacle-next"));
    }
    svg.append(terrain);
    svg.append(intentLayer(combat, options.hotIntentUnitIds ?? []));

    const tokens = svgEl("g", {}, "board-tokens");
    for (const unit of combat.units) {
        if (unit.health > 0) tokens.append(token(unit, size, unit.id === options.selectedUnitId));
    }
    svg.append(tokens);
    const arrow = svgEl("g", {}, "board-arrow");
    arrow.style.pointerEvents = "none";
    svg.append(arrow);
    return svg;
}
