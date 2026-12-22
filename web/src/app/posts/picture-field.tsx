"use client";

import * as React from "react";

import { BTN_SOFT, FOCUS } from "../ui/design-core";
import { G_IMAGE, Glyph } from "../ui/glyph";
import { PICTURE_ALT_MAX, PICTURE_TYPES, openPicture, type PickedPicture } from "./picture";

/** What the field shows: a file just picked, or the picture a draft has. */
export interface ShownPicture {
  readonly src: string;
}

const NOTE = "text-[12px] font-normal text-muted-foreground";

/**
 * The picture on a post being written (RD-4): add, replace, take off, and
 * say what it shows. One picture, by a press or by dropping a file on it.
 *
 * THE DESCRIPTION IS ASKED FOR WITH THE PICTURE, and the post does not go out
 * without it: it is what a reader who cannot see the picture gets instead.
 */
export function PictureField({
  shown,
  alt,
  altError,
  onPick,
  onAlt,
  onRemove,
  openOnMount = false,
}: {
  shown: ShownPicture | null;
  alt: string;
  altError?: string | null;
  onPick: (picture: PickedPicture) => void;
  onAlt: (alt: string) => void;
  onRemove: () => void;
  /** Opened by the box's Image button: start with the file picker. */
  openOnMount?: boolean;
}) {
  const id = React.useId();
  const file = React.useRef<HTMLInputElement>(null);
  const describe = React.useRef<HTMLInputElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [over, setOver] = React.useState(false);
  const picked = React.useRef(false);

  React.useEffect(() => {
    if (openOnMount) file.current?.click();
  }, [openOnMount]);
  React.useEffect(() => {
    if (shown && picked.current) {
      picked.current = false;
      describe.current?.focus();
    }
  }, [shown]);

  const take = async (chosen: File | undefined) => {
    if (file.current) file.current.value = "";
    if (!chosen) return;
    const result = await openPicture(chosen);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setError(null);
    picked.current = true;
    onPick(result);
  };
  const said = error ? (
    <p role="alert" id={`${id}-error`} className="m-0 text-[13px] text-destructive">
      {error}
    </p>
  ) : null;

  return (
    <div
      data-picture-field
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void take(event.dataTransfer.files[0]);
      }}
      className="grid gap-2.5"
    >
      <input
        ref={file}
        type="file"
        accept={PICTURE_TYPES.join(",")}
        hidden
        aria-label="Image file"
        onChange={(event) => void take(event.target.files?.[0])}
      />
      {shown ? (
        <>
          <figure className="m-0 overflow-hidden rounded-[12px] border border-border bg-secondary">
            <img src={shown.src} alt={alt} className="block h-auto max-h-[260px] w-full object-cover object-top" />
          </figure>
          <div className="flex gap-2">
            <button type="button" onClick={() => file.current?.click()} className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}>
              Replace
            </button>
            <button
              type="button"
              onClick={() => {
                setError(null);
                onRemove();
              }}
              className={`${BTN_SOFT} cursor-pointer border-0 ${FOCUS}`}
            >
              Remove
            </button>
          </div>
          {said}
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-alt`} className="text-[14px] font-semibold">
              Describe the image <span className={`ml-1.5 ${NOTE}`}>For people who can&apos;t see it</span>
            </label>
            <input
              ref={describe}
              id={`${id}-alt`}
              data-picture-alt
              value={alt}
              maxLength={PICTURE_ALT_MAX}
              onChange={(event) => onAlt(event.target.value)}
              aria-invalid={altError ? true : undefined}
              aria-describedby={altError ? `${id}-alt-error` : undefined}
              className={`box-border h-[46px] w-full rounded-[12px] border border-border bg-card px-[13px] text-[16px] text-foreground aria-[invalid=true]:border-destructive ${FOCUS}`}
            />
            {altError ? (
              <p role="alert" id={`${id}-alt-error`} className="m-0 text-[13px] text-destructive">
                {altError}
              </p>
            ) : null}
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            data-picture-add
            onClick={() => file.current?.click()}
            className={`grid w-full cursor-pointer justify-items-center gap-1 rounded-[14px] border-[1.5px] border-dashed border-muted-foreground p-5 text-[14px] font-semibold text-foreground hover:bg-well ${over ? "bg-well" : "bg-transparent"} ${FOCUS}`}
          >
            <Glyph d={G_IMAGE} size={24} />
            Add an image
            <span className={NOTE}>PNG, JPG or WebP, up to 5 MB</span>
          </button>
          {said}
        </>
      )}
    </div>
  );
}
