"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { MAX_POST_BODY } from "@openproduct/contracts";

import { useOverlay, wrotePost } from "./use-overlay";

/**
 * Edit and Delete on YOUR OWN comment (owner request, 2026-12-01).
 *
 * THE PAGE IS CACHED AND ANONYMOUS, so it cannot know whose comment is whose
 * (and a public post never carries its author's id). The overlay answers it
 * after paint — `myPosts`, the subset of this page's comments you wrote —
 * and only then do the two words draw. Everybody else gets nothing, and the
 * anonymous and signed-in documents stay the same bytes.
 *
 * Edit reads the comment back AS TYPED (not the rendered tree) and saves
 * through `/me/own-comment`; the page then says "edited" beside it. Delete
 * asks first, and the comment stays in the thread as "removed", so the
 * replies under it still read.
 */
export function OwnComment({ postId }: { postId: string }) {
  const state = useOverlay([], [], [postId]);
  const router = useRouter();
  const [mode, setMode] = React.useState<"idle" | "loading" | "editing" | "confirm">("idle");
  const [busy, setBusy] = React.useState(false);
  const [text, setText] = React.useState("");
  const [note, setNote] = React.useState<string | null>(null);
  const [gone, setGone] = React.useState(false);

  if (!wrotePost(state, postId) || gone) {
    return note ? (
      <span role="status" className="text-[13px] text-muted-foreground">
        {note}
      </span>
    ) : null;
  }

  const call = async (body: Record<string, unknown>): Promise<{ ok: boolean; message?: string }> => {
    try {
      const res = await fetch("/me/own-comment", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ post: postId, ...body }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string };
      return { ok: res.ok, ...(data.message ? { message: data.message } : {}) };
    } catch {
      return { ok: false };
    }
  };

  const startEdit = async () => {
    setMode("loading");
    setNote(null);
    try {
      const res = await fetch(`/me/own-comment?post=${encodeURIComponent(postId)}`, {
        headers: { accept: "application/json" },
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as { body?: string };
      if (!res.ok || typeof data.body !== "string") throw new Error("unreadable");
      setText(data.body);
      setMode("editing");
    } catch {
      setNote("Your comment could not be read. Try again in a moment.");
      setMode("idle");
    }
  };

  const save = async () => {
    setBusy(true);
    const result = await call({ intent: "edit", body: text });
    setBusy(false);
    if (result.ok) {
      setNote("Saved. The page catches up in a minute.");
      setMode("idle");
      router.refresh();
    } else {
      setNote(result.message ?? "That didn't save. Try again in a moment.");
    }
  };

  const remove = async () => {
    setBusy(true);
    const result = await call({ intent: "delete" });
    setBusy(false);
    if (result.ok) {
      setGone(true);
      setNote("Deleted. The page catches up in a minute.");
      router.refresh();
    } else {
      setNote(result.message ?? "That didn't go through. Try again in a moment.");
      setMode("idle");
    }
  };

  const word = "tap-h cursor-pointer border-0 bg-transparent p-0 text-[13px] text-muted-foreground underline-offset-[3px] hover:text-foreground hover:underline";

  if (mode === "editing") {
    return (
      <div data-own-comment-editor className="mt-1 flex w-full flex-col gap-2">
        <label className="sr-only" htmlFor={`edit-${postId}`}>
          Edit your comment
        </label>
        <textarea
          id={`edit-${postId}`}
          value={text}
          maxLength={MAX_POST_BODY}
          rows={Math.min(8, Math.max(3, text.split("\n").length + 1))}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setMode("idle");
          }}
          className="w-full max-w-[70ch] rounded-[12px] border border-border bg-card px-3 py-2 text-[15px] leading-[1.6] text-foreground"
        />
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy || text.trim().length === 0}
            onClick={() => void save()}
            className="inline-flex h-[32px] cursor-pointer items-center rounded-full border-0 bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground disabled:opacity-60"
          >
            Save
          </button>
          <button type="button" onClick={() => setMode("idle")} className={word}>
            Cancel
          </button>
          {note ? <span className="text-[13px] text-destructive">{note}</span> : null}
        </div>
      </div>
    );
  }

  return (
    <span data-own-comment className="inline-flex flex-wrap items-center gap-3">
      <button type="button" disabled={mode !== "idle"} onClick={() => void startEdit()} className={word}>
        Edit
      </button>
      {mode === "confirm" ? (
        <>
          <span className="text-[13px] text-destructive">Delete this comment?</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void remove()}
            className="inline-flex h-[28px] cursor-pointer items-center rounded-full border-0 bg-destructive px-3 text-[13px] font-semibold text-destructive-foreground"
          >
            Delete
          </button>
          <button type="button" onClick={() => setMode("idle")} className={word}>
            Keep it
          </button>
        </>
      ) : (
        <button type="button" disabled={mode !== "idle"} onClick={() => setMode("confirm")} className={word}>
          Delete
        </button>
      )}
      {note ? (
        <span role="status" className="text-[13px] text-muted-foreground">
          {note}
        </span>
      ) : null}
    </span>
  );
}
