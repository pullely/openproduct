# openproduct-asks

| | |
|---|---|
| Epic | `openproduct-asks` |
| Status | AK1 landed; the follow-ups below are open |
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

## Follow-ups, not built

- **Help wanted across products.** `/help-wanted` still lists seats only. An
  ask count on the catalogue card, and the page's type and tag filters, are
  needed first (`asks` and `helped` are exempt from the catalog API's I8 test
  until then, by name).
- **Seats as roles.** The word on the site is still "seat". Renaming it, a
  tag on a seat and on a crew member, and a seat's own pop-up are one change.
- **"Can help with" on a person's page**, and a person's helped history
  across products.
- **An ask's own address.** A row is `/{slug}/asks#ask-{id}`; there is no
  page per ask, and the pop-up needs scripts.
