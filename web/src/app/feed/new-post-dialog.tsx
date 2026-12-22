"use client";

import * as React from "react";
import { composePostPagePath, type PublicProductPost } from "@openproduct/contracts";

import { ProductPostCard } from "../posts/post-card";
import { PostFooter } from "../posts/post-footer";
import type { PickedPicture } from "../posts/picture";
import { PictureField } from "../posts/picture-field";
import { sendPost } from "../posts/send-post";
import { previewPost } from "../[slug]/new/compose";
import { BTN_PRIMARY, BTN_SOFT, FOCUS } from "../ui/design-core";
import { AppLink } from "../ui/link";
import { Modal } from "../ui/modal";
import { ProductTile } from "../ui/product-tile";
import type { MyFeedProduct } from "./feed-copy";
import { addMyPost } from "./my-posts";
import { ALT_NEEDED, QUICK_KINDS, quickBlocks, quickFields, quickLimit, quickProblems, type QuickKind } from "./new-post";

/**
 * A new post without leaving Home (RD-4): what it is, a few questions, an
 * image, and a look at it as everybody will see it before it goes out.
 *
 * WHAT WAS TYPED SURVIVES CLOSING IT, for the life of the tab: the draft is
 * this module's, not the box's. Each kind keeps its own answers, so looking
 * at another kind loses nothing.
 *
 * NOTHING IS SENT UNTIL POST IS PRESSED. The look before it is drawn here,
 * with the feed's own card, from what was typed.
 */
interface Draft {
  slug: string | null;
  kind: QuickKind;
  values: Record<QuickKind, Record<string, string>>;
  picture: PickedPicture | null;
  alt: string;
  /** The draft the server already holds, after a try that failed part-way. */
  sent: string | null;
}
const blank = (slug: string | null): Draft => ({ slug, kind: "feature", values: { feature: {}, version: {}, idea: {} }, picture: null, alt: "", sent: null });
let kept: Draft = blank(null);

const FIELD =
  "box-border w-full rounded-[12px] border border-border bg-card px-[13px] text-[16px] text-foreground placeholder:text-muted-foreground aria-[invalid=true]:border-destructive";

export default function NewPostDialog({
  products,
  startWith,
  onClose,
}: {
  products: readonly MyFeedProduct[];
  startWith: "words" | "picture";
  onClose: () => void;
}) {
  const [draft, setDraft] = React.useState<Draft>(kept);
  const [problems, setProblems] = React.useState<Record<string, string>>({});
  const [step, setStep] = React.useState<"write" | "check">("write");
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState<string | null>(null);
  const form = React.useRef<HTMLDivElement>(null);
  const picker = React.useRef(startWith === "picture");
  const id = React.useId();

  const product = products.find((entry) => entry.slug === draft.slug) ?? products[0]!;
  const { kind } = draft;
  const values = draft.values[kind];
  const change = (patch: Partial<Draft>) => {
    kept = { ...kept, ...patch };
    setDraft(kept);
  };
  const typed = (block: string, value: string) => {
    change({ values: { ...kept.values, [kind]: { ...kept.values[kind], [block]: value } } });
    setProblems(({ [block]: _fixed, ...rest }) => rest);
  };

  const post: PublicProductPost = {
    ...previewPost(
      kind,
      Object.fromEntries(quickBlocks(kind, values).map((entry) => [entry.block, entry.value])),
      quickFields(kind).map((field) => field.block),
      { slug: product.slug, name: product.slug, stage: product.stage, logo: product.logo, milestoneCounts: product.milestoneCounts ?? { shipped: 0, total: 0 } },
      new Date().toISOString(),
    ),
  };

  const look = () => {
    const found = quickProblems(kind, values);
    if (draft.picture && draft.alt.trim() === "") found.alt = ALT_NEEDED;
    setProblems(found);
    const first = [...quickFields(kind).map((field) => field.block), "alt"].find((name) => found[name]);
    if (first) {
      form.current?.querySelector<HTMLElement>(first === "alt" ? "[data-picture-alt]" : `[name="${first}"]`)?.focus();
      return;
    }
    setFailed(null);
    setStep("check");
  };

  const send = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(null);
    const result = await sendPost(
      product.slug,
      { kind, blocks: quickBlocks(kind, values), picture: draft.picture ? { blob: draft.picture.blob, alt: draft.alt } : null },
      draft.sent,
    );
    setBusy(false);
    if (result.kind === "signin") {
      window.location.assign("/signin?return_to=%2F");
      return;
    }
    if (result.kind === "failed") {
      change({ sent: result.draft });
      setFailed(Object.values(result.fields).flat().find((said) => said !== result.draft) ?? result.message);
      return;
    }
    addMyPost({ ...post, id: result.post.id, publishedAt: result.post.publishedAt ?? post.publishedAt, threadId: result.post.threadId, image: result.post.image });
    kept = blank(product.slug);
    onClose();
  };

  if (step === "check") {
    return (
      <Modal
        name="new-post"
        titleId={`${id}-title`}
        width="answer"
        onClose={onClose}
        head={
          <h2 id={`${id}-title`} className="m-0 mt-1.5 text-[22px] font-semibold leading-[1.22] tracking-[-0.02em] max-sm:text-[20px]">
            Check your post
          </h2>
        }
        foot={
          <>
            <button type="button" disabled={busy} onClick={() => setStep("write")} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
              Back to edit
            </button>
            <button type="button" data-autofocus disabled={busy} onClick={() => void send()} className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold disabled:opacity-60 max-sm:!h-[44px] ${FOCUS}`}>
              {busy ? "Posting" : "Post"}
            </button>
          </>
        }
      >
        <div inert data-new-post-look>
          <ProductPostCard
            post={{ ...post, image: null }}
            picture={draft.picture ? { src: draft.picture.src, width: draft.picture.width, height: draft.picture.height, alt: draft.alt } : null}
            variant="feed"
            returnTo="/"
            headingLevel={3}
            footer={<PostFooter post={post} returnTo="/" />}
          />
        </div>
        {failed ? (
          <p role="alert" className="m-0 text-[14px] text-destructive">
            {failed}
          </p>
        ) : null}
      </Modal>
    );
  }

  return (
    <Modal
      name="new-post"
      titleId={`${id}-title`}
      width="answer"
      onClose={onClose}
      head={
        <h2 id={`${id}-title`} className="m-0 mt-1.5 text-[22px] font-semibold leading-[1.22] tracking-[-0.02em] max-sm:text-[20px]">
          New post
        </h2>
      }
      foot={
        <>
          <span className="mr-auto text-[13px] text-muted-foreground">Your draft stays if you close this</span>
          <button type="button" onClick={look} className={`${BTN_PRIMARY} cursor-pointer border-0 font-semibold max-sm:!h-[44px] ${FOCUS}`}>
            Preview post
          </button>
        </>
      }
    >
      <div ref={form} className="grid gap-[22px]">
        <label className="flex items-center gap-2">
          <ProductTile slug={product.slug} thumbnail={product.logo} size={32} />
          <span className="sr-only">Post for</span>
          <select
            value={product.slug}
            onChange={(event) => change({ slug: event.target.value, sent: null })}
            className={`min-h-[36px] rounded-full border-0 bg-secondary px-3 text-[14px] font-semibold text-foreground max-sm:min-h-[44px] ${FOCUS}`}
          >
            {products.map((entry) => (
              <option key={entry.slug}>{entry.slug}</option>
            ))}
          </select>
        </label>
        <div role="group" aria-label="Kind of post" className="flex rounded-full bg-secondary p-[3px]">
          {QUICK_KINDS.map((entry) => (
            <button
              key={entry.kind}
              type="button"
              aria-pressed={entry.kind === kind}
              onClick={() => {
                change({ kind: entry.kind, sent: null });
                setProblems({});
              }}
              className={`inline-flex min-h-[36px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-full border-0 bg-transparent px-3.5 text-[14px] text-foreground aria-pressed:bg-card aria-pressed:font-semibold max-sm:min-h-[44px] max-sm:px-2 max-sm:text-[13px] ${FOCUS}`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        {quickFields(kind).map((field, index) => {
          const name = `${id}-${kind}-${field.block}`;
          const said = problems[field.block];
          const shared = {
            id: name,
            name: field.block,
            value: values[field.block] ?? "",
            maxLength: quickLimit(kind, field.block),
            placeholder: field.placeholder,
            "aria-invalid": said ? (true as const) : undefined,
            "aria-describedby": said ? `${name}-error` : undefined,
            ...(index === 0 && !picker.current ? { "data-autofocus": true } : {}),
          };
          return (
            <div key={name} className="grid gap-1.5">
              <label htmlFor={name} className="text-[14px] font-semibold">
                {field.label}
                {field.hint ? <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">{field.hint}</span> : null}
              </label>
              {field.rows ? (
                <textarea {...shared} rows={field.rows} onChange={(event) => typed(field.block, event.target.value)} className={`${FIELD} resize-y py-[11px] leading-[1.5] ${FOCUS}`} />
              ) : (
                <input
                  {...shared}
                  autoComplete="off"
                  inputMode={field.block === "try" ? "url" : undefined}
                  onChange={(event) => typed(field.block, event.target.value)}
                  className={`${FIELD} h-[46px] ${FOCUS}`}
                />
              )}
              {said ? (
                <p role="alert" id={`${name}-error`} className="m-0 text-[13px] text-destructive">
                  {said}
                </p>
              ) : null}
            </div>
          );
        })}
        <PictureField
          shown={draft.picture}
          alt={draft.alt}
          altError={problems.alt ?? null}
          openOnMount={picker.current && draft.picture === null}
          onPick={(picture) => {
            picker.current = false;
            change({ picture, alt: "" });
          }}
          onAlt={(alt) => {
            change({ alt });
            setProblems(({ alt: _fixed, ...rest }) => rest);
          }}
          onRemove={() => change({ picture: null, alt: "" })}
        />
        <p className="m-0 text-[13px] text-muted-foreground">
          Need more, like a milestone or a breaking change?{" "}
          <AppLink href={composePostPagePath(product.slug, kind)} className={`text-foreground underline underline-offset-[3px] ${FOCUS}`}>
            Open the full editor
          </AppLink>
        </p>
      </div>
    </Modal>
  );
}
