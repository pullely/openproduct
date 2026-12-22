// Picking a picture for a post (RD-4), in the browser and before anything is
// sent. The bounds are the gateway's own (`contracts/media-serving.ts`), read
// here so a refusal is a sentence beside the field and not a failed upload.

import { MEDIA_MAX_BYTES, MEDIA_REFUSALS, mediaShapeRefusal } from "@openproduct/contracts";

export const PICTURE_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
/** How long a description may be on a post. */
export const PICTURE_ALT_MAX = 160;

export interface PickedPicture {
  readonly blob: Blob;
  /** An object URL, for drawing it before it is uploaded. */
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** Why a file cannot be used, judged by its type and size; null when it can. */
export function fileRefusal(file: Pick<File, "name" | "type" | "size">): string | null {
  if (!(PICTURE_TYPES as readonly string[]).includes(file.type)) return `${file.name} can't be used. Pick a PNG, JPG or WebP image.`;
  if (file.size > MEDIA_MAX_BYTES) return `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Pick one up to 5 MB.`;
  return null;
}

const UNREADABLE = "This image couldn't be opened. Try another one.";

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("unreadable"));
    image.src = src;
  });
}

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
}

/**
 * Open a file as a picture, or say why not.
 *
 * A WEBP IS SAVED AS A PNG OR JPEG. LinkedIn and X take a post's picture off
 * its page when somebody shares it, and not every reader of those pages opens
 * a WebP; the site makes its own smaller copies either way.
 */
export async function openPicture(file: File): Promise<PickedPicture | { readonly error: string }> {
  const refused = fileRefusal(file);
  if (refused) return { error: refused };
  const src = URL.createObjectURL(file);
  try {
    const image = await load(src);
    const width = image.naturalWidth;
    const height = image.naturalHeight;
    const shape = mediaShapeRefusal("gallery", width, height);
    if (shape) {
      URL.revokeObjectURL(src);
      return { error: MEDIA_REFUSALS[shape] };
    }
    if (file.type !== "image/webp") return { blob: file, src, width, height };
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return { blob: file, src, width, height };
    context.drawImage(image, 0, 0);
    const png = await toBlob(canvas, "image/png");
    if (png && png.size <= MEDIA_MAX_BYTES) return { blob: png, src, width, height };
    // Too big as a PNG: a photograph. JPEG has no transparency, so it goes on white.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    const jpeg = await toBlob(canvas, "image/jpeg");
    return { blob: jpeg && jpeg.size <= MEDIA_MAX_BYTES ? jpeg : file, src, width, height };
  } catch {
    URL.revokeObjectURL(src);
    return { error: UNREADABLE };
  }
}
