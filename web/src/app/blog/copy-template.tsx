"use client";

import * as React from "react";

/**
 * A template in a guide: the whole text, wrapped so nothing scrolls sideways,
 * with Copy as a convenience (the rule `CopyField` states: the text is
 * selectable, so a refused clipboard takes nothing away).
 */
export function CopyTemplate({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <figure className="m-0 mt-4 overflow-hidden rounded-[14px] bg-well">
      <figcaption className="flex items-center justify-between gap-3 py-1.5 pl-4 pr-1.5 text-[14px] font-medium text-foreground">
        {label}
        <button
          type="button"
          onClick={() => {
            void (async () => {
              try {
                await navigator.clipboard.writeText(text);
                setCopied(true);
              } catch {
                // The text is selectable right below this button.
              }
            })();
          }}
          aria-label={copied ? `Copied: ${label}` : `Copy: ${label}`}
          className="tap inline-flex h-[30px] shrink-0 items-center rounded-full border border-border-strong bg-card px-3 text-[13px] font-medium text-foreground transition-colors hover:border-faint focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </figcaption>
      <pre className="m-0 whitespace-pre-wrap break-words px-4 pb-4 pt-1 font-mono text-[13px] leading-[1.6] text-copy">{text}</pre>
    </figure>
  );
}
