"use client";

import * as React from "react";

import { FOCUS } from "../ui/design-core";
import { Modal } from "../ui/modal";
import { GALLERY_LABEL, type ImageSource } from "./media";

/**
 * A product's pictures (RD-5): two to a row, and a press opens one large.
 *
 * Each is a link to the picture itself, which is what it does without this
 * script and with a modified click.
 */
export function Gallery({ pictures }: { pictures: readonly ImageSource[] }) {
  const [open, setOpen] = React.useState<ImageSource | null>(null);
  const titleId = React.useId();
  return (
    <>
      <ul aria-label={GALLERY_LABEL} data-gallery className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 max-[430px]:grid-cols-1">
        {pictures.map((picture) => (
          <li key={picture.src} className="min-w-0">
            <a
              href={picture.src}
              aria-haspopup="dialog"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                setOpen(picture);
              }}
              className={`block overflow-hidden rounded-[12px] border border-border bg-secondary ${FOCUS}`}
            >
              <img
                src={picture.src}
                srcSet={picture.srcSet}
                sizes={picture.sizes}
                width={picture.width}
                height={picture.height}
                alt={picture.alt}
                loading="lazy"
                decoding="async"
                className="block aspect-video h-auto w-full object-cover object-top"
              />
            </a>
          </li>
        ))}
      </ul>
      {open ? (
        <Modal
          name="picture"
          width="picture"
          titleId={titleId}
          onClose={() => setOpen(null)}
          head={
            <h2 id={titleId} className="m-0 text-[22px] font-semibold leading-[1.25] tracking-[-0.015em] text-foreground max-sm:text-[20px]">
              {open.alt}
            </h2>
          }
        >
          <img src={open.src} width={open.width} height={open.height} alt={open.alt} className="block h-auto w-full rounded-[12px]" />
        </Modal>
      ) : null}
    </>
  );
}
