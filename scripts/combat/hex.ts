import type { Hex, OffsetCoord } from "../shared/types";

export type { Hex, OffsetCoord };

/** E, NE, NW, W, SW, SE. */
export const DIRECTIONS: readonly Hex[] = [
    { q: 1, r: 0 },
    { q: 1, r: -1 },
    { q: 0, r: -1 },
    { q: -1, r: 0 },
    { q: -1, r: 1 },
    { q: 0, r: 1 },
];

export function offsetToHex({ col, row }: OffsetCoord): Hex {
    return { q: col - Math.floor((row + 1) / 2), r: row };
}

export function hexToOffset({ q, r }: Hex): OffsetCoord {
    return { col: q + Math.floor((r + 1) / 2), row: r };
}

export function addHex(a: Hex, b: Hex): Hex {
    return { q: a.q + b.q, r: a.r + b.r };
}

export function subHex(a: Hex, b: Hex): Hex {
    return { q: a.q - b.q, r: a.r - b.r };
}

export function sameHex(a: Hex, b: Hex): boolean {
    return a.q === b.q && a.r === b.r;
}

export function hexKey(h: Hex): string {
    return `${h.q},${h.r}`;
}

export function hexDistance(a: Hex, b: Hex): number {
    const dq = a.q - b.q;
    const dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function neighbors(h: Hex): Hex[] {
    return DIRECTIONS.map((d) => addHex(h, d));
}

/** Rotates around the origin, 60 degrees clockwise per step. */
export function rotateHex(h: Hex, steps: number): Hex {
    const turns = ((steps % 6) + 6) % 6;
    let q = h.q;
    let r = h.r;
    for (let i = 0; i < turns; i += 1) {
        // cube (q, r, s) -> (-r, -s, -q)
        const s = -q - r;
        const nextQ = -r;
        const nextR = -s;
        q = nextQ;
        r = nextR;
    }
    return { q: q + 0, r: r + 0 };
}

/** Index of the direction whose unit step best matches the vector from to to. Ties go to the lower index. */
export function directionIndex(from: Hex, to: Hex): number {
    const d = subHex(to, from);
    // Pointy-top pixel space, so "best match" is the true angular match.
    const x = Math.sqrt(3) * (d.q + d.r / 2);
    const y = 1.5 * d.r;
    let best = 0;
    let bestDot = -Infinity;
    DIRECTIONS.forEach((dir, index) => {
        const dot = Math.sqrt(3) * (dir.q + dir.r / 2) * x + 1.5 * dir.r * y;
        if (dot > bestDot + 1e-9) {
            bestDot = dot;
            best = index;
        }
    });
    return best;
}

export function hexLine(a: Hex, b: Hex): Hex[] {
    const distance = hexDistance(a, b);
    const result: Hex[] = [];
    for (let i = 0; i <= distance; i += 1) {
        const t = distance === 0 ? 0 : i / distance;
        const q = a.q + 1e-6 + (b.q - a.q) * t;
        const r = a.r + 1e-6 + (b.r - a.r) * t;
        const s = -a.q - a.r - 2e-6 + (-(b.q + b.r) + (a.q + a.r)) * t;
        result.push(roundCube(q, r, s));
    }
    return result;
}

function roundCube(q: number, r: number, s: number): Hex {
    let rq = Math.round(q);
    let rr = Math.round(r);
    const rs = Math.round(s);
    const dq = Math.abs(rq - q);
    const dr = Math.abs(rr - r);
    const ds = Math.abs(rs - s);
    if (dq > dr && dq > ds) rq = -rr - rs;
    else if (dr > ds) rr = -rq - rs;
    return { q: rq + 0, r: rr + 0 };
}

function rowLength(row: number, cols: number): number {
    return row % 2 === 0 ? cols - 1 : cols;
}

export function isOnBoard(h: Hex, cols: number, rows: number): boolean {
    if (h.r < 0 || h.r >= rows) return false;
    const { col } = hexToOffset(h);
    return col >= 0 && col < rowLength(h.r, cols);
}

export function boardHexes(cols: number, rows: number): Hex[] {
    const result: Hex[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < rowLength(row, cols); col += 1) {
            result.push(offsetToHex({ col, row }));
        }
    }
    return result;
}
