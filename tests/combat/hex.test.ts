import { describe, expect, it } from "vitest";
import {
    DIRECTIONS,
    boardHexes,
    directionIndex,
    hexDistance,
    hexKey,
    hexLine,
    hexToOffset,
    isOnBoard,
    neighbors,
    offsetToHex,
    rotateHex,
    sameHex,
} from "../../scripts/combat/hex";
import { createRandom, weightedPick } from "../../scripts/combat/random";

describe("offset conversion", () => {
    it("maps offset coordinates to axial", () => {
        expect(offsetToHex({ col: 0, row: 0 })).toEqual({ q: 0, r: 0 });
        expect(offsetToHex({ col: 0, row: 1 })).toEqual({ q: -1, r: 1 });
        expect(offsetToHex({ col: 3, row: 2 })).toEqual({ q: 2, r: 2 });
    });

    it("round-trips every hex of a board", () => {
        for (const hex of boardHexes(7, 5)) {
            expect(offsetToHex(hexToOffset(hex))).toEqual(hex);
        }
    });
});

describe("board shape", () => {
    it("has short even rows and long odd rows", () => {
        expect(boardHexes(7, 5).length).toBe(6 + 7 + 6 + 7 + 6);
        expect(isOnBoard(offsetToHex({ col: 6, row: 0 }), 7, 5)).toBe(false);
        expect(isOnBoard(offsetToHex({ col: 6, row: 1 }), 7, 5)).toBe(true);
    });

    it("lists hexes row-major", () => {
        const hexes = boardHexes(4, 3);
        expect(hexToOffset(hexes[0]!)).toEqual({ col: 0, row: 0 });
        expect(hexToOffset(hexes[3]!)).toEqual({ col: 0, row: 1 });
    });
});

describe("neighbors and directions", () => {
    it("lists neighbors in direction order", () => {
        const origin = { q: 0, r: 0 };
        expect(neighbors(origin)).toEqual(DIRECTIONS.map((d) => ({ q: d.q, r: d.r })));
    });

    it("places a short-row hex between two long-row hexes", () => {
        const found = neighbors(offsetToHex({ col: 0, row: 0 })).map(hexKey);
        expect(found).toContain(hexKey(offsetToHex({ col: 0, row: 1 })));
        expect(found).toContain(hexKey(offsetToHex({ col: 1, row: 1 })));
    });

    it("finds the direction index of a vector", () => {
        expect(directionIndex({ q: 0, r: 0 }, { q: 3, r: 0 })).toBe(0);
        expect(directionIndex({ q: 0, r: 0 }, { q: 0, r: 2 })).toBe(5);
        expect(directionIndex({ q: 0, r: 0 }, { q: -2, r: 0 })).toBe(3);
    });
});

describe("distance and rotation", () => {
    it("measures hex distance", () => {
        expect(hexDistance({ q: 0, r: 0 }, { q: 2, r: -1 })).toBe(2);
    });

    it("rotates clockwise by sixty degrees per step", () => {
        expect(rotateHex({ q: 1, r: 0 }, 1)).toEqual(DIRECTIONS[5]);
        const h = { q: 2, r: -1 };
        expect(sameHex(rotateHex(h, 6), h)).toBe(true);
        expect(sameHex(rotateHex(h, -6), h)).toBe(true);
    });
});

describe("hexLine", () => {
    it("includes both ends and the hexes between", () => {
        const line = hexLine({ q: 0, r: 0 }, { q: 3, r: 0 });
        expect(line.length).toBe(4);
        expect(line.slice(1, 3)).toEqual([{ q: 1, r: 0 }, { q: 2, r: 0 }]);
    });
});

describe("seeded random", () => {
    it("is deterministic for a seed", () => {
        const a = createRandom(42);
        const b = createRandom(42);
        expect([a.next(), a.next()]).toEqual([b.next(), b.next()]);
    });

    it("picks deterministically and never picks weight 0", () => {
        const items = [{ id: "a", weight: 0 }, { id: "b", weight: 1 }, { id: "c", weight: 3 }];
        const first = Array.from({ length: 50 }, (_, i) => weightedPick(items, createRandom(i)).id);
        const second = Array.from({ length: 50 }, (_, i) => weightedPick(items, createRandom(i)).id);
        expect(first).toEqual(second);
        expect(first).not.toContain("a");
    });
});
