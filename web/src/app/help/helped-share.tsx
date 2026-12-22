"use client";

import * as React from "react";
import { askShareLinks, askShareText, type HelpItem, type MyAskReply } from "@openproduct/contracts";

import { askCredited, askShareable } from "../[slug]/asks/ask-reply-view";
import { siteOrigin } from "../../lib/platform";
import { shareAddress } from "../ui/share-subject";
import { TEXTAREA } from "../ui/design";
import { BTN_PRIMARY, BTN_SOFT, FOCUS } from "../ui/design-core";

/**
 * The post a helper can share, folded under the thank-you: already written,
 * theirs to edit, and it says THAT they helped, never what they wrote (the
 * reply is the crew's alone). "Credited contributor" is only ever the text
 * once the crew accepted and the helper agreed to be named (`askShareText`).
 */
export function HelpedShare({ item, mine }: { item: HelpItem; mine: MyAskReply | null }) {
  const credited = mine !== null && askCredited(mine);
  const tag = item.tag;
  const origin = siteOrigin();
  const url = shareAddress(origin ?? "", `/${item.product.slug}`);
  const written = React.useMemo(
    () =>
      tag === null
        ? ""
        : askShareText({ slug: item.product.slug, tagline: item.product.tagline, tag, url, credited: credited ? { creditLine: item.title } : null }),
    [item, tag, url, credited],
  );
  const [text, setText] = React.useState(written);
  const [copied, setCopied] = React.useState(false);
  // The claim changed (the crew accepted and the helper agreed): the text
  // follows, since the words before it said less than is now true.
  React.useEffect(() => setText(written), [written]);
  const field = React.useId();
  if (origin === null || mine === null || !askShareable(mine) || tag === null) return null;
  const links = askShareLinks(text);
  const button = `cursor-pointer border-0 no-underline ${FOCUS}`;
  return (
    <details data-helped-share className="w-full text-left">
      <summary className={`mx-auto flex min-h-[44px] w-fit cursor-pointer items-center text-[14px] font-semibold underline underline-offset-[3px] ${FOCUS}`}>
        {credited ? "Share your credit" : "Share that you helped"}
      </summary>
      <div className="grid gap-2.5 pt-1.5">
        <label htmlFor={field} className="text-[13px] text-muted-foreground">
          Your answer stays private. This is the post.
        </label>
        <textarea id={field} value={text} rows={6} onChange={(event) => setText(event.target.value)} className={`${TEXTAREA} resize-y`} />
        <div className="flex flex-wrap gap-2">
          <a href={links.linkedin} target="_blank" rel="noreferrer noopener" data-share="linkedin" className={`${BTN_PRIMARY} ${button}`}>
            Post on LinkedIn
          </a>
          <a href={links.x} target="_blank" rel="noreferrer noopener" data-share="x" className={`${BTN_SOFT} ${button}`}>
            Post on X
          </a>
          <button
            type="button"
            data-share="copy"
            onClick={() => {
              void navigator.clipboard?.writeText(text).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 2000);
              });
            }}
            className={`${BTN_SOFT} ${button}`}
          >
            {copied ? "Copied" : "Copy post"}
          </button>
        </div>
      </div>
    </details>
  );
}
