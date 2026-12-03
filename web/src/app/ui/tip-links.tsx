import { tipLinkLabel, type TipLink } from "@openproduct/contracts";

import { FOCUS } from "./design-core";
import { BTN_SOFT_SMALL } from "./design";

// Tip links (TP1): where people can support a maker or a product.
//
// One soft pill per link, a heart and a name. The name is the PLATFORM's,
// read from the address by the contract, or for the one `other` link its own
// host, so a button never claims to be somewhere it is not. Links out only:
// `nofollow` and `ugc` because a stranger wrote them, and nothing here
// changes any ranking or ordering.
//
// A server component: the same bytes for every visitor (I6).

export function TipLinks({ links, label }: { links: readonly TipLink[]; label: string }) {
  if (links.length === 0) return null;
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-wrap gap-2 p-0">
      {links.map((link) => {
        const name = tipLinkLabel(link);
        return (
          <li key={link.url}>
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              title={link.url}
              className={`${BTN_SOFT_SMALL} ${FOCUS}`}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 21s-7.5-4.6-9.6-9.2C1 8.6 3 5 6.5 5c2 0 3.4 1.1 4.2 2.4h2.6C14.1 6.1 15.5 5 17.5 5 21 5 23 8.6 21.6 11.8 19.5 16.4 12 21 12 21z" />
              </svg>
              {name}
              <span className="sr-only"> (opens a new tab)</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
