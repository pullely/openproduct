/**
 * The logo's bytes, inlined — or null, and the card keeps its monogram
 * (openproduct-studio OSD3).
 *
 * FETCHED HERE RATHER THAN BY SATORI. Satori fetches an `<img src>` itself,
 * and a fetch that fails inside the render is a 500 on the card at the moment
 * somebody pastes a link. Read first, a failed or slow read is a monogram.
 */
export async function logoData(url: string | null): Promise<string | null> {
  if (!url) return null;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
    const type = response.headers.get("content-type") ?? "";
    if (!response.ok || !/^image\/(png|jpeg)\b/.test(type)) return null;
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return `data:${type.split(";")[0]};base64,${btoa(binary)}`;
  } catch {
    return null;
  }
}
