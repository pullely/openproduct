import { isHelpId } from "@openproduct/contracts";
import { fetchHelp } from "../../../help/help-api";
import { helpKindOnShare, helpShareFacts, helpTitle } from "../../../help/help-view";
import { fetchPublicProfile, publicApiBase } from "../../../public-api";
import { ogLogoUrl } from "../../../ui/og";
import { itemCardResponse } from "../../item-card";
import { logoData } from "../../logo-data";

/** The picture of one ask, poll or open seat (RD-3), cached as the product
 *  card is (`og/product/[slug]`). 404 where the item is not open. */
export const revalidate = 3600;

export async function generateStaticParams() {
  return [];
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const { id } = await params;
  const item = isHelpId(id) ? (await fetchHelp())?.find((entry) => entry.id === id) : undefined;
  if (!item) return new Response("not found", { status: 404 });
  const profile = await fetchPublicProfile(item.product.slug);
  return itemCardResponse({
    product: item.product,
    logo: profile ? await logoData(ogLogoUrl(profile.media, publicApiBase())) : null,
    kind: helpKindOnShare(item.kind),
    title: helpTitle(item),
    facts: helpShareFacts(item),
  });
}
