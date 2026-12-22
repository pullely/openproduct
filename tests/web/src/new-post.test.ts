// A new post from Home, and the picture on it.
//
// The pop-up asks for the few blocks that make a post. What a post may hold is
// the contract's to say and core's to check again; what is pinned here is that
// a maker hears about a problem in plain words, beside the field, before
// anything is sent, and that nothing goes out half done.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  MEDIA_MAX_BYTES,
  MEDIA_MIN_HEIGHT,
  MEDIA_MIN_WIDTH,
  MEDIA_REFUSALS,
  mediaShapeRefusal,
  postBlockSpec,
  validatePostBlocks,
} from "@openproduct/contracts";

import { ALT_NEEDED, QUICK_KINDS, quickBlocks, quickFields, quickLimit, quickProblems, type QuickKind } from "@openproduct-web/app/feed/new-post";
import { PICTURE_TYPES, fileRefusal } from "@openproduct-web/app/posts/picture";
import { sendPost } from "@openproduct-web/app/posts/send-post";

const __dirname = dirname(fileURLToPath(import.meta.url));
const APP_DIR = resolve(__dirname, "../../../web/src/app");
const code = (file: string) =>
  readFileSync(resolve(APP_DIR, file), "utf-8")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

/** A post of each kind that can go out. */
const GOOD: Record<QuickKind, Record<string, string>> = {
  feature: { feature: "Exports", what: "Save any list as a file.", try: "example.com/try" },
  version: { version: "v0.3.0", added: "Exports\nA faster list" },
  idea: { problem: "Nobody can find the old posts.", who: "Anyone with a long feed" },
};

describe("the questions are the catalogue's blocks", () => {
  it("every field fills a block its kind has, up to that block's own limit", () => {
    for (const { kind, fields } of QUICK_KINDS) {
      expect(quickFields(kind)).toBe(fields);
      for (const { block, label } of fields) {
        const spec = postBlockSpec(kind, block);
        expect([kind, block, spec !== undefined && spec !== null]).toEqual([kind, block, true]);
        expect([kind, block, quickLimit(kind, block)]).toEqual([kind, block, spec!.limit]);
        expect(label.length).toBeGreaterThan(0);
      }
    }
  });

  it("answering them is enough to publish: no kind needs a block the pop-up does not ask for", () => {
    for (const { kind } of QUICK_KINDS) {
      expect([kind, quickProblems(kind, GOOD[kind])]).toEqual([kind, {}]);
      expect([kind, validatePostBlocks(kind, quickBlocks(kind, GOOD[kind]))]).toEqual([kind, []]);
    }
  });
});

describe("what was typed becomes the post's blocks", () => {
  it("trimmed, in the catalogue's order, with the empty ones left out", () => {
    expect(quickBlocks("feature", { for: "  ", what: " Saves a list. ", feature: "Exports" })).toEqual([
      { block: "feature", value: "Exports" },
      { block: "what", value: "Saves a list." },
    ]);
    expect(quickBlocks("version", { version: "v1", added: "One\r\nTwo" })).toEqual([
      { block: "version", value: "v1" },
      { block: "added", value: "One\nTwo" },
    ]);
    // What was typed for another kind is not carried into this one.
    expect(quickBlocks("idea", { feature: "Exports", problem: "Old posts" })).toEqual([{ block: "problem", value: "Old posts" }]);
  });

  it("an address typed the way people say it becomes the link it means", () => {
    const tried = (value: string) => quickBlocks("feature", { try: value }).find((entry) => entry.block === "try")?.value;
    expect(tried("yourproduct.com")).toBe("https://yourproduct.com");
    expect(tried("https://yourproduct.com/a")).toBe("https://yourproduct.com/a");
    expect(tried("http://yourproduct.com")).toBe("http://yourproduct.com");
  });
});

describe("a problem is said before anything is sent", () => {
  it("a question that has to be answered says so, by name", () => {
    expect(quickProblems("feature", {})).toMatchObject({ feature: "Fill this in to go on.", what: "Fill this in to go on." });
    expect(Object.keys(quickProblems("feature", {}))).not.toContain("for");
    expect(quickProblems("version", { added: "One" })).toMatchObject({ version: "Fill this in to go on." });
    expect(quickProblems("idea", { problem: "   " })).toMatchObject({ problem: "Fill this in to go on." });
  });

  it("an answer over its limit is caught here", () => {
    const over = "x".repeat(quickLimit("feature", "feature") + 1);
    expect(Object.keys(quickProblems("feature", { ...GOOD.feature, feature: over }))).toEqual(["feature"]);
  });

  it("something that is not a web address is refused, and never becomes a link", () => {
    for (const bad of ["our site", "yourproduct", "javascript:alert(1)", "https://", "data:text/html,x"]) {
      expect([bad, quickProblems("feature", { ...GOOD.feature, try: bad }).try]).toEqual([bad, "Use a web address, like yourproduct.com."]);
    }
  });
});

describe("a picture is checked before it is uploaded", () => {
  const file = (over: Partial<Pick<File, "name" | "type" | "size">> = {}) => ({ name: "shot.png", type: "image/png", size: 1000, ...over });

  it("a PNG, a JPG and a WebP are taken, up to the gateway's own limit", () => {
    for (const type of PICTURE_TYPES) expect([type, fileRefusal(file({ type }))]).toEqual([type, null]);
    expect(fileRefusal(file({ size: MEDIA_MAX_BYTES }))).toBeNull();
  });

  it("the wrong type is refused by name, with what to pick instead", () => {
    for (const [name, type] of [
      ["clip.gif", "image/gif"],
      ["logo.svg", "image/svg+xml"],
      ["notes.pdf", "application/pdf"],
      ["unknown", ""],
    ] as const) {
      expect(fileRefusal(file({ name, type }))).toBe(`${name} can't be used. Pick a PNG, JPG or WebP image.`);
    }
  });

  it("one that is too big says how big it is and how big it may be", () => {
    expect(fileRefusal(file({ size: 7.4 * 1024 * 1024 }))).toBe("shot.png is 7.4 MB. Pick one up to 5 MB.");
    expect(fileRefusal(file({ size: MEDIA_MAX_BYTES + 1 }))).not.toBeNull();
    // The number in the words is the gateway's.
    expect(MEDIA_MAX_BYTES).toBe(5 * 1024 * 1024);
  });

  it("one that is too small to draw is refused with the gateway's own sentence", () => {
    expect(mediaShapeRefusal("gallery", MEDIA_MIN_WIDTH, MEDIA_MIN_HEIGHT)).toBeNull();
    expect(mediaShapeRefusal("gallery", MEDIA_MIN_WIDTH - 1, MEDIA_MIN_HEIGHT)).toBe("too_small");
    expect(mediaShapeRefusal("gallery", MEDIA_MIN_WIDTH, MEDIA_MIN_HEIGHT - 1)).toBe("too_small");
    expect(MEDIA_REFUSALS.too_small).toContain(`${MEDIA_MIN_WIDTH}`);
    const open = code("posts/picture.ts");
    expect(open).toContain('mediaShapeRefusal("gallery", width, height)');
    expect(open).toContain("return { error: MEDIA_REFUSALS[shape] };");
    // The field says it, to a screen reader too.
    expect(code("posts/picture-field.tsx")).toMatch(/<p role="alert" id=\{`\$\{id\}-error`\}/);
  });

  it("does not go out without a description, for the reader who cannot see it", () => {
    expect(ALT_NEEDED).toBe("Say in a few words what the image shows.");
    const dialog = code("feed/new-post-dialog.tsx");
    expect(dialog).toContain('if (draft.picture && draft.alt.trim() === "") found.alt = ALT_NEEDED;');
    // The first problem takes the focus, and the post is not shown for a last look.
    expect(dialog).toMatch(/if \(first\) \{[\s\S]*?\.focus\(\);\s*return;\s*\}/);
    const field = code("posts/picture-field.tsx");
    expect(field).toContain("<label htmlFor={`${id}-alt`}");
    expect(field).toContain("aria-invalid={altError ? true : undefined}");
    expect(field).toContain("aria-describedby={altError ? `${id}-alt-error` : undefined}");
    // A picture that is swapped is described again.
    expect(dialog).toMatch(/change\(\{ picture, alt: "" \}\)/);
  });
});

describe("sending is words, then picture, then publish", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  const DRAFT = "ppo_1";
  /** A gateway that says yes unless told otherwise, and what it was asked. */
  function gateway(refuse: (step: string) => boolean = () => false): string[] {
    const steps: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).split("?")[0]!;
      const step = path.endsWith("/image")
        ? init?.method === "DELETE"
          ? "remove picture"
          : "picture"
        : (JSON.parse(String(init?.body)) as { intent: string }).intent;
      steps.push(step);
      return refuse(step)
        ? new Response(JSON.stringify({ error: { message: "No." } }), { status: 422 })
        : new Response(JSON.stringify({ data: { post: { id: DRAFT } } }), { status: 200 });
    }) as typeof fetch;
    return steps;
  }
  const words = { kind: "feature" as const, blocks: quickBlocks("feature", GOOD.feature) };
  const picture = { blob: new Blob(["x"], { type: "image/png" }), alt: "The list" };

  it("in that order, and with no picture it is two steps", async () => {
    let steps = gateway();
    expect((await sendPost("ackstack", { ...words, picture })).kind).toBe("ok");
    expect(steps).toEqual(["create", "picture", "publish"]);
    steps = gateway();
    await sendPost("ackstack", { ...words, picture: null });
    expect(steps).toEqual(["create", "publish"]);
  });

  it("a picture that fails stops the post, and trying again goes on with the same draft", async () => {
    let steps = gateway((step) => step === "picture");
    const failed = await sendPost("ackstack", { ...words, picture });
    expect(failed).toMatchObject({ kind: "failed", draft: DRAFT });
    expect(steps).toEqual(["create", "picture"]);
    steps = gateway();
    await sendPost("ackstack", { ...words, picture }, DRAFT);
    expect(steps).toEqual(["picture", "publish"]);
  });

  it("a picture taken off after a failed try is taken off the draft too", async () => {
    // The first try put the picture on the draft and could not publish it.
    // The maker removes it and posts again: what goes out is what they see.
    const steps = gateway();
    await sendPost("ackstack", { ...words, picture: null }, DRAFT);
    expect(steps).toEqual(["remove picture", "publish"]);
  });
});

describe("the picture on the card", () => {
  const card = code("posts/post-card.tsx");

  it("carries the crew's own description and its size, so nothing moves when it loads", () => {
    const picture = card.slice(card.indexOf("function PostPicture("), card.indexOf("function FactLine("));
    expect(picture).toContain("alt={shown.alt}");
    expect(picture).toContain("width={shown.width}");
    expect(picture).toContain("height={shown.height}");
    expect(picture).toContain('loading="lazy"');
    // One tall screenshot cannot take the page.
    expect(picture).toContain("max-h-[420px]");
  });

  it("is drawn on every kind the pop-up makes", () => {
    for (const body of ["FeatureBody", "VersionBody", "IdeaBody"]) {
      const at = card.indexOf(`function ${body}(`);
      const next = card.indexOf("\nfunction ", at + 1);
      expect([body, card.slice(at, next).includes("<PostPicture post={post} picture={picture} />")]).toEqual([body, true]);
    }
  });
});
