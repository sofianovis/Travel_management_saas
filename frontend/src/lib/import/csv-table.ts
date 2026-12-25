/**
 * Reads a CSV file: lists exported by this application, by Excel or by another
 * program. The separator is the one the first line uses most (Excel writes ";"
 * on a computer in French). Text in quotes may hold separators and new lines.
 */
export function parseCsv(text: string): string[][] {
  const separator = separatorOf(text);
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    rows.at(-1)!.push(cell);
    cell = "";
  };
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"')
        cell += text[++i]; // "" inside quotes is one quote
      else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (char === separator) {
      endCell();
    } else if (char === "\n") {
      endCell();
      rows.push([]);
    } else if (char !== "\r") {
      cell += char;
    }
  }
  endCell();
  // The new line that ends the file is not an empty person.
  if (rows.at(-1)!.length === 1 && rows.at(-1)![0] === "") rows.pop();
  return rows;
}

function separatorOf(text: string): string {
  const firstLine =
    text
      .replace(/"[^"]*"/g, "")
      .split("\n")
      .find((line) => line.trim() !== "") ?? "";
  const count = (separator: string) => firstLine.split(separator).length;
  return [";", ",", "\t"].reduce((best, separator) => (count(separator) > count(best) ? separator : best));
}

/** UTF-8, or the Windows code page of Arabic computers (which also has the French accents). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1256").decode(bytes);
  }
}
