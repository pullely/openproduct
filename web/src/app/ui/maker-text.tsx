import { Fragment } from "react";

import { makerBlocks } from "./maker-blocks";
import { Children } from "./post-body";

/** A maker's own words, with the lists and the bold they typed drawn as lists
 *  and bold. NEVER markup (`makerBlocks`). */
export function MakerText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <div className={`[overflow-wrap:anywhere] ${className}`}>
      {makerBlocks(text).map((block, i) =>
        block.kind === "nodes" ? (
          <Children key={i} nodes={block.nodes} />
        ) : (
          <p key={i} className="m-0 mb-2.5 last:mb-0">
            {block.lines.map((nodes, n) => (
              <Fragment key={n}>
                {n > 0 ? <br /> : null}
                <Children nodes={nodes} />
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}
