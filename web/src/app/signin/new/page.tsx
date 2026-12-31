import type { Metadata } from "next";
import { cookies } from "next/headers";

import { SIGN_IN_WAY_WORDS } from "@openproduct/contracts";

import { ADD_WAY_PATH, PENDING_WAY_COOKIE, decodePendingWay } from "../../auth/provider/provider";
import { signInFor } from "../../me/section";
import { BOARD_CARD, BTN_INK, BTN_SOFT, PAGE_TITLE } from "../../ui/design";
import { SIGN_IN_PAGE, TooLong } from "../question";

/**
 * `/signin/new`: somebody continued with GitHub or Google and it leads to no
 * account here. This page asks which of two people they are, because nothing
 * else can: a new person, or somebody who has always come in another way and
 * would otherwise end up with a second, empty account.
 *
 * NOTHING HAS BEEN MADE YET. Creating is a button here, and closing the page
 * leaves nothing behind.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "New here?", robots: { index: false } };

export default async function NewHerePage() {
  const way = decodePendingWay((await cookies()).get(PENDING_WAY_COOKIE)?.value);
  if (!way) return <TooLong />;
  const provider = SIGN_IN_WAY_WORDS[way.provider];

  return (
    <main className={SIGN_IN_PAGE}>
      <section className={`${BOARD_CARD} box-border flex w-full max-w-[420px] flex-col gap-[18px]`} data-new-here>
        <h1 className={PAGE_TITLE}>Have you been here before?</h1>
        <p className="m-0 text-[14px] text-copy">
          {way.name ? (
            <>
              <strong className="font-semibold text-foreground">{way.name}</strong> on {provider}
            </>
          ) : (
            <>Your {provider} account</>
          )}{" "}
          isn&rsquo;t connected to an openproduct account yet.
        </p>
        <form method="post" action="/auth/provider/create" className="flex flex-col">
          <button type="submit" className={`${BTN_INK} w-full`}>
            I&rsquo;m new, create my account
          </button>
        </form>
        <div className="flex flex-col gap-2 border-t border-line pt-[18px]">
          <a href={signInFor(ADD_WAY_PATH)} className={`${BTN_SOFT} w-full`}>
            I already have an account
          </a>
          <p className="m-0 text-[13px] text-muted-foreground">
            Sign in the way you did before, and you can connect {provider} to it.
          </p>
        </div>
      </section>
    </main>
  );
}
