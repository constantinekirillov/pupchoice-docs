# Campaign N — General nurture (57 leads)

Everything that isn't a buyer, a groomer, a trainer, a vet, a creator or a channel partner:
retail staff below buying authority (23), pet services (8), rescue and nonprofit (5), and
unclassified rows (21).

**Expect very low conversion, and don't read that as failure.** 126 of the 276 badge scans share
a timestamp with another scan — 13 in a single minute on Aug 13, 12 at once on Aug 12 — and 149
of 276 came on the final day. A large share of this list is giveaway-line traffic, and it is
concentrated here.

**Send method:** Brevo bulk campaign, one email, batches of ~50. Set expectations at
<2% bounce and <0.3% spam complaint, which is a deliverability target, not a revenue one.

**Two things to do before this sends, not after:**

1. **Clean the 21 unclassified rows** (action plan item 9). Fifteen minutes of eyeballing moves
   most of them into groomers, retail or trainers, where they'll get a far better email than
   this one. Run this campaign on what's left.
2. **Handle the 5 rescue/nonprofit leads separately.** They're a goodwill and content line, not a
   revenue one — a donation or sponsored-supply note converts better there than a product email.
   Draft N2 below.

---

## N1 — Single touch

One email, one ask, low pressure. The realistic win here is a DTC customer or an email
subscriber, not an account.

> **Subject:** From the Pup Choice booth at SuperZoo

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> You scanned our badge at SuperZoo last week — Pup Choice. Thanks for stopping by, and sorry
> it took a few days.
>
> We make dog supplements and freeze-dried raw treats in the USA: soft chews for skin & coat,
> digestion, hip & joint, daily vitamins and urinary support, plus single-protein salmon and
> turkey freeze-dried treats. 1,167 verified customer reviews across Amazon and Chewy, and the
> full catalog with ingredients and review data is on our site.
>
> I don't know from a badge scan what brought you to our booth, so rather than guess:
>
> - **If you're buying for a store, salon or facility** — reply and tell me who you order
>   through, and I'll take it from there.
> - **If you were shopping for your own dog** — everything's on Amazon and at pupchoice.com,
>   and I'm happy to point you at the right product if you tell me what you're dealing with.
> - **If neither** — no hard feelings, unsubscribe below.
>
> Constantine Kyrylov
> Director, Pup Choice
>
> Unsubscribe · Pup Choice, [FULL POSTAL ADDRESS REQUIRED]

---

## N2 — Rescue & nonprofit (5 sends)

> **Subject:** Product for the dogs in your care?

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Constantine from Pup Choice — you scanned in at our SuperZoo booth last week.
>
> I'm not going to try to sell you anything. Rescues run on donations and volunteer hours, and
> a supplement invoice isn't what you need from a pet brand.
>
> What we can do is send product. We make dog supplements and freeze-dried treats — the skin
> and coat chews and the digestive chews are the ones most likely to be useful for dogs coming
> out of neglect situations, and the freeze-dried treats work well for building trust with a
> fearful dog.
>
> **If that's useful, tell me roughly how many dogs you have in care and I'll send what I can.**
> No strings, no requirement to post about it.
>
> If there's something else that would help more — a sponsored-supply arrangement, product for
> an adoption event — I'm open to that too.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com
