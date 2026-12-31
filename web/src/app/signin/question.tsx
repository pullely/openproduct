import { BOARD_CARD, BTN_INK, PAGE_TITLE } from "../ui/design";

/** `/signin`'s own column: one card, centred, at the feed's gutters on a phone. */
export const SIGN_IN_PAGE =
  "mx-auto box-border flex w-full max-w-[1920px] justify-center px-6 pb-[72px] pt-16 max-sm:px-3 max-sm:pb-6 max-sm:pt-[10px]";

/** The waiting way in is gone: spent, or its fifteen minutes passed. */
export function TooLong() {
  return (
    <main className={SIGN_IN_PAGE}>
      <section className={`${BOARD_CARD} box-border flex w-full max-w-[420px] flex-col gap-[18px]`}>
        <h1 className={PAGE_TITLE}>That took too long</h1>
        <p className="m-0 text-[14px] text-copy">Nothing was created or changed. Start again and it takes a moment.</p>
        <a href="/signin" className={`${BTN_INK} w-full`}>
          Back to sign in
        </a>
      </section>
    </main>
  );
}
