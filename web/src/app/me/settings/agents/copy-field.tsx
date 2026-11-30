"use client";

import * as React from "react";

/**
 * A value to copy: selectable text first, Copy as a convenience (the install
 * line's rule — a page that offers only a button has taken the value away from
 * anybody whose clipboard was refused).
 */
export function CopyField({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1400);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <div className="flex items-center justify-between gap-3 rounded-[14px] bg-well py-1 pl-3 pr-1">
      <code
        role="region"
        aria-label={label}
        tabIndex={0}
        className="min-w-0 flex-1 select-all overflow-x-auto whitespace-pre py-1 font-mono text-[13px] leading-[1.6] text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        data-copy-value
      >
        {value}
      </code>
      <button
        type="button"
        onClick={() => {
          void (async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
            } catch {
              // The value is selectable text beside this button.
            }
          })();
        }}
        aria-live="polite"
        className="tap inline-flex h-[30px] shrink-0 items-center rounded-full border-0 bg-transparent px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
