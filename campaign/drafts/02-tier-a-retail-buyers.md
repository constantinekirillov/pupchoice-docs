# Campaign A — Retail buyers & owners (39 leads)

**Send method:** Brevo **transactional** API (`POST /smtp/email`), one send per lead, plain HTML,
no tracking pixel, no campaign footer, no unsubscribe block. The whole point is that it arrives
looking like a person wrote it, because a person did.

**Do not** put this segment through a bulk campaign. The action plan targets a 15–20% reply rate;
an ESP-shaped email to 39 independent store owners will not get near that.

**Pricing rule:** no numbers. The highest-value question in the email is *who do you order through*.

**Before sending, resolve the 6 flagged leads.** `A_retail_buyers.csv` marks six companies whose
name suggests aquarium, reptile, exotic, bird or equine retail (3rd Reef Divers & Pets, Pan Ocean
Aquarium, Simply Exotic Pet Supply, RAD Exotics, Feathered Friends, BLVD Aquarium). Some carry dog;
some do not. Five minutes on each website decides whether they get this email or get marked Dead.

---

## A1 — Opening email (Tue–Thu, Aug 18–20)

> **Subject:** Pup Choice — following up from SuperZoo

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Constantine from Pup Choice — you stopped by our booth at SuperZoo last week, so I wanted to
> follow up properly rather than let it sit in a spreadsheet.
>
> Short version of who we are: a US dog-wellness brand with seven SKUs. Five daily soft-chew
> supplements — skin & coat, digestive, hip & joint, 24-in-1 multivitamin, cranberry urinary —
> and two freeze-dried raw treats, salmon and turkey. Made in the USA at a GMP-compliant,
> NASC-participating facility. The catalog carries 1,167 verified customer reviews across Amazon
> and Chewy, so there's real sell-through history behind it rather than a launch story.
>
> One question, and it's the only thing I need from you right now: **who does
> {{ contact.COMPANY }} currently order through?** Once I know that, I can get the line sheet
> and program terms to you the right way instead of cluttering your inbox with them.
>
> If you'd rather just see the products first, the full catalog with ingredients and review data
> is at pupchoice.com.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com · pupchoice.com

**Length note:** this is at the top of what a cold store-owner email should run. If reply rate
disappoints on the first 15 sends, cut the second paragraph to one sentence and lead with the
question — the question is what's doing the work.

---

## A2 — Second touch, Week 3 (non-responders only)

Different angle from email one. Reference something specific to their business — the action plan
calls for phoning the top 20 rather than emailing them twice, so this goes to the tail.

> **Subject:** Re: Pup Choice — following up from SuperZoo

> Hi {{ contact.FIRSTNAME | default : "there" }},
>
> Following up once on this, then I'll leave you alone.
>
> The single most useful thing I can tell you about our line is what it does on a shelf:
> the omega-3 skin & coat chew is our volume driver and holds 4.5 stars across 109 Amazon
> ratings, and the freeze-dried salmon treats sit at 4.71 across 84 reviews. Skin and coat is
> the complaint every store hears in summer, and it's the category where a customer who gets a
> result comes back monthly.
>
> Still just need to know **who you order through** and I'll route everything through them.
> If the answer is "nobody, we buy direct," tell me that too — it's a different and equally
> easy conversation.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com

---

## A3 — Animates (NZ), send separately

Sharon Cavanagh, Senior Category Manager, Animates — largest pet retail chain in New Zealand,
and the most valuable single retail lead in the file. A chain category manager should not get the
indie-store email.

> **Subject:** Pup Choice — SuperZoo follow-up for Animates

> Hi Sharon,
>
> Constantine from Pup Choice — you scanned in with us at SuperZoo last week.
>
> We're a US dog supplement and freeze-dried treat brand: five daily soft-chew SKUs and two
> single-protein freeze-dried treats, made in the USA at a GMP-compliant, NASC-participating
> facility. Our proof point is channel performance rather than novelty — 1,167 verified reviews
> across Amazon and Chewy, with the omega-3 skin & coat chew as the volume anchor.
>
> I know a New Zealand listing carries questions a US brand can't hand-wave: import compliance,
> label requirements, landed cost and who'd hold stock locally. Rather than guess, I'd like to
> ask what Animates needs from an overseas supplement supplier before a category review is even
> worth your time — and whether you'd want us going through an NZ importer or dealing with you
> directly.
>
> Would a call suit, accounting for the time difference? I'll work around your morning.
>
> Constantine Kyrylov
> Director, Pup Choice
> woof@pupchoice.com · pupchoice.com

---

## A4 — Calusa Veterinary Center, send manually

Dr. Andrew Turkell, Medical Director, Calusa Veterinary Center (Boca Raton FL).

Calusa sent **three people** to the show — Medical Director, Counsel, and Marketing Manager.
The playbook calls that the highest-intent signal in the file, and it is. But see
`06-veterinary-blocked.md`: **this email should not go out until the vet-channel go/no-go is
made.** A vet with no clinical substantiation in hand is a credibility loss, not a lead. Draft is
there so it's ready the day the decision lands.
