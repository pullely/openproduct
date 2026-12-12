"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import {
  ASK_AUDIENCE_LABELS,
  ASK_OPEN_MAX,
  crewAskRepliesLabel,
  productPostPagePath,
  type CrewAsk,
  type CrewAsksAnswer,
} from "@openproduct/contracts";

import { AskDisc, TagChip } from "../asks/ask-bits";
import { BTN_SOFT_SMALL, FOCUS } from "../../ui/design";
import { AppLink } from "../../ui/link";

import { crewRead, crewWrite } from "./act";
import { NEW_ASK } from "./ask-form";
import { continuePostPath } from "./model";
import { useMaker } from "./use-maker";

// The two pop-ups are fetched when one is first opened.
const AskFormDialog = React.lazy(() => import("./ask-dialogs").then((module) => ({ default: module.AskFormDialog })));
const AskRepliesDialog = React.lazy(() => import("./ask-dialogs").then((module) => ({ default: module.AskRepliesDialog })));

const BTN_INK = `inline-flex h-[40px] shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border-0 bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60 max-sm:h-[44px] ${FOCUS}`;

/**
 * The product's asks, in the studio (openproduct-asks AK-1).
 *
 * AN ASK IS ONE-OFF HELP — try it, review it, write the epic — and this is
 * where the crew opens one, reads what people wrote back and decides each
 * reply. Everything is a compact row; the words are in two pop-ups, with
 * room: the ask's form (from a template) and its replies.
 *
 * THE REPLIES ARE THE CREW'S ALONE. They are read through the product's own
 * crew routes (`GET /{slug}/manage/asks`), which resolve the workspace from
 * the session; nothing a helper wrote is in a public document.
 *
 * Anybody on the crew reads; a Lead or a Maintainer opens, edits, closes and
 * decides (`writes`). Core checks each act again.
 */
export function AsksManager({ slug }: { slug: string }) {
  const { managing, writes } = useMaker(slug);
  const router = useRouter();
  const [asks, setAsks] = React.useState<CrewAsk[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [form, setForm] = React.useState<string | null>(null);
  const [replies, setReplies] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState<{ text: string; postId: string | null; published?: boolean } | null>(null);
  const [showClosed, setShowClosed] = React.useState(false);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    if (!managing) return;
    let live = true;
    void (async () => {
      const result = await crewRead<CrewAsksAnswer>(slug, "asks");
      if (!live) return;
      if (result.ok) {
        setAsks([...result.data.asks]);
        setFailed(false);
      } else {
        setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [managing, slug, version]);

  const reload = React.useCallback(() => {
    setVersion((v) => v + 1);
    // The public page holds the open asks; it catches up within its minute.
    router.refresh();
  }, [router]);

  const close = React.useCallback(
    async (ask: CrewAsk) => {
      const result = await crewWrite<{ ask: CrewAsk }>(slug, "asks", { intent: "close", ask: ask.id });
      setMessage({ text: result.ok ? "Ask closed. Its replies are kept." : result.message, postId: null });
      if (result.ok) reload();
    },
    [slug, reload],
  );

  if (!managing) return null;
  if (failed && asks === null) {
    return <p className="m-0 text-[13px] text-muted-foreground">The asks could not be read. Try again in a moment.</p>;
  }
  if (asks === null) return null;

  const open = asks.filter((ask) => ask.status === "open");
  const closed = asks.filter((ask) => ask.status === "closed");
  const shown = showClosed ? asks : open;
  const editing = form !== null && form !== NEW_ASK ? (asks.find((ask) => ask.id === form) ?? null) : null;
  const reading = replies !== null ? (asks.find((ask) => ask.id === replies) ?? null) : null;

  return (
    <section data-asks-manager aria-labelledby="studio-asks-heading" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="studio-asks-heading" className="m-0 text-[15px] font-semibold text-foreground">
          Open · {open.length}
        </h3>
        {writes ? (
          <button
            type="button"
            data-add-ask
            disabled={open.length >= ASK_OPEN_MAX}
            title={open.length >= ASK_OPEN_MAX ? `A product holds at most ${ASK_OPEN_MAX} open asks` : undefined}
            onClick={() => setForm(NEW_ASK)}
            className={BTN_INK}
          >
            Add an ask
          </button>
        ) : null}
      </div>
      {message ? (
        <p role="status" className="m-0 text-[13px] text-muted-foreground">
          {message.text}{" "}
          {message.postId ? (
            <AppLink
              href={message.published ? productPostPagePath(slug, message.postId) : continuePostPath(slug, message.postId)}
              className="font-semibold text-link underline underline-offset-[3px]"
            >
              {message.published ? "See the post" : "Finish the post"}
            </AppLink>
          ) : null}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <p className="m-0 text-[13px] leading-[1.5] text-muted-foreground">
          Nothing is being asked. An ask is one-off help: somebody tries it, reviews it or writes something, and they are done.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {shown.map((ask) => (
            <li key={ask.id} data-studio-ask={ask.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[14px] bg-well p-3">
              <AskDisc ask={ask} />
              <div className="flex min-w-0 flex-[1_1_220px] flex-col gap-1">
                <span className="truncate text-[15px] font-semibold text-foreground">{ask.title}</span>
                <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground">
                  <TagChip tag={ask.tag} />
                  <span>{ask.audience === "one" ? ASK_AUDIENCE_LABELS.one : `Up to ${ask.slots}`}</span>
                  {ask.status === "closed" ? <span>Closed</span> : null}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-ask-replies
                  disabled={ask.replyCount === 0}
                  onClick={() => setReplies(ask.id)}
                  className={`${ask.newReplyCount > 0 ? BTN_INK : `${BTN_SOFT_SMALL} cursor-pointer border-0 disabled:cursor-default disabled:opacity-60`} ${FOCUS}`}
                >
                  {crewAskRepliesLabel(ask)}
                </button>
                {writes && ask.status === "open" ? (
                  <>
                    <button type="button" data-edit-ask onClick={() => setForm(ask.id)} className={`${BTN_SOFT_SMALL} cursor-pointer border-0 ${FOCUS}`}>
                      Edit
                      <span className="sr-only">: {ask.title}</span>
                    </button>
                    <button type="button" data-close-ask onClick={() => void close(ask)} className={`${BTN_SOFT_SMALL} cursor-pointer border-0 ${FOCUS}`}>
                      Close
                      <span className="sr-only">: {ask.title}</span>
                    </button>
                  </>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
      {closed.length > 0 ? (
        <button
          type="button"
          aria-expanded={showClosed}
          onClick={() => setShowClosed(!showClosed)}
          className={`tap-h inline-flex cursor-pointer items-center self-start border-0 bg-transparent p-0 text-[13px] font-semibold text-link hover:underline hover:underline-offset-[3px] ${FOCUS}`}
        >
          {showClosed ? "Hide closed" : `Show closed · ${closed.length}`}
        </button>
      ) : null}
      {form !== null ? (
        <React.Suspense fallback={null}>
          <AskFormDialog
            slug={slug}
            ask={editing}
            onClose={() => setForm(null)}
            onSaved={(created, post) => {
              setForm(null);
              // AK-2 — a new ask's Help wanted post is published with it; it
              // waits as a draft only when the ask's words could not fill it.
              setMessage(
                created
                  ? {
                      text: !post
                        ? "Ask added."
                        : post.published
                          ? "Ask added and posted to the feed."
                          : "Ask added. A Help wanted post is ready as a draft.",
                      postId: post?.id ?? null,
                      published: post?.published ?? false,
                    }
                  : { text: "Ask saved.", postId: null },
              );
              reload();
            }}
          />
        </React.Suspense>
      ) : null}
      {reading ? (
        <React.Suspense fallback={null}>
          <AskRepliesDialog slug={slug} ask={reading} writes={writes} onClose={() => setReplies(null)} onChanged={reload} />
        </React.Suspense>
      ) : null}
    </section>
  );
}
