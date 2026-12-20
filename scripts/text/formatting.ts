export function splitTextLines(text: string | string[], separateElements: boolean): string[] {
    const lines = (Array.isArray(text) ? text : [text])
        .flatMap((line) => line.split("\n"))
        .map(breakLongLine);

    return separateElements ? lines : [lines.join("\n")];
}

/** A long line breaks after a comma or full stop once it has this many spaces. */
const SPACES_PER_LINE = 20;

function breakLongLine(line: string): string {
    let result = "";
    let spaces = 0;

    for (let index = 0; index < line.length; index += 1) {
        const character = line[index]!;
        result += character;

        if (character === " ") spaces += 1;
        else if (spaces >= SPACES_PER_LINE && (character === "." || character === ",")
            && line[index + 1] === " " && index + 2 < line.length) {
            result += "\n";
            index += 1;
            spaces = 0;
        }
    }

    return result;
}
