// Work done while a page sits idle (RD-6), and when not to do it.
//
// Reading ahead costs the reader's data, not ours. So it waits until the page
// has loaded and the browser is idle, and it does not happen at all for
// somebody who asked their browser to save data or whose connection is slow:
// there the next page loads when it is asked for, as it always did.

interface Connection {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

/** Whether this reader's connection should be spared anything not asked for. */
export function sparing(connection: Connection | undefined = connectionOf()): boolean {
  if (!connection) return false;
  return connection.saveData === true || /(^|-)2g$|^3g$/.test(connection.effectiveType ?? "");
}

function connectionOf(): Connection | undefined {
  return typeof navigator === "undefined" ? undefined : (navigator as Navigator & { connection?: Connection }).connection;
}

/** Runs `work` once the page has loaded and the browser has nothing better to
 *  do; never for a reader being spared. Returns its cancel. */
export function whenIdle(work: () => void): () => void {
  if (typeof window === "undefined" || sparing()) return () => {};
  let cancelled = false;
  let handle: number | null = null;
  const run = () => {
    if (!cancelled) work();
  };
  const wait = () => {
    if (cancelled) return;
    // Safari has no requestIdleCallback; a short pause after load is close.
    if (typeof window.requestIdleCallback === "function") handle = window.requestIdleCallback(run, { timeout: 3000 });
    else handle = window.setTimeout(run, 600);
  };
  if (document.readyState === "complete") wait();
  else window.addEventListener("load", wait, { once: true });
  return () => {
    cancelled = true;
    window.removeEventListener("load", wait);
    if (handle === null) return;
    if (typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(handle);
    else window.clearTimeout(handle);
  };
}
