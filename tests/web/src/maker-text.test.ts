// What a maker wrote, drawn as they meant it and never as markup.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { makerBlocks } from "@openproduct-web/app/ui/maker-blocks";

const __dirname = dirname(fileURLToPath(import.meta.url));

describe("a maker's own words", () => {
  it("read a list as a list and bold as bold, with no marks left over", () => {
    const blocks = makerBlocks("What it is.\n\n- **Build:** in the console.\n- **Run:** anywhere.\n\nThe end.");
    expect(blocks.map((block) => block.kind)).toEqual(["lines", "nodes", "lines"]);
    expect(blocks[1]).toMatchObject({
      nodes: [
        {
          kind: "list",
          ordered: false,
          children: [
            { kind: "listitem", children: [{ kind: "strong", children: [{ kind: "text", value: "Build:" }] }, { kind: "text", value: " in the console." }] },
            { kind: "listitem" },
          ],
        },
      ],
    });
    expect(JSON.stringify(blocks)).not.toContain("**");
  });

  it("keep the line breaks the maker typed", () => {
    expect(makerBlocks("One line.\r\nAnother line.")).toEqual([
      { kind: "lines", lines: [[{ kind: "text", value: "One line." }], [{ kind: "text", value: "Another line." }]] },
    ]);
  });

  it("are never markup or a script's address, whatever they hold", () => {
    const blocks = makerBlocks("<img src=x onerror=alert(1)>\n\n- <script>alert(1)</script>\n\n[x](javascript:alert(1))");
    expect(JSON.stringify(blocks)).not.toContain('"kind":"link"');
    expect(blocks[0]).toEqual({ kind: "lines", lines: [[{ kind: "text", value: "<img src=x onerror=alert(1)>" }]] });
    const drawn = readFileSync(resolve(__dirname, "../../../web/src/app/ui/maker-text.tsx"), "utf-8");
    expect(drawn).not.toContain("dangerouslySetInnerHTML");
  });

  it("keep a code block whole across blank lines", () => {
    expect(JSON.stringify(makerBlocks("Run:\n\n```\na\n\nb\n```"))).toContain(JSON.stringify({ kind: "codeblock", value: "a\n\nb" }));
  });
});
