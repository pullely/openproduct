// The pages this tab has been on, in order (RD-5): what "Back" on a product
// page needs to name where the reader came from and to go there.
//
// IN MEMORY ONLY, and only the paths the router landed on. A reload starts it
// again, and the back link then goes to Products like the server drew it.
//
// WHY COUNT STEPS AND NOT PUSH THE ADDRESS. The browser restores a list's
// scroll position on a step back through history and not on a new visit, and
// a reader who came down forty cards wants the forty-first.

export interface TrailSection {
  readonly path: string;
  readonly label: string;
}

/** The lists a product is opened from. */
export const TRAIL_SECTIONS: readonly TrailSection[] = [
  { path: "/", label: "Home" },
  { path: "/products", label: "Products" },
  { path: "/help-wanted", label: "Help wanted" },
];

const TRAIL_LIMIT = 50;

/** The trail after landing on `path`: a step back drops what is after it. */
export function trailAfter(trail: readonly string[], path: string, stepped: boolean): readonly string[] {
  if (trail[trail.length - 1] === path) return trail;
  if (stepped) {
    const at = trail.lastIndexOf(path);
    if (at !== -1) return trail.slice(0, at + 1);
    return [path];
  }
  return [...trail, path].slice(-TRAIL_LIMIT);
}

/** Which list a path belongs to: `/products/on-stage` is Products. */
export function sectionOfPath(path: string): TrailSection | null {
  return (
    TRAIL_SECTIONS.find((section) =>
      section.path === "/" ? path === "/" || path.startsWith("/feed/") : path === section.path || path.startsWith(`${section.path}/`),
    ) ?? null
  );
}

/**
 * The list behind the page, and how many steps back it is. Only through pages
 * of this one product: a reader who went from a list to a product, on to a
 * person and then here did not come from the list.
 */
export function listBehind(trail: readonly string[], slug: string): { section: TrailSection; steps: number } | null {
  for (let at = trail.length - 2; at >= 0; at -= 1) {
    const path = trail[at]!;
    const section = sectionOfPath(path);
    if (section) return { section, steps: trail.length - 1 - at };
    if (path !== `/${slug}` && !path.startsWith(`/${slug}/`)) return null;
  }
  return null;
}

let current: readonly string[] = [];
let stepped = false;

/** The browser went back or forward; the next landing is that. */
export function trailStepped(): void {
  stepped = true;
}

export function trailLanded(path: string): void {
  current = trailAfter(current, path, stepped);
  stepped = false;
}

export function trail(): readonly string[] {
  return current;
}
