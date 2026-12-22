"use client";

import * as React from "react";
import { siteOrigin } from "../../lib/platform";
import { BTN_PRIMARY, BTN_SOFT, FOCUS } from "./design-core";
import { Modal } from "./modal";
import { ProductTile } from "./product-tile";
import { linkedInShareHref, shareAddress, xShareHref, type ShareSubject } from "./share-subject";

/**
 * Share (RD-3): how the link will look on LinkedIn or on X, one at a time,
 * and one press to go there.
 *
 * NOTHING IS LOADED FROM EITHER SITE. The two marks are paths in this file,
 * the preview is drawn here, and the buttons are links: neither site learns
 * that a reader opened this (openproduct's no-third-party rule, I3).
 *
 * BOTH PREVIEWS SIT IN ONE GRID CELL and the one that is not chosen is
 * hidden but keeps its room, so the box does not change size when a reader
 * switches (owner request, 2026-12-22).
 *
 * LINKEDIN TAKES ONLY THE ADDRESS, so its text is put on the clipboard as
 * the reader leaves, and the note says so. X takes both.
 */
type Place = "LinkedIn" | "X";
const PLACES: readonly Place[] = ["LinkedIn", "X"];

const MARK: Record<Place, string> = {
  LinkedIn:
    "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  X: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
};

/** LinkedIn's mark and its name; X's mark alone, since its mark is its name. */
function PlaceMark({ place, onButton = false }: { place: Place; onButton?: boolean }) {
  return (
    <>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        className={`h-[17px] w-[17px] shrink-0 ${place === "LinkedIn" && !onButton ? "fill-[#0a66c2] [[data-theme=dark]_&]:fill-current [[data-theme=system]_&]:[@media(prefers-color-scheme:dark)]:fill-current" : "fill-current"}`}
      >
        <path d={MARK[place]} />
      </svg>
      {place === "LinkedIn" ? "LinkedIn" : null}
    </>
  );
}

function Picture({ subject }: { subject: ShareSubject }) {
  if (subject.image) {
    return (
      <div className="aspect-[1200/627] bg-secondary">
        <img src={subject.image.src} alt={subject.image.alt} className="block h-full w-full object-cover object-top" />
      </div>
    );
  }
  return (
    <div className="flex aspect-[1200/627] flex-col gap-[5%] bg-[#0f1722] p-[7%] text-white">
      <span className="flex items-center gap-[9px] text-[13px] font-medium">
        <ProductTile slug={subject.product.slug} thumbnail={subject.product.logo} size={32} className="border-0" />
        {subject.product.name} · {subject.kind}
      </span>
      <b className="line-clamp-3 text-[20px] font-semibold leading-[1.22] tracking-[-0.015em]">{subject.title}</b>
      <small className="mt-auto text-[12px] text-[#c5ced8]">{subject.facts ? `${subject.facts} · ` : ""}openproduct.live</small>
    </div>
  );
}

function You() {
  return (
    <div className="flex items-center gap-2.5 text-[14px] font-semibold">
      <span aria-hidden="true" className="h-9 w-9 shrink-0 rounded-full bg-secondary" />
      You
    </div>
  );
}

export default function ShareDialog({ subject, onClose }: { subject: ShareSubject; onClose: () => void }) {
  const titleId = React.useId();
  const [place, setPlace] = React.useState<Place>("LinkedIn");
  const [copied, setCopied] = React.useState<"link" | "text" | null>(null);
  const url = shareAddress(siteOrigin() ?? "", subject.path);
  const copy = (value: string, what: "link" | "text") => {
    void navigator.clipboard?.writeText(value).then(
      () => setCopied(what),
      () => setCopied(null),
    );
  };
  const mock = "col-start-1 row-start-1 grid gap-2.5 overflow-hidden rounded-[14px] border border-border";
  const text = "m-0 whitespace-pre-line text-[14px] [overflow-wrap:anywhere]";
  return (
    <Modal
      titleId={titleId}
      onClose={onClose}
      name="share"
      width="share"
      head={
        <>
          <ProductTile slug={subject.product.slug} thumbnail={subject.product.logo} size={48} />
          <div className="min-w-0">
            <span className="text-[12px] font-semibold text-foreground">{subject.product.name}</span>
            <h2 id={titleId} className="m-0 mt-1 text-[22px] font-semibold leading-[1.22] tracking-[-0.02em] max-sm:text-[20px]">
              Share this {subject.what}
            </h2>
          </div>
        </>
      }
      foot={
        <>
          <span role="status" className="mr-auto min-w-0 flex-[1_1_150px] text-[13px] text-muted-foreground">
            {copied === "link"
              ? "Link copied"
              : place === "X"
                ? "The text is already filled in there"
                : copied === "text"
                  ? "Text copied. Paste it into your post there"
                  : "The text is copied for you to paste there"}
          </span>
          <button type="button" onClick={() => copy(url, "link")} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
            Copy link
          </button>
          <a
            href={place === "LinkedIn" ? linkedInShareHref(url) : xShareHref(url, subject.text)}
            target="_blank"
            rel="noreferrer noopener"
            aria-label={`Share on ${place}`}
            data-share-on={place}
            onClick={() => {
              if (place === "LinkedIn") copy(`${subject.text}\n${url}`, "text");
            }}
            className={`${BTN_PRIMARY} gap-[7px] font-semibold no-underline max-sm:h-[44px] ${FOCUS}`}
          >
            Share on <PlaceMark place={place} onButton />
          </a>
        </>
      }
    >
      <div className="grid gap-3.5">
        <div role="group" aria-label="Preview for" className="flex justify-self-start rounded-full bg-secondary p-[3px]">
          {PLACES.map((option) => (
            <button
              key={option}
              type="button"
              aria-label={option}
              aria-pressed={place === option}
              onClick={() => {
                setPlace(option);
                setCopied(null);
              }}
              className={`inline-flex min-h-[36px] cursor-pointer items-center justify-center gap-[7px] rounded-full border-0 px-3.5 text-[14px] text-foreground max-sm:min-h-[44px] ${
                place === option ? "bg-card font-semibold" : "bg-transparent font-medium"
              } ${FOCUS}`}
            >
              <PlaceMark place={option} />
            </button>
          ))}
        </div>
        <div className="grid items-start" data-share-previews>
          <div className={`${mock} pt-3.5 ${place === "LinkedIn" ? "" : "invisible"}`} aria-hidden={place !== "LinkedIn"}>
            <div className="px-3.5">
              <You />
            </div>
            <p className={`${text} px-3.5`}>{subject.text}</p>
            <div>
              <Picture subject={subject} />
              <div className="grid bg-well px-3.5 py-[11px] text-[14px] font-semibold">
                {subject.title}
                <small className="text-[12px] font-normal text-muted-foreground">openproduct.live</small>
              </div>
            </div>
          </div>
          <div className={`${mock} p-3.5 ${place === "X" ? "" : "invisible"}`} aria-hidden={place !== "X"}>
            <You />
            <p className={text}>{subject.text}</p>
            <div className="overflow-hidden rounded-[14px] border border-border">
              <Picture subject={subject} />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
