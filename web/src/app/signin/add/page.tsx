import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SIGN_IN_WAY_WORDS } from "@openproduct/contracts";

import { ADD_WAY_PATH, PENDING_WAY_COOKIE, decodePendingWay } from "../../auth/provider/provider";
import { readSession } from "../../auth/session-server";
import { fetchMe } from "../../me/me-api";
import { signInFor } from "../../me/section";
import { MeUnavailable } from "../../me/unavailable";
import { BOARD_CARD, BTN_INK, BTN_SOFT, NOTICE_WARN, PAGE_TITLE } from "../../ui/design";
import { SIGN_IN_PAGE, TooLong } from "../question";

/**
 * `/signin/add`: connect the waiting way in to THIS account?
 *
 * Both names are on the page, whose GitHub or Google and whose openproduct
 * account, because agreeing gives the first one the whole of the second. It is
 * a button for the same reason: a link on another site can bring somebody
 * here, and must not be able to answer for them.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Connect to your account", robots: { index: false } };

export default async function AddWayPage(props: { searchParams: Promise<{ error?: string }> }) {
  const session = await readSession();
  if (!session) redirect(signInFor(ADD_WAY_PATH));
  const way = decodePendingWay((await cookies()).get(PENDING_WAY_COOKIE)?.value);
  if (!way) return <TooLong />;
  const me = await fetchMe(session.accessToken);
  if (me.kind === "unauthorized") redirect(signInFor(ADD_WAY_PATH));
  if (me.kind === "unavailable") return <MeUnavailable />;

  const provider = SIGN_IN_WAY_WORDS[way.provider];
  const { contributor } = me.data;
  const account = contributor?.displayName ?? session.displayName ?? (contributor?.handle ? `@${contributor.handle}` : null);
  const failed = (await props.searchParams).error === "unavailable";

  return (
    <main className={SIGN_IN_PAGE}>
      <section className={`${BOARD_CARD} box-border flex w-full max-w-[420px] flex-col gap-[18px]`} data-add-way>
        <h1 className={PAGE_TITLE}>Connect {provider} to this account?</h1>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[14px]">
          <dt className="text-muted-foreground">{provider}</dt>
          <dd className="m-0 break-words font-semibold">{way.name ?? "The account you just used"}</dd>
          <dt className="text-muted-foreground">openproduct</dt>
          <dd className="m-0 break-words font-semibold">{account ?? "The account you are signed in to"}</dd>
        </dl>
        <p className="m-0 text-[14px] text-copy">From then on, that {provider} account signs in here as you.</p>
        {failed ? (
          <p role="alert" className={NOTICE_WARN}>
            openproduct could not finish that. Try again.
          </p>
        ) : null}
        <form method="post" action="/auth/provider/add" className="flex flex-col">
          <button type="submit" className={`${BTN_INK} w-full`}>
            Connect {provider}
          </button>
        </form>
        <a href={way.returnTo ?? "/me/settings#account"} className={`${BTN_SOFT} w-full`}>
          Not now
        </a>
      </section>
    </main>
  );
}
