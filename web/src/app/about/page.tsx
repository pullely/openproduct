import type { Metadata } from "next";

import { aboutPageJsonLd } from "@openproduct/contracts";

import { publicApexOrigin } from "../public-api";
import { DOC_BODY, DOC_H2, DOC_LEDE, DOC_SECTIONS } from "../docs/docs-nav";
import { FOCUS, PAGE_NARROW, PAGE_TITLE } from "../ui/design";
import { JsonLd } from "../ui/json-ld";
import { AppLink } from "../ui/link";
import { SITE_CARD_ALT, cardMeta } from "../ui/og";

/**
 * `/about`: what openproduct is, who it is for, how a listing qualifies and
 * who makes it. Static, no read, the same document for every visitor (I6).
 *
 * It also says what the site is NOT: "Open Product" is the name of an
 * unrelated open-source project, and a reader who searched for that one
 * should be able to leave from here.
 */
export const revalidate = 86400;

const PATH = "/about";
const TITLE = "What is openproduct?";
const DESCRIPTION =
  "openproduct is a public directory of products built in the open, made by Sourceplane. Who it is for, how a listing qualifies, and what it is not.";

const SITE_CARD = cardMeta(publicApexOrigin(), "/og/site", SITE_CARD_ALT);

export const metadata: Metadata = {
  title: "About",
  description: DESCRIPTION,
  ...(publicApexOrigin() ? { alternates: { canonical: `${publicApexOrigin()}${PATH}` } } : {}),
  openGraph: {
    title: `${TITLE} · openproduct`,
    description: DESCRIPTION,
    type: "website",
    ...(SITE_CARD ? { images: SITE_CARD.images } : {}),
  },
  ...(SITE_CARD ? { twitter: SITE_CARD.twitter } : {}),
};

const LINK = `text-foreground underline underline-offset-4 ${FOCUS}`;
const LIST = "m-0 mt-3 grid list-disc gap-2 pl-5 text-[16.5px] leading-[1.7] text-copy max-sm:text-[15.5px]";

export default function AboutPage() {
  return (
    <main className={PAGE_NARROW}>
      <JsonLd data={aboutPageJsonLd({ path: PATH, name: TITLE, description: DESCRIPTION }, publicApexOrigin())} />
      <h1 className={PAGE_TITLE}>{TITLE}</h1>
      <p className={DOC_LEDE}>
        openproduct, at openproduct.live, is a public directory of products built in the open. Each listing shows its
        code, its plan and its work in progress while it happens, and says what help it is looking for.
      </p>

      <div className={DOC_SECTIONS}>
        <section id="who">
          <h2 className={DOC_H2}>Who it is for</h2>
          <ul className={LIST}>
            <li>
              <span>
                <strong className="font-semibold text-foreground">People building a product in public.</strong> List it,
                post what you ship, and say which seats on the crew are open. <AppLink href="/submit" className={LINK}>Open a build</AppLink> is
                where a listing starts.
              </span>
            </li>
            <li>
              <span>
                <strong className="font-semibold text-foreground">People who want to help.</strong>{" "}
                <AppLink href="/help-wanted" className={LINK}>Help wanted</AppLink> lists every open seat and every
                one-off ask across the directory.
              </span>
            </li>
            <li>
              <span>
                <strong className="font-semibold text-foreground">Anyone curious.</strong> The{" "}
                <AppLink href="/products" className={LINK}>products</AppLink>, their discussions and the{" "}
                <AppLink href="/digest" className={LINK}>weekly digest</AppLink> can be read without signing in.
              </span>
            </li>
          </ul>
        </section>

        <section id="qualifies">
          <h2 className={DOC_H2}>How a listing qualifies</h2>
          <p className={DOC_BODY}>
            A product qualifies if its repository can be read. The licence is shown, not judged. A product can be listed
            at any stage, from an idea to one in production, and makers list it from a public workspace on{" "}
            <a href="https://orunbase.com" rel="noopener" className={LINK}>Orunbase</a>, the foundation for your software
            factory.
          </p>
          <p className={DOC_BODY}>
            Nothing here can be bought: there is no paid placement and no way to pay for position. The full rule is in{" "}
            <AppLink href="/docs#qualifies" className={LINK}>the docs</AppLink>, and every act of moderation is counted on
            the <AppLink href="/transparency" className={LINK}>transparency page</AppLink>.
          </p>
        </section>

        <section id="maker">
          <h2 className={DOC_H2}>Who makes it</h2>
          <p className={DOC_BODY}>
            openproduct is made by <a href="https://sourceplane.ai" rel="noopener" className={LINK}>Sourceplane</a>, the
            company behind Orunbase. It is built in the open too: the code is MIT licensed and{" "}
            <a href="https://github.com/pullely/openproduct" rel="noopener" className={LINK}>public on GitHub</a>.
          </p>
        </section>

        <section id="not">
          <h2 className={DOC_H2}>What it is not</h2>
          <p className={DOC_BODY}>
            openproduct is not{" "}
            <a href="https://open-product.readthedocs.io/" rel="noopener" className={LINK}>Open Product</a>, the open-source
            API for storing product and product type information. The two projects share a name and nothing else.
          </p>
        </section>
      </div>
    </main>
  );
}
