# Campaign D — Channel & distribution (11 leads)

**Send method:** Brevo **transactional** API (`POST /smtp/email`), one at a time, from a named human.
Never the bulk campaign engine — these are the highest-value leads in the file and an ESP
footprint on a 3-recipient send costs more than it saves.

**Sequencing rule from the action plan:** the three real distributors get a **phone call first**.
The email below is the follow-up to a call or a voicemail, not the opening move.

**Pricing rule:** no numbers, no discounts, no show specials. Ask what they need to evaluate a line.

---

## D1 — Real distributors, post-call follow-up (2 sends)

Savanna Mayben, Purchasing Agent, Southeast Pet (Austell GA) — *the single best lead in the file*
Rose Schmidt, Category Manager, Co-operative Feed Dealers (Conklin NY)

> **Subject:** Following up from SuperZoo — Pup Choice dog supplements

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Constantine from Pup Choice — we scanned your badge at SuperZoo last week, and I left you a
> voicemail this morning.
>
> Quick context so you can decide whether it's worth a conversation: we're a US dog-wellness
> brand with seven SKUs — five daily soft-chew supplements (skin & coat, digestive, hip & joint,
> multivitamin, urinary) and two freeze-dried raw treats. Made in the USA at a GMP-compliant,
> NASC-participating facility. We've been velocity-tested on Amazon, Chewy and Walmart, and the
> catalog carries 1,167 verified customer reviews — so the sell-through data exists rather than
> being a projection.
>
> What I'd like to understand is what {{ contact.COMPANY }} needs to evaluate a new supplement
> line right now — which categories you're actively adding, and what you'd want to see from us
> before a category review.
>
> Would a 20-minute call this week or next work? I'll come with the sell-through numbers and
> the full spec on every SKU.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com · pupchoice.com

**Gollon Brothers (Debra Budnick) — do not send.** Live-bait and aquatics wholesaler.
Pup Choice is dog-only. Mark Dead in the workbook.

---

## D2 — Brokers & rep groups (4 sends)

Mike Harvey + Kenneth Ian Hewitt, Harvest Group · Blake Wetherby, ProcurePoint Partners ·
Lisa Sinay, Pacific NW Pet Marketing

These want to sell *for* us. Different pitch entirely — the ask is representation, not a PO.

> **Subject:** SuperZoo follow-up — Pup Choice, looking at rep coverage

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Constantine from Pup Choice — we met at SuperZoo last week.
>
> We're a US dog supplement and freeze-dried treat brand, seven SKUs, currently strongest on
> Amazon, Chewy and Walmart. Brick-and-mortar pet specialty is the channel we're under-built in,
> which is why {{ contact.COMPANY }} is interesting to us.
>
> Before I take up your time: what does engagement with you normally look like at our stage —
> is a brand our size a fit for your model, and what territory or account coverage would you
> be proposing?
>
> Happy to send the full catalog and our marketplace performance data if that's useful ahead of
> a call.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com · pupchoice.com

---

## D3 — Marketplace & platform partners (4 sends)

Zac Smith, Account Executive Pet, Amazon · Xinhao Wang, TikTok Shop (Bamboo eCommerce) ·
Michelle Coriell, SellerSlice · Juan Urbina, Food Export USA

Straight platform-growth conversation. Amazon is already our primary channel, so the Amazon AE
note should reference that rather than pitch a new listing.

> **Subject:** SuperZoo follow-up — Pup Choice on {{ params.platform }}

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Constantine from Pup Choice — we scanned in at SuperZoo last week.
>
> We run seven dog supplement and treat SKUs, with Amazon as our primary channel and a Shopify
> store that already exposes agent-checkout endpoints for AI shopping assistants.
> {{ params.hook }}
>
> Is there a version of a conversation here that's worth 20 minutes? If there's a deck or a
> qualification form you'd want first, send it over and I'll fill it in.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com · pupchoice.com

Per-lead `params.hook`:

| Lead | `platform` | `hook` |
|---|---|---|
| Zac Smith (Amazon) | Amazon | "We're already live across the catalog and want to understand what's available to us on the vendor and advertising side that we're not currently using." |
| Xinhao Wang (TikTok Shop) | TikTok Shop | "TikTok Shop is the channel we have no presence on at all, and the freeze-dried treats are the most demo-able thing we make." |
| Michelle Coriell (SellerSlice) | Amazon | "Amazon is our biggest channel and the one where we're least sure we're leaving nothing on the table." |
| Juan Urbina (Food Export USA) | export markets | "We've had inbound interest from international retail — including from an Australasian chain at the show — and want to understand what export support exists before we react to it ad hoc." |
