import { DOC_BODY, DOC_H2, DOC_LEDE, DOC_ROWS, DOC_TABLE, DOC_TD, DOC_TH } from "../docs/docs-nav";
import { CRUMBS, EYEBROW, FOCUS, PAGE_NARROW, PAGE_TITLE } from "../ui/design";
import { AppLink } from "../ui/link";

import { BLOG_PATH, inlineParts, type Article, type ArticleBlock } from "./articles";
import { CopyTemplate } from "./copy-template";

/**
 * One guide, as the docs draw prose (SEO pass, 2026-12-20): the narrow
 * column, the page title, the docs' section headings and body. A server
 * component with no read: the same bytes for every visitor (I6).
 */

const LIST = "m-0 mt-3 grid gap-2 pl-5 text-[16.5px] leading-[1.7] text-copy max-sm:text-[15.5px]";
const INLINE_LINK = `text-foreground underline underline-offset-4 ${FOCUS}`;

/** A date as the guides print it: `20 December 2026`, from a `YYYY-MM-DD`. */
export function articleDate(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** A paragraph's text with its links and bold drawn: this site's own through the
 *  router, anything else as a plain anchor that opens in place. */
export function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineParts(text).map((part, index) => {
        if (!("href" in part)) return part.text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((piece, at) =>
          piece.startsWith("`") && piece.endsWith("`") ? (
            <code key={`${index}-${at}`} className="font-mono text-[14px] text-foreground">{piece.slice(1, -1)}</code>
          ) : piece.startsWith("**") && piece.endsWith("**") ? (
            <strong key={`${index}-${at}`} className="font-semibold text-foreground">{piece.slice(2, -2)}</strong>
          ) : (
            piece
          ),
        );
        return part.href.startsWith("/") ? (
          <AppLink key={index} href={part.href} className={INLINE_LINK}>
            {part.text}
          </AppLink>
        ) : (
          <a key={index} href={part.href} rel="noopener" className={INLINE_LINK}>
            {part.text}
          </a>
        );
      })}
    </>
  );
}

function Block({ block, id }: { block: ArticleBlock; id: string }) {
  switch (block.kind) {
    case "h2":
      return (
        <h2 id={id} className={`${DOC_H2} mt-10`}>
          {block.text}
        </h2>
      );
    case "p":
      return (
        <p className={DOC_BODY}>
          <Inline text={block.text} />
        </p>
      );
    case "ul":
    case "ol": {
      const List = block.kind === "ul" ? "ul" : "ol";
      return (
        <List className={`${LIST} ${block.kind === "ul" ? "list-disc" : "list-decimal"}`}>
          {block.items.map((item) => (
            <li key={item}>
              {/* A span, so a link in the item sits inside a sentence (WCAG
                  2.5.8's inline exception, as `targets.mjs` reads it). */}
              <span>
                <Inline text={item} />
              </span>
            </li>
          ))}
        </List>
      );
    }
    case "template":
      return <CopyTemplate label={block.label} text={block.text} />;
    case "table":
      return (
        <div role="region" aria-label="Comparison" tabIndex={0} className={`${DOC_ROWS} overflow-x-auto`}>
          <table className={`${DOC_TABLE} min-w-[520px]`}>
            <thead>
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} scope="col" className={DOC_TH}>
                    {cell}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row[0]} className="border-t border-line first:border-t-0">
                  {row.map((cell, index) =>
                    index === 0 ? (
                      <th key={cell} scope="row" className={`${DOC_TD} text-left font-medium text-foreground`}>
                        {cell}
                      </th>
                    ) : (
                      <td key={cell} className={DOC_TD}>
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
  }
}

export function ArticleView({ article }: { article: Article }) {
  const [lede, ...rest] = article.body;
  return (
    <main className={PAGE_NARROW}>
      <nav className={CRUMBS} aria-label="Breadcrumb">
        <AppLink href={BLOG_PATH} className="tap hover:text-foreground">
          Blog
        </AppLink>
      </nav>
      <article className="mt-3 max-w-[68ch]">
        <h1 className={PAGE_TITLE}>{article.title}</h1>
        <p className={`${EYEBROW} m-0 mt-3`}>
          <time dateTime={article.published}>{articleDate(article.published)}</time>
          {article.updated !== article.published ? (
            <>
              {" · updated "}
              <time dateTime={article.updated}>{articleDate(article.updated)}</time>
            </>
          ) : null}
        </p>
        {lede && lede.kind === "p" ? (
          <p className={DOC_LEDE}>
            <Inline text={lede.text} />
          </p>
        ) : null}
        <div className="mt-6">
          {(lede && lede.kind === "p" ? rest : article.body).map((block, index) => (
            <Block key={index} block={block} id={`section-${index + 1}`} />
          ))}
        </div>
        <section aria-labelledby="sources" className="mt-12 border-t border-line pt-6">
          <h2 id="sources" className={DOC_H2}>
            Sources
          </h2>
          <p className={DOC_BODY}>
            What this guide says about other sites comes from these pages, read on {articleDate(article.checked)}. Rules
            change, so check each one before you rely on it.
          </p>
          <ul className={LIST + " list-disc"}>
            {article.sources.map((source) => (
              <li key={source.href}>
                {/* A link alone on its row is a control: 44px tall (`tap`). */}
                <a href={source.href} rel="noopener" className={`tap ${INLINE_LINK}`}>
                  {source.label}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </article>
    </main>
  );
}
