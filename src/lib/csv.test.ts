import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("quotes commas and quotes, and neutralises spreadsheet formulas", () => {
    expect(
      toCsv(
        ["Name", "Calls"],
        [
          ['Fiori, "Cucina"', 4],
          ["=HYPERLINK(1)", null],
          ["+61390001111", -2],
        ],
      ),
    ).toBe('Name,Calls\r\n"Fiori, ""Cucina""",4\r\n\'=HYPERLINK(1),\r\n\'+61390001111,-2');
  });
});
