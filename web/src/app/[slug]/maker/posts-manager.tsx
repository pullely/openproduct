"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { PRODUCT_POST_KIND_LABELS, type CrewProductPost } from "@openproduct/contracts";

import { postHeadline } from "../../posts/blocks";
import { BTN_SOFT_SMALL, FOCUS } from "../../ui/design";
import { AppLink } from "../../ui/link";

import { crewRead, crewWrite } from "./act";
import { continuePostPath } from "./model";
import { useMaker } from "./use-maker";

/**
 * The product's posts, in the studio (owner request, 2026-12-01).
 *
 * A published post could be edited only from an "Edit post" link on the
 * product page, and since the product page stopped being an editor
 * (2026-11-30) that link never drew: a post, once posted, was out of reach
 * on the web. This lists every post the crew has — drafts and published —
 * each with Edit (the builder, opened on it) and Remove.
 *
 * NOTHING NEW REACHES THE SERVER: the read is `GET /{slug}/manage/posts` and
 * Remove is the builder's own `intent=remove`, both through the product's
 * crew routes, which resolve the workspace from the session.
 *
 * Removing a PUBLISHED post asks first, and the press that does it is red
 * (design §2.8). A draft nobody else has seen goes with one press.
 */
export function PostsManager({ slug }: { slug: string }) {
  const { managing } = useMaker(slug);
  const router = useRouter();
  const [posts, setPosts] = React.useState<CrewProductPost[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [version, setVersion] = React.useState(0);

  React.useEffect(() => {
    if (!managing) return;
    let live = true;
    void (async () => {
      const result = await crewRead<{ posts?: CrewProductPost[] }>(slug, "posts");
      if (!live) return;
      if (result.ok) {
        setPosts(result.data.posts ?? []);
        setFailed(false);
      } else {
        setFailed(true);
      }
    })();
    return () => {
      live = false;
    };
  }, [managing, slug, version]);

  const remove = React.useCallback(
    async (post: CrewProductPost) => {
      setBusy(true);
      setMessage(null);
      const result = await crewWrite<{ removed?: boolean }>(slug, "posts", { intent: "remove", post: post.id });
      setBusy(false);
      setConfirming(null);
      if (!result.ok) {
        setMessage(result.message);
        return;
      }
      setMessage(post.state === "draft" ? "Draft deleted." : "Post removed.");
      setVersion((v) => v + 1);
      router.refresh();
    },
    [slug, router],
  );

  if (!managing) return null;
  if (failed && posts === null) {
    return <p className="m-0 text-[13px] text-muted-foreground">Your posts could not be read. Try again in a moment.</p>;
  }
  if (posts === null) return null;

  return (
    <section data-posts-manager aria-labelledby="studio-posts-heading" className="flex flex-col gap-2.5">
      <h3 id="studio-posts-heading" className="m-0 text-[15px] font-semibold text-foreground">
        Posts · {posts.length}
      </h3>
      {message ? (
        <p role="status" className="m-0 text-[13px] text-muted-foreground">
          {message}
        </p>
      ) : null}
      {posts.length === 0 ? (
        <p className="m-0 text-[13px] text-muted-foreground">No posts yet. Start one with the buttons above.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {posts.map((post) => {
            const headline = postHeadline(post).trim() || PRODUCT_POST_KIND_LABELS[post.kind];
            const draft = post.state === "draft";
            return (
              <li key={post.id} data-studio-post={post.id} className="flex flex-col gap-2 rounded-[14px] bg-well p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-[15px] font-semibold text-foreground">{headline}</span>
                    <span className="text-[13px] text-muted-foreground">
                      {PRODUCT_POST_KIND_LABELS[post.kind]} ·{" "}
                      {draft ? "Draft" : post.publishedAt ? `Posted ${post.publishedAt.slice(0, 10)}` : "Posted"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <AppLink href={continuePostPath(slug, post.id)} data-edit-post className={`${BTN_SOFT_SMALL} ${FOCUS}`}>
                      Edit
                    </AppLink>
                    {draft ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void remove(post)}
                        className={`${BTN_SOFT_SMALL} cursor-pointer border-0 ${FOCUS}`}
                      >
                        Delete draft
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-expanded={confirming === post.id}
                        onClick={() => setConfirming(confirming === post.id ? null : post.id)}
                        className={`${BTN_SOFT_SMALL} cursor-pointer border-0 ${FOCUS}`}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
                {confirming === post.id ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-[13px] text-destructive">Remove this post for everyone?</span>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(post)}
                      className={`inline-flex h-[40px] cursor-pointer items-center rounded-full border-0 bg-destructive px-4 text-[13px] font-semibold text-destructive-foreground max-sm:h-[44px] ${FOCUS}`}
                    >
                      Remove post
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className={`${BTN_SOFT_SMALL} cursor-pointer border-0 ${FOCUS}`}
                    >
                      Keep it
                    </button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
