import { describe, expect, it } from "vitest";
import { splitTextLines } from "../../scripts/text/formatting";

describe("splitTextLines", () => {
    it("splits newline-delimited text into separately rendered lines", () => {
        expect(splitTextLines("First line\nSecond line", true)).toEqual([
            "First line",
            "Second line",
        ]);
    });

    it("flattens newlines inside arrays of authored lines", () => {
        expect(splitTextLines(["First\ncontinued", "Second"], true)).toEqual([
            "First",
            "continued",
            "Second",
        ]);
    });

    it("preserves newlines in one element when separate line elements are disabled", () => {
        expect(splitTextLines(["First\ncontinued", "Second"], false)).toEqual([
            "First\ncontinued\nSecond",
        ]);
    });
});

describe("long lines", () => {
    const long = "a b c d e f g h i j k l m n o p q r s t u,";

    it("breaks after a comma or full stop once a line has twenty spaces", () => {
        expect(splitTextLines(`${long} then more. And more.`, true)).toEqual([`${long}\nthen more. And more.`]);
    });

    it("does not break short sentences or add a break at the very end", () => {
        expect(splitTextLines("Short, and. Sweet.", true)).toEqual(["Short, and. Sweet."]);
        expect(splitTextLines(long, true)).toEqual([long]);
    });
});
