# openproduct-asks

| | |
|---|---|
| Epic | `openproduct-asks` |
| Status | AK1 landed; AK2 (an ask's post published and linked, asks on Help wanted) in review; the follow-ups below are open |
| Came from | Owner requests on 2026-12-10: a maker needs more than code — somebody to try it, an expert's eye, copy read cold, an epic written — and a product's page should say what it is asking for |
| Design | This file. The interactive prototype it was reviewed in is not in the repository |

A product's crew asks for **one-off help**. An ask is not a seat: somebody
does it and they are done, and nobody joins the crew.

## The rules

Each is decided once, in `packages/contracts/src/asks.ts`, and held by tests
in every layer.

1. **A reply is private to the crew.** What a helper writes is in the crew's
   two reads and in nothing else: not the public product document, not the
   overlay, not an audit payload, not a notification, not a share.
2. **Credit takes two people.** The crew accepts a reply; the helper then
   says whether their name may be shown. Only both together put a name under
   "Helped". The predicate is in the repository's SQL (`listPublicHelped`).
3. **Counts are floored at three** (OPC-F). A public page says how many
   answered only at three or more; below that it says how many may.
4. **Nothing is scored or ranked.** A helped line is a fact with a date.
5. **A tag is a fill, and its word says it.** Product, Build, Test, Grow,
   Advise each have one hue (`--tag-*`), used as a disc or a dot beside the
   tag's name and never as the colour of a word. The other kind colours stay
   retired (openproduct-left-rail design §1 rule 5).

## What AK1 holds

| Layer | What |
|---|---|
| Database | Migration 2335: `asks`, `ask_replies`; three inbox kinds |
| Contracts | `asks.ts`: tags, templates, limits, the wire shapes, the floored count, the share text |
| Core | The crew's routes (list, open, edit, close, read replies, decide) and the helper's two (reply, name); `asks` and `helped` on the public product document; `askReplies` on the overlay; a draft Help wanted post offered for each new ask |
| Gateway | Write classification (a reply is bounded per ask), purge tags, nine agent tools |
| Web | The Asks tab and its pop-up (brief, reply, thank-you, share); Helped on the Crew tab; the studio's Asks card with its two pop-ups (add or edit from a template, read and decide replies); the header's two columns with the Help wanted numbers |

## What AK2 holds

Two of AK1's follow-ups: an ask's post goes out with the ask, and Help wanted
lists asks beside seats.

| Layer | What |
|---|---|
| Database | Migration 2340: `product_posts.ask_id`, SET NULL with its ask, indexed. The public post read joins the ask's id and status, and nothing anybody replied. The directory card counts open asks (`open_ask_count`, in `CARD_COLUMNS`, so the materialised catalogue carries it from the next sweep and reads 0 before) |
| Contracts | `PublicProductPost.ask` (`{id, status}` or null) and `CrewProductPost.askId`; `PublicProfileCard.openAskCount`; the catalog API's `openAsks` on the card (1.9.0) with its formula `asks.open`; `cutAtBoundary`, which `prefilledPostBlocks` now uses for every prefill |
| Core | Opening an ask publishes its Help wanted post through the one publish routine (`publishAskPost`): opening the ask is pressing Post, so its opener is the author. One post per ask (`unless: "ask"`); an edit or a close writes none, and a close keeps it. A post whose required blocks would be empty (no description, or a title with no word boundary in sixty characters) waits as a linked draft. Best-effort: the ask is open whether or not the post was written. The answer is `{ask, postId, postPublished}` |
| Gateway | An ask's open, edit and close purge the posts as well as the listing |
| Web | A post that names an ask offers "Help with this" to `/{slug}/asks#ask-{id}`, and "Closed" once the ask is; never "Take the seat". Help wanted reads the products whose card says a seat or an ask is open (still bounded by `SEAT_PRODUCT_LIMIT`), lists asks as their own cards ahead of the tickets (`ask-card.tsx`: the tag chip, the disc, the floored count), so under All the first ten hold the asks and filters by type and tag in the list's island — client state that starts at All, so the page is still one cacheable document per stage |

The rule a prefill now keeps: a value is cut at the last sentence that ends
in the back half of the block's room, else after the last whole word with
`…`, and never inside a word; a value with no boundary in its room is left
out.

## Follow-ups, not built

- **Asks and Helped in the catalog API.** AK2 put the open-ask COUNT on the
  card (`openAsks`); the two lists are still exempt from the catalog API's I8
  test by name, and join `/v1/products/{slug}` with their own release line.
  `helped` carries `listPublicHelped`'s consent rule with it.
- **Posts written before AK2.** An ask opened before 2340 has a post that
  names no ask. Migration 2345 links the fifteen that were published by hand;
  one still in draft stays unlinked, and would read as a seat if it were
  published.
- **Seats as roles.** The word on the site is still "seat". Renaming it, a
  tag on a seat and on a crew member, and a seat's own pop-up are one change.
- **"Can help with" on a person's page**, and a person's helped history
  across products.
- **An ask's own address.** A row is `/{slug}/asks#ask-{id}`; there is no
  page per ask, and the pop-up needs scripts.
